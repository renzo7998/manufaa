const express = require("express");
const crypto = require("crypto");
const db = require("./db");
const { requireAuth, requireRole } = require("./auth");
const { getUser } = require("./users");

const router = express.Router();
const databaseReady = (async () => {
  await db.query("ALTER TABLE verification_submissions ADD COLUMN IF NOT EXISTS application_details JSONB NOT NULL DEFAULT '{}'::jsonb");
  await db.query("ALTER TABLE verification_submissions ADD COLUMN IF NOT EXISTS business_authenticity_status TEXT NOT NULL DEFAULT 'not_assessed'");
  await db.query("ALTER TABLE verification_submissions ADD COLUMN IF NOT EXISTS business_authenticity_notes TEXT");
  await db.query("ALTER TABLE verification_submissions ADD COLUMN IF NOT EXISTS manufacturing_capability_status TEXT NOT NULL DEFAULT 'not_assessed'");
  await db.query("ALTER TABLE verification_submissions ADD COLUMN IF NOT EXISTS manufacturing_capability_notes TEXT");
})();
const PLANS = {
  starter: { amountKobo: 0, durationDays: null, billingPeriod: "forever", productLimit: 5, features: ["Manufacturer profile", "Up to 5 products", "Marketplace visibility", "Brand enquiries and quotes"] },
  verified: { amountKobo: 1500000, durationDays: 365, billingPeriod: "year", productLimit: 5, features: ["Business verification review", "Verified badge after approval", "Priority manufacturer placement after approval", "Verification certificate after approval"] },
  premium: { amountKobo: 750000, durationDays: 30, billingPeriod: "month", productLimit: 25, features: ["Up to 25 products", "Featured marketplace placement", "Priority recommendations"] },
};
const clean = (v, max = 500) => String(v == null ? "" : v).trim().slice(0, max);
const isoNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");
const addDays = (date, days) => new Date(new Date(String(date).replace(" ","T") + (String(date).includes("Z") ? "" : "Z")).getTime() + days * 86400000).toISOString().slice(0, 19).replace("T", " ");

async function manufacturer(userId) {
  return db.prepare("SELECT * FROM manufacturer_profiles WHERE user_id=?").get(userId);
}

async function planState(manufacturerId) {
  const now=isoNow();
  await db.prepare("UPDATE manufacturer_subscriptions SET status='expired',updated_at=? WHERE manufacturer_id=? AND status='active' AND ends_at IS NOT NULL AND ends_at::timestamp <= (NOW() AT TIME ZONE 'UTC')").run(now,manufacturerId);
  await db.prepare("UPDATE verification_submissions SET status='expired',updated_at=? WHERE manufacturer_id=? AND status='approved' AND expires_at IS NOT NULL AND expires_at::timestamp <= (NOW() AT TIME ZONE 'UTC')").run(now,manufacturerId);
  const verification = await db.prepare("SELECT * FROM verification_submissions WHERE manufacturer_id=? ORDER BY created_at DESC,id DESC LIMIT 1").get(manufacturerId);
  const premium = await db.prepare("SELECT * FROM manufacturer_subscriptions WHERE manufacturer_id=? AND plan_code='premium' AND status='active' AND (starts_at IS NULL OR starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND ends_at::timestamp > (NOW() AT TIME ZONE 'UTC') ORDER BY ends_at DESC LIMIT 1").get(manufacturerId);
  const verifiedSubscription = await db.prepare("SELECT * FROM manufacturer_subscriptions WHERE manufacturer_id=? AND plan_code='verified' AND status='active' AND (starts_at IS NULL OR starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND ends_at::timestamp > (NOW() AT TIME ZONE 'UTC') ORDER BY ends_at DESC LIMIT 1").get(manufacturerId);
  const latestSubscription = await db.prepare("SELECT * FROM manufacturer_subscriptions WHERE manufacturer_id=? ORDER BY created_at DESC,id DESC LIMIT 1").get(manufacturerId);
  const verified = !!verification && verification.status === "approved";
  return { verification, premium: verified && !!premium, premiumSubscription:premium, verifiedSubscription, subscription: premium || verifiedSubscription || latestSubscription || null, verified };
}

function publicPlans(){
  return Object.fromEntries(Object.entries(PLANS).map(([code,plan])=>[code,{amount:Number(plan.amountKobo)/100,currency:"NGN",durationDays:plan.durationDays,billingPeriod:plan.billingPeriod,productLimit:plan.productLimit,features:plan.features}]));
}
function remainingDays(value){
  if(!value)return null;
  const timestamp=new Date(String(value).replace(" ","T")+(String(value).includes("Z")?"":"Z")).getTime();
  return Number.isFinite(timestamp)?Math.max(0,Math.ceil((timestamp-Date.now())/86400000)):null;
}
function featureAccess(state){
  const plan=state.premium?"premium":state.verifiedSubscription||state.verified?"verified":"starter";
  const configured=PLANS[plan];
  const approved=state.verified;
  const features=plan==="verified"&&!approved?["Business verification review","Verified badge and priority placement after approval"]:plan==="premium"&&!approved?["Premium subscription active; features unlock with approved verification"]:configured.features;
  return {plan,productLimit:state.premium&&approved?PLANS.premium.productLimit:PLANS.starter.productLimit,verifiedBadge:approved,priorityManufacturerPlacement:approved&&!!state.verifiedSubscription,featuredMarketplacePlacement:state.premium&&approved,priorityRecommendations:state.premium&&approved,verificationCertificate:approved,features};
}

router.get("/me", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const profile = await manufacturer(req.user.id);
  if (!profile) return res.status(404).json({ error: "Complete your manufacturer profile first." });
  const state = await planState(profile.id);
  const payments = await db.prepare(`SELECT p.id,p.plan_code,p.amount_kobo,p.currency,p.reference,p.status,p.created_at,p.paid_at,s.status AS subscription_status,s.ends_at
    FROM manufacturer_payments p LEFT JOIN manufacturer_subscriptions s ON s.payment_id=p.id
    WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 50`).all(req.user.id);
  const documents = state.verification ? await db.prepare("SELECT id,document_type,file_name,mime_type,size_bytes FROM manufacturer_verification_documents WHERE submission_id=? AND is_current=1 ORDER BY id").all(state.verification.id) : [];
  const v = state.verification;
  const currentPlan = state.premiumSubscription ? "premium" : (state.verifiedSubscription || state.verified) ? "verified" : "starter";
  const subscriptionEndsAt=state.subscription?.ends_at || v?.expires_at || null;
  res.json({
    profile: { name: profile.name, phone: profile.phone || "", city: profile.city || "", years: profile.years || "" },
    currentPlan, verification: v ? { id:v.id, status:v.status, paymentStatus:v.payment_status, businessRegistration:v.business_registration, businessPhone:v.business_phone, factoryAddress:v.factory_address, productionCapacity:v.production_capacity, experience:v.experience, notes:v.notes, applicationDetails:v.application_details || {}, adminNotes:v.admin_notes, createdAt:v.created_at, reviewedAt:v.reviewed_at, expiresAt:v.expires_at, documents } : null,
    verified: state.verified, premium: state.premium, subscription: state.subscription, subscriptionStatus:state.subscription?.status || (state.verified?"active":"inactive"), remainingDays:remainingDays(subscriptionEndsAt), features:featureAccess(state), plans:publicPlans(),
    payments: payments.map(p => ({...p, amount: Number(p.amount_kobo)/100}))
  });
});

router.post("/application", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const businessRegistration = clean(req.body.businessRegistration, 120);
  const businessPhone = clean(req.body.businessPhone, 40);
  const factoryAddress = clean(req.body.factoryAddress, 300);
  const productionCapacity = clean(req.body.productionCapacity, 160);
  const experience = clean(req.body.experience, 160);
  const notes = clean(req.body.notes, 2000);
  const rawDetails = req.body.applicationDetails && typeof req.body.applicationDetails === "object" && !Array.isArray(req.body.applicationDetails) ? req.body.applicationDetails : {};
  const applicationDetails = {
    businessType: clean(rawDetails.businessType, 50),
    representativeName: clean(rawDetails.representativeName, 160),
    representativeRole: clean(rawDetails.representativeRole, 120),
    authorityBasis: clean(rawDetails.authorityBasis, 300),
    facilityArrangement: clean(rawDetails.facilityArrangement, 50),
    machinery: clean(rawDetails.machinery, 1500),
    productionProcesses: clean(rawDetails.productionProcesses, 1500),
    qualityControl: clean(rawDetails.qualityControl, 1500),
    productionHandling: clean(rawDetails.productionHandling, 50),
    outsourcingDetails: clean(rawDetails.outsourcingDetails, 1200),
    evidenceConsistency: clean(rawDetails.evidenceConsistency, 1200)
  };
  if (!businessRegistration || !businessPhone || !factoryAddress || !productionCapacity || !experience || !applicationDetails.businessType || !applicationDetails.representativeName || !applicationDetails.representativeRole || !applicationDetails.authorityBasis || !applicationDetails.facilityArrangement || !applicationDetails.machinery || !applicationDetails.productionProcesses || !applicationDetails.qualityControl || !applicationDetails.productionHandling) return res.status(400).json({error:"Complete the required business authenticity and manufacturing capability details before saving."});
  const profile = await manufacturer(req.user.id);
  if (!profile) return res.status(404).json({error:"Complete your manufacturer profile first."});
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query("SELECT * FROM verification_submissions WHERE manufacturer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[profile.id]);
    let submission = found.rows[0];
    const expiredApproval=submission?.status==="approved" && submission.expires_at && new Date(String(submission.expires_at).replace(" ","T")+"Z") <= new Date();
    if (submission && (["pending","payment_pending"].includes(submission.status) || (submission.status==="approved" && !expiredApproval))) {
      await client.query("ROLLBACK");
      return res.status(409).json({error:"Your current verification application cannot be edited in its current status."});
    }
    if (submission) {
      await client.query(`UPDATE verification_submissions SET business_registration=$1,business_phone=$2,factory_address=$3,production_capacity=$4,experience=$5,notes=$6,application_details=$7::jsonb,business_authenticity_status='not_assessed',business_authenticity_notes=NULL,manufacturing_capability_status='not_assessed',manufacturing_capability_notes=NULL,status=CASE WHEN status='additional_info_required' AND payment_status='paid' THEN status ELSE 'draft' END,payment_status=CASE WHEN status='additional_info_required' AND payment_status='paid' THEN payment_status ELSE 'unpaid' END,admin_notes=CASE WHEN status='additional_info_required' AND payment_status='paid' THEN admin_notes ELSE NULL END,updated_at=$8 WHERE id=$9`,[businessRegistration,businessPhone,factoryAddress,productionCapacity,experience,notes,JSON.stringify(applicationDetails),isoNow(),submission.id]);
    } else {
      const inserted=await client.query(`INSERT INTO verification_submissions(manufacturer_id,business_registration,business_phone,factory_address,production_capacity,experience,notes,application_details,status,payment_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'draft','unpaid') RETURNING id`,[profile.id,businessRegistration,businessPhone,factoryAddress,productionCapacity,experience,notes,JSON.stringify(applicationDetails)]);
      submission={id:inserted.rows[0].id};
    }
    const submissionId = submission.id;
    const existingDocs = await client.query("SELECT id FROM manufacturer_verification_documents WHERE submission_id=$1 AND is_current=1",[submissionId]);
    const uploaded = [];
    const incomingDocuments=Array.isArray(req.body.documents)?req.body.documents.slice(0,8):[];
    let totalBytes=0;
    if(incomingDocuments.length) await client.query("UPDATE manufacturer_verification_documents SET is_current=0 WHERE submission_id=$1",[submissionId]);
    for (const item of incomingDocuments) {
      const match = /^data:(application\/pdf|image\/(?:png|jpeg|webp)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(String(item.data || ""));
      if (!match) throw new Error("Upload PDF, PNG, JPG or WEBP files only.");
      const content = Buffer.from(match[2], "base64");
      totalBytes += content.length;
      if(totalBytes>12*1024*1024) throw new Error("Keep all verification files together under 12 MB.");
      if (!content.length || content.length > 4 * 1024 * 1024) throw new Error("Each verification file must be smaller than 4 MB.");
      const mime = match[1];
      const type = ["identity_document","facility_photo","business_document"].includes(item.documentType) ? item.documentType : "business_document";
      const saved = await client.query(`INSERT INTO manufacturer_verification_documents(user_id,submission_id,document_type,public_id,file_name,mime_type,size_bytes,content) VALUES($1,$2,$3,'private-db',$4,$5,$6,$7) RETURNING id`,[req.user.id,submissionId,type,clean(item.name,180) || "evidence",mime,content.length,content]);
      uploaded.push(saved.rows[0].id);
    }
    await client.query("COMMIT");
    return res.json({ok:true,status:"draft",submissionId});
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(400).json({error:error.message || "Could not save your application."});
  } finally { client.release(); }
});

router.post("/application/resubmit", requireAuth, requireRole("manufacturer"), async(req,res)=>{
  const profile=await manufacturer(req.user.id);
  if(!profile) return res.status(404).json({error:"Manufacturer profile not found."});
  const client=await db.pool.connect();
  try{
    await client.query("BEGIN");
    const current=await client.query("SELECT id,status,payment_status FROM verification_submissions WHERE manufacturer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[profile.id]);
    const item=current.rows[0];
    if(!item || item.status!=="additional_info_required" || item.payment_status!=="paid") {await client.query("ROLLBACK");return res.status(409).json({error:"This application is not waiting for a paid information update."});}
    const docs=await client.query("SELECT COUNT(*) n FROM manufacturer_verification_documents WHERE submission_id=$1 AND is_current=1 AND document_type IN ('business_document','identity_document')",[item.id]);
    if(Number(docs.rows[0].n)<2){await client.query("ROLLBACK");return res.status(400).json({error:"Include current business and owner/director identity documents before resubmitting."});}
    await client.query("UPDATE verification_submissions SET status='pending',created_at=$1,updated_at=$1,reviewed_at=NULL WHERE id=$2",[isoNow(),item.id]);
    await client.query("INSERT INTO verification_review_history(submission_id,previous_status,new_status,notes) VALUES($1,'additional_info_required','pending','Manufacturer submitted requested information')",[item.id]);
    await client.query("COMMIT");
    res.json({ok:true,status:"pending"});
  }catch(error){await client.query("ROLLBACK");res.status(500).json({error:"Could not resubmit your application."});}finally{client.release();}
});

async function initializePaystack({user, profile, plan, submission, renewal=false}) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("Secure payments are not configured yet. Please contact MANUFA support.");
  const reference = `manufa_${plan}_${profile.id}_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
  const amount = PLANS[plan].amountKobo;
  const metadata={manufacturerId:profile.id,planCode:plan,submissionId:submission?.id || null,renewal:!!renewal};
  const response = await fetch("https://api.paystack.co/transaction/initialize", {method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({email:user.email,amount,currency:"NGN",reference,callback_url:`${process.env.APP_PUBLIC_URL || "https://manufaa.pages.dev"}/manufacturer-plans.html?payment=return`,metadata})});
  const payload = await response.json().catch(()=>({}));
  if (!response.ok || !payload.status || !payload.data?.authorization_url) throw new Error(payload.message || "Could not start the secure payment. Try again later.");
  const saved=await db.prepare(`INSERT INTO manufacturer_payments(user_id,manufacturer_id,plan_code,amount_kobo,currency,reference,authorization_url,status,metadata) VALUES(?,?,?,?,?,?,?,'pending',?)`).run(user.id,profile.id,plan,amount,"NGN",reference,payload.data.authorization_url,JSON.stringify(metadata));
  if (plan === "verified" && submission && !renewal) await db.prepare("UPDATE verification_submissions SET status='payment_pending',payment_status='pending',payment_id=?,updated_at=? WHERE id=? AND status IN ('draft','rejected','additional_info_required','expired','revoked')").run(saved.lastInsertRowid,isoNow(),submission.id);
  return {authorizationUrl:payload.data.authorization_url,reference};
}

router.post("/payments/initialize", requireAuth, requireRole("manufacturer"), async (req,res) => {
  const plan=clean(req.body.plan,20);
  if (!Object.hasOwn(PLANS,plan) || !PLANS[plan].amountKobo) return res.status(400).json({error:"Choose a valid paid plan."});
  const profile=await manufacturer(req.user.id);
  if (!profile) return res.status(404).json({error:"Complete your manufacturer profile first."});
  const user=await getUser(req.user.id);
  const state=await planState(profile.id);
  let renewal=false;
  if (plan === "verified") {
    await db.prepare("UPDATE manufacturer_payments SET status='cancelled' WHERE user_id=? AND plan_code='verified' AND status='pending' AND created_at::timestamp <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day'").run(req.user.id);
    await db.prepare("UPDATE verification_submissions SET status='draft',payment_status='unpaid',payment_id=NULL,updated_at=? WHERE manufacturer_id=? AND status='payment_pending' AND updated_at::timestamp <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day'").run(isoNow(),profile.id);
    renewal=state.verified;
    if (!renewal && (!state.verification || !["draft","rejected","additional_info_required","expired","revoked"].includes(state.verification.status))) return res.status(409).json({error:"Save your verification application before payment."});
    if(!renewal){
      const evidence=await db.prepare("SELECT COUNT(*) AS total FROM manufacturer_verification_documents WHERE submission_id=? AND is_current=1 AND document_type IN ('business_document','identity_document')").get(state.verification.id);
      if(Number(evidence.total)<2) return res.status(400).json({error:"Upload at least one business document and one owner/director identity document before payment."});
    }
    const existing=await db.prepare("SELECT 1 FROM manufacturer_payments WHERE user_id=? AND plan_code='verified' AND status='pending' AND created_at::timestamp > (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day'").get(req.user.id);
    if(existing) return res.status(409).json({error:"You already have a verification payment waiting. Check payment history or wait before retrying."});
  } else {
    if(!state.verified) return res.status(403).json({error:"Premium requires active MANUFA verification."});
    const pending=await db.prepare("SELECT 1 FROM manufacturer_payments WHERE user_id=? AND plan_code='premium' AND status='pending' AND created_at::timestamp > (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day'").get(req.user.id);
    if(pending) return res.status(409).json({error:"You already have a Premium payment waiting."});
  }
  try { const result=await initializePaystack({user,profile,plan,submission:state.verification,renewal}); res.json(result); }
  catch(error){res.status(503).json({error:error.message});}
});

function validatePaystackAmounts(tx, expectedAmountKobo, storedAmountKobo) {
  const expected=Number(expectedAmountKobo);
  const stored=Number(storedAmountKobo);
  const charged=Number(tx?.amount);
  const hasRequestedAmount=tx?.requested_amount!==undefined&&tx?.requested_amount!==null;
  const requested=hasRequestedAmount?Number(tx.requested_amount):null;
  const hasFees=tx?.fees!==undefined&&tx?.fees!==null;
  const fees=hasFees?Number(tx.fees):null;
  const validBase=Number.isSafeInteger(expected)&&expected>0&&Number.isSafeInteger(stored)&&stored>0;
  const validCharged=Number.isSafeInteger(charged)&&charged>0;
  if(!validBase||!validCharged) return {matches:false,mode:hasRequestedAmount?"requested_amount":"legacy_amount",expectedAmountKobo:expected,storedAmountKobo:stored,chargedAmountKobo:charged,requestedAmountKobo:requested,feesKobo:fees};
  if(!hasRequestedAmount) return {matches:charged===expected&&charged===stored,mode:"legacy_amount",expectedAmountKobo:expected,storedAmountKobo:stored,chargedAmountKobo:charged,requestedAmountKobo:null,feesKobo:fees};
  const requestedMatches=Number.isSafeInteger(requested)&&requested>0&&requested===expected&&requested===stored;
  const chargedMatches=hasFees
    ? Number.isSafeInteger(fees)&&fees>=0&&Number.isSafeInteger(requested+fees)&&charged===requested+fees
    : Number.isSafeInteger(requested)&&charged===requested;
  return {matches:requestedMatches&&chargedMatches,mode:hasFees?"requested_amount_plus_fees":"requested_amount_without_fees",expectedAmountKobo:expected,storedAmountKobo:stored,chargedAmountKobo:charged,requestedAmountKobo:requested,feesKobo:fees};
}

async function verifyAndApply(reference, expectedUserId) {
  const key=process.env.PAYSTACK_SECRET_KEY;
  if(!key) throw new Error("Payment verification is not configured.");
  const client=await db.pool.connect();
  try {
    await client.query("BEGIN");
    const found=await client.query("SELECT * FROM manufacturer_payments WHERE reference=$1 FOR UPDATE",[reference]);
    const payment=found.rows[0];
    if(!payment || (expectedUserId && Number(payment.user_id)!==Number(expectedUserId))) { await client.query("ROLLBACK"); return {error:"Payment not found.",status:404}; }
    const wasSuccessful=payment.status==="success";
    const configuredPlan=PLANS[payment.plan_code];
    if(!configuredPlan || !configuredPlan.amountKobo || Number(payment.amount_kobo)!==configuredPlan.amountKobo || String(payment.currency).toUpperCase()!=="NGN") throw new Error("The stored payment does not match a configured MANUFA plan.");
    let paymentDetails={};
    try{paymentDetails=typeof payment.metadata==="string"?JSON.parse(payment.metadata||"{}"):payment.metadata||{};}catch{}
    const response=await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,{headers:{Authorization:`Bearer ${key}`}});
    const result=await response.json().catch(()=>({}));
    const tx=result.data;
    if(!response.ok || !result.status || !tx || tx.reference!==reference) throw new Error(result.message||"Could not confirm this payment with Paystack yet.");
    if(tx.status!=="success") {
      const reason=tx.gateway_response||tx.message||"Paystack has not confirmed this transaction as successful.";
      if(["pending","ongoing","processing","queued"].includes(tx.status)) { await client.query("COMMIT"); return {ok:false,status:"pending",reason}; }
      await client.query("UPDATE manufacturer_payments SET status=$1,paystack_transaction_id=$2 WHERE id=$3",[tx.status==="abandoned"?"cancelled":"failed",String(tx.id || ""),payment.id]);
      if(wasSuccessful){
        await client.query("UPDATE manufacturer_subscriptions SET status='cancelled',updated_at=$1 WHERE payment_id=$2 AND status='active'",[isoNow(),payment.id]);
        if(payment.plan_code==="verified"){
          await client.query("UPDATE verification_submissions SET status='revoked',admin_notes='The verification payment was reversed by Paystack.',updated_at=$1 WHERE payment_id=$2 AND status IN ('pending','approved')",[isoNow(),payment.id]);
          await client.query("UPDATE manufacturer_profiles SET verified=0 WHERE id=$1",[payment.manufacturer_id]);
        }
      }
      if(payment.plan_code==="verified" && !paymentDetails.renewal) await client.query("UPDATE verification_submissions SET status='draft',payment_status='unpaid',payment_id=NULL,updated_at=$1 WHERE payment_id=$2 AND status='payment_pending'",[isoNow(),payment.id]);
      await client.query("COMMIT"); return {ok:false,status:tx.status,reason};
    }
    const emailResult=await client.query("SELECT email FROM users WHERE id=$1",[payment.user_id]);
    const amountCheck=validatePaystackAmounts(tx,configuredPlan.amountKobo,payment.amount_kobo);
    const checks=amountCheck.matches && String(tx.currency).toUpperCase()==="NGN" && String(tx.customer?.email||"").toLowerCase()===String(emailResult.rows[0]?.email||"").toLowerCase();
    if(!checks) throw new Error("The confirmed payment details do not match the expected account, amount, and currency.");
    const txMetadata=tx.metadata||{};
    if (txMetadata.manufacturerId!=null && String(txMetadata.manufacturerId)!==String(payment.manufacturer_id)) throw new Error("The confirmed payment belongs to a different manufacturer.");
    if (txMetadata.planCode!=null && String(txMetadata.planCode)!==String(payment.plan_code)) throw new Error("The confirmed payment plan does not match this payment.");
    if (paymentDetails.manufacturerId!=null && String(paymentDetails.manufacturerId)!==String(payment.manufacturer_id)) throw new Error("The pending payment is associated with a different manufacturer.");
    if (paymentDetails.planCode!=null && String(paymentDetails.planCode)!==String(payment.plan_code)) throw new Error("The pending payment plan does not match its Paystack transaction.");
    if (String(txMetadata.reference||reference)!==reference) throw new Error("The Paystack reference does not match the pending payment.");
    if (paymentDetails.submissionId!=null && String(txMetadata.submissionId??paymentDetails.submissionId)!==String(paymentDetails.submissionId)) throw new Error("The verification application does not match this payment.");
    const renewal=payment.plan_code==="verified"&&paymentDetails.renewal===true;
    let premiumEligible=true;
    let verificationRow=null;
    if(payment.plan_code==="premium") {
      const verification=await client.query("SELECT status,expires_at FROM verification_submissions WHERE manufacturer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[payment.manufacturer_id]);
      verificationRow=verification.rows[0];
      premiumEligible=!!verificationRow && verificationRow.status==="approved" && (!verificationRow.expires_at || new Date(String(verificationRow.expires_at).replace(" ","T")+"Z")>new Date()) && (paymentDetails.submissionId==null || String(paymentDetails.submissionId)===String(verificationRow.id));
    } else if(!renewal) {
      const verification=await client.query("SELECT id,status,payment_id FROM verification_submissions WHERE manufacturer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[payment.manufacturer_id]);
      verificationRow=verification.rows[0];
      const expectedStatuses=wasSuccessful?["pending","payment_pending"]:["payment_pending"];
      if(!verificationRow || !expectedStatuses.includes(verificationRow.status) || Number(verificationRow.payment_id)!==Number(payment.id) || (paymentDetails.submissionId!=null && String(paymentDetails.submissionId)!==String(verificationRow.id))) throw new Error("This payment is no longer linked to the pending verification application.");
    } else {
      const verification=await client.query("SELECT id,status,expires_at FROM verification_submissions WHERE manufacturer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[payment.manufacturer_id]);
      verificationRow=verification.rows[0];
      if(!verificationRow || verificationRow.status!=="approved" || (paymentDetails.submissionId!=null && String(paymentDetails.submissionId)!==String(verificationRow.id))) throw new Error("Verification must remain active to renew this plan.");
    }
    const now=isoNow();
    if(!wasSuccessful) await client.query("UPDATE manufacturer_payments SET status='success',paystack_transaction_id=$1,paid_at=$2 WHERE id=$3",[String(tx.id),now,payment.id]);
    if(payment.plan_code === "verified") {
      const existingSub=await client.query("SELECT id,status,starts_at,ends_at FROM manufacturer_subscriptions WHERE payment_id=$1 AND plan_code='verified' FOR UPDATE",[payment.id]);
      const priorSub=existingSub.rows[0];
      if(priorSub?.status==="pending_review"){
        const start=priorSub.starts_at||payment.paid_at||payment.created_at||now;
        const ends=priorSub.ends_at||addDays(start,configuredPlan.durationDays);
        await client.query("UPDATE manufacturer_subscriptions SET status='active',starts_at=$1,ends_at=$2,updated_at=$3 WHERE id=$4",[start,ends,now,priorSub.id]);
      }else if(!priorSub){
        const active=await client.query("SELECT ends_at FROM manufacturer_subscriptions WHERE manufacturer_id=$1 AND plan_code='verified' AND status='active' AND ends_at::timestamp > (NOW() AT TIME ZONE 'UTC') ORDER BY ends_at DESC LIMIT 1 FOR UPDATE",[payment.manufacturer_id]);
        const start=active.rows[0]?.ends_at||(renewal&&verificationRow?.expires_at&&new Date(String(verificationRow.expires_at).replace(" ","T")+"Z")>new Date()?verificationRow.expires_at:now);
        const ends=addDays(start,configuredPlan.durationDays);
        await client.query("INSERT INTO manufacturer_subscriptions(user_id,manufacturer_id,payment_id,plan_code,status,starts_at,ends_at) VALUES($1,$2,$3,'verified','active',$4,$5)",[payment.user_id,payment.manufacturer_id,payment.id,start,ends]);
        if(renewal) await client.query("UPDATE verification_submissions SET payment_id=$1,payment_status='paid',expires_at=$2,updated_at=$3 WHERE id=$4 AND status='approved'",[payment.id,ends,now,verificationRow.id]);
      }
      if(!renewal&&verificationRow?.status==="payment_pending"){
        await client.query("UPDATE verification_submissions SET payment_id=$1,payment_status='paid',status='pending',created_at=$2,updated_at=$2,reviewed_at=NULL,admin_notes=NULL WHERE id=$3 AND status='payment_pending'",[payment.id,now,verificationRow.id]);
        await client.query("INSERT INTO verification_review_history(submission_id,previous_status,new_status,notes) VALUES($1,'payment_pending','pending','Payment confirmed; submitted for review')",[verificationRow.id]);
      }
    } else if (premiumEligible) {
      const existingSub=await client.query("SELECT id,status FROM manufacturer_subscriptions WHERE payment_id=$1 AND plan_code='premium' FOR UPDATE",[payment.id]);
      if(!existingSub.rows[0]){
        const active=await client.query("SELECT id,ends_at FROM manufacturer_subscriptions WHERE manufacturer_id=$1 AND plan_code='premium' AND status='active' AND ends_at::timestamp > (NOW() AT TIME ZONE 'UTC') ORDER BY ends_at DESC LIMIT 1 FOR UPDATE",[payment.manufacturer_id]);
        const start=active.rows[0]?.ends_at || now;
        await client.query("INSERT INTO manufacturer_subscriptions(user_id,manufacturer_id,payment_id,plan_code,status,starts_at,ends_at) VALUES($1,$2,$3,'premium','active',$4,$5)",[payment.user_id,payment.manufacturer_id,payment.id,start,addDays(start,configuredPlan.durationDays)]);
      }
    } else {
      if(!wasSuccessful) await client.query("INSERT INTO notifications(user_id,type,title,body,link) VALUES($1,'payment','Premium payment received','Your verification status changed before Premium activation. Contact MANUFA support about this payment.','manufacturer-plans.html')",[payment.user_id]);
    }
    await client.query("COMMIT");
    return {ok:true,status:"success",plan:payment.plan_code,...(payment.plan_code==="premium"&&!premiumEligible?{accessActivated:false,message:"Payment was received, but Premium could not activate because verification is no longer active. Contact MANUFA support."}:{})};
  } catch(error){await client.query("ROLLBACK");throw error;} finally {client.release();}
}

router.post("/payments/verify", requireAuth, requireRole("manufacturer"), async(req,res)=>{
  try { const result=await verifyAndApply(clean(req.body.reference,180),req.user.id); res.status(Number.isInteger(result.status) ? result.status : 200).json(result); }
  catch(error){console.error("Plan payment verification failed:",error);res.status(502).json({error:error.message || "Could not verify payment."});}
});

function safeMetadata(value) {
  try { return typeof value==="string"?JSON.parse(value||"{}"):value||{}; } catch { return {}; }
}
function databaseFingerprint() {
  try {
    const target=new URL(process.env.DATABASE_URL);
    return crypto.createHash("sha256").update(`${target.hostname}${target.pathname}`).digest("hex").slice(0,12);
  } catch { return null; }
}
async function diagnosePayment(reference) {
  let environment="unknown";
  try { const host=new URL(process.env.APP_PUBLIC_URL||"").hostname;environment=host==="localhost"||host==="127.0.0.1"?"local":"hosted"; } catch {}
  const report={environment,databaseConnectionSucceeded:false,databaseFingerprint:databaseFingerprint(),paymentRecordFound:false,paystackApiRequestSucceeded:false};
  let payment;
  try {
    payment=await db.prepare(`SELECT p.id,p.user_id,p.manufacturer_id,p.plan_code,p.amount_kobo,p.currency,p.reference,p.status,p.metadata,p.created_at,p.paid_at,
      u.email payment_user_email,m.id profile_id,m.user_id profile_owner_user_id,profile_user.email profile_owner_email,
      v.id verification_id,v.status verification_status,v.payment_id verification_payment_id
      FROM manufacturer_payments p
      LEFT JOIN users u ON u.id=p.user_id
      LEFT JOIN manufacturer_profiles m ON m.id=p.manufacturer_id
      LEFT JOIN users profile_user ON profile_user.id=m.user_id
      LEFT JOIN LATERAL (SELECT id,status,payment_id FROM verification_submissions WHERE manufacturer_id=p.manufacturer_id ORDER BY created_at DESC,id DESC LIMIT 1) v ON true
      WHERE p.reference=?`).get(reference);
    report.databaseConnectionSucceeded=true;
  } catch(error) {
    report.databaseError=error.code||"database_query_failed";
    return report;
  }
  if(!payment) return report;
  report.paymentRecordFound=true;
  report.database={reference:payment.reference,amountKobo:Number(payment.amount_kobo),currency:payment.currency, userId:Number(payment.user_id),manufacturerId:Number(payment.manufacturer_id),profileId:payment.profile_id==null?null:Number(payment.profile_id),profileOwnerUserId:payment.profile_owner_user_id==null?null:Number(payment.profile_owner_user_id),plan:payment.plan_code,paymentStatus:payment.status,createdAt:payment.created_at,paidAt:payment.paid_at};
  const configuredPlan=PLANS[payment.plan_code];
  report.expectedAmountKobo=configuredPlan?Number(configuredPlan.amountKobo):null;
  report.expectedCurrency="NGN";
  report.databaseAccountExists=!!payment.payment_user_email;
  report.manufacturerProfileFound=payment.profile_id!=null;
  report.paymentUserOwnsManufacturerProfile=payment.profile_owner_user_id!=null&&Number(payment.profile_owner_user_id)===Number(payment.user_id);
  const storedMetadata=safeMetadata(payment.metadata);
  report.databaseMetadata={manufacturerId:storedMetadata.manufacturerId??null,planCode:storedMetadata.planCode??null,submissionId:storedMetadata.submissionId??null,renewal:storedMetadata.renewal??null};
  report.databaseMetadataManufacturerMatch=storedMetadata.manufacturerId==null||String(storedMetadata.manufacturerId)===String(payment.manufacturer_id);
  report.databaseMetadataPlanMatch=storedMetadata.planCode==null||String(storedMetadata.planCode)===String(payment.plan_code);
  report.verificationPaymentAssociationMatch=payment.plan_code!=="verified"||storedMetadata.renewal===true||Boolean(payment.verification_id&&Number(payment.verification_payment_id)===Number(payment.id)&&(storedMetadata.submissionId==null||String(storedMetadata.submissionId)===String(payment.verification_id)));
  const secret=process.env.PAYSTACK_SECRET_KEY;
  if(!secret) { report.paystackApiError="PAYSTACK_SECRET_KEY is not configured on this backend.";return report; }
  let response,payload;
  try {
    response=await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,{headers:{Authorization:`Bearer ${secret}`}});
    payload=await response.json().catch(()=>({}));
  } catch(error) {
    report.paystackApiError=error.cause?.code||"paystack_request_failed";
    return report;
  }
  const tx=payload.data;
  report.paystackApiRequestSucceeded=Boolean(response.ok&&payload.status&&tx);
  if(!report.paystackApiRequestSucceeded) { report.paystackHttpStatus=response.status;report.paystackApiError=payload.message||"Paystack did not return a transaction.";return report; }
  const paystackMetadata=safeMetadata(tx.metadata);
  report.paystack={status:tx.status,reference:tx.reference,amountKobo:Number(tx.amount),requestedAmountKobo:tx.requested_amount==null?null:Number(tx.requested_amount),feesKobo:tx.fees==null?null:Number(tx.fees),currency:tx.currency,paidAt:tx.paid_at??null};
  report.paystackMetadata={manufacturerId:paystackMetadata.manufacturerId??null,planCode:paystackMetadata.planCode??null,submissionId:paystackMetadata.submissionId??null,renewal:paystackMetadata.renewal??null};
  const amountCheck=validatePaystackAmounts(tx,configuredPlan?.amountKobo,payment.amount_kobo);
  const knownPaidPlan=!!configuredPlan&&["verified","premium"].includes(payment.plan_code);
  report.checks={
    referenceMatch:tx.reference===payment.reference,
    amountMatch:amountCheck.matches,
    currencyMatch:String(tx.currency||"").toUpperCase()==="NGN"&&String(payment.currency||"").toUpperCase()==="NGN",
    customerEmailMatch:String(tx.customer?.email||"").toLowerCase()===String(payment.payment_user_email||"").toLowerCase(),
    manufacturerAssociationMatch:report.paymentUserOwnsManufacturerProfile&&report.manufacturerProfileFound&&(paystackMetadata.manufacturerId==null||String(paystackMetadata.manufacturerId)===String(payment.manufacturer_id))&&report.databaseMetadataManufacturerMatch,
    planMatch:knownPaidPlan&&report.databaseMetadataPlanMatch&&(paystackMetadata.planCode==null||String(paystackMetadata.planCode)===String(payment.plan_code)),
    verificationPaymentAssociationMatch:report.verificationPaymentAssociationMatch
  };
  report.amountValidation=amountCheck;
  report.allPaymentChecksMatch=Object.values(report.checks).every(Boolean);
  return report;
}

router.post("/admin/verifications/:id/check-payment", requireAuth, async(req,res)=>{
  const configuredAdmins=(process.env.MANUFA_ADMIN_EMAILS||"").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean);
  const admin=await getUser(req.user.id);
  if(!admin || !configuredAdmins.includes(String(admin.email||"").toLowerCase())) return res.status(403).json({error:"Administrator access required."});
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<=0) return res.status(400).json({error:"Invalid verification request."});
  let linked;
  try { linked=await db.prepare(`SELECT v.status,p.reference FROM verification_submissions v LEFT JOIN manufacturer_payments p ON p.id=v.payment_id WHERE v.id=?`).get(id); }
  catch(error) { return res.status(200).json({databaseConnectionSucceeded:false,paymentRecordFound:false,databaseError:error.code||"database_query_failed"}); }
  if(!linked) return res.status(404).json({error:"Verification request not found."});
  if(linked.status!=="payment_pending") return res.status(409).json({error:"This verification request is no longer waiting for payment confirmation."});
  if(!linked.reference) return res.json({databaseConnectionSucceeded:true,paymentRecordFound:false,verificationPaymentAssociationMatch:false});
  return res.json(await diagnosePayment(linked.reference));
});

router.post("/admin/payments/:reference/check", requireAuth, async(req,res)=>{
  const configuredAdmins=(process.env.MANUFA_ADMIN_EMAILS||"").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean);
  const admin=await getUser(req.user.id);
  if(!admin || !configuredAdmins.includes(String(admin.email||"").toLowerCase())) return res.status(403).json({error:"Administrator access required."});
  const reference=clean(req.params.reference,180);
  if(!reference) return res.status(400).json({error:"Payment reference is required."});
  return res.json(await diagnosePayment(reference));
});

router.post("/payments/webhook", async(req,res)=>{
  if(!req.rawBody) return res.sendStatus(400);
  const signingSecrets=String(process.env.PAYSTACK_WEBHOOK_SECRET||"").split(",").map(value=>value.trim()).filter(Boolean);
  const modernHeader=String(req.headers["paystack-signature"]||"");
  const legacySecret=process.env.PAYSTACK_SECRET_KEY;
  const legacyHeader=String(req.headers["x-paystack-signature"]||"");
  let valid=false;
  if(signingSecrets.length && modernHeader) {
    let timestamp=null;const signatures=[];
    for(const part of modernHeader.split(",")) {
      const equals=part.indexOf("=");if(equals<0)continue;
      const key=part.slice(0,equals).trim(),value=part.slice(equals+1).trim();
      if(key==="t") { if(timestamp!==null||!/^\d+$/.test(value)){timestamp=NaN;break;} timestamp=Number(value); }
      if(key==="v1") { const colon=value.indexOf(":");if(colon>=0)signatures.push(value.slice(colon+1)); }
    }
    if(Number.isFinite(timestamp)&&Math.abs(Math.floor(Date.now()/1000)-timestamp)<=300) {
      valid=signingSecrets.some(signingSecret=>{
        const expected=crypto.createHmac("sha512",signingSecret).update(`${timestamp}.`).update(req.rawBody).digest();
        return signatures.some(hex=>{if(!/^[0-9a-f]{128}$/i.test(hex))return false;const actual=Buffer.from(hex,"hex");return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);});
      });
    }
  }
  if(!valid && legacySecret && legacyHeader && /^[0-9a-f]{128}$/i.test(legacyHeader)) {
    const expected=crypto.createHmac("sha512",legacySecret).update(req.rawBody).digest();
    const actual=Buffer.from(legacyHeader,"hex");
    valid=actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
  }
  if(!valid) return res.sendStatus(401);
  const event=req.body;
  if(event?.event === "charge.success" && event?.data?.reference) {
    try { await verifyAndApply(clean(event.data.reference,180)); }
    catch(error){console.error("Paystack webhook processing failed:",error);return res.sendStatus(500);}
  }
  res.sendStatus(200);
});

router.get("/documents/:id", requireAuth, async(req,res)=>{
  const id=Number(req.params.id);
  const doc=await db.prepare(`SELECT d.*,m.user_id manufacturer_user_id FROM manufacturer_verification_documents d JOIN verification_submissions v ON v.id=d.submission_id JOIN manufacturer_profiles m ON m.id=v.manufacturer_id WHERE d.id=? AND d.is_current=1`).get(id);
  if(!doc) return res.sendStatus(404);
  let admin=false;
  if(req.user.accountType!=="manufacturer" || Number(doc.manufacturer_user_id)!==Number(req.user.id)) {
    const admins=(process.env.MANUFA_ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase());
    const user=await getUser(req.user.id); admin=!!user && admins.includes(user.email.toLowerCase());
  }
  if(Number(doc.manufacturer_user_id)!==Number(req.user.id) && !admin) return res.sendStatus(403);
  res.setHeader("Content-Type",doc.mime_type); res.setHeader("Content-Length",doc.size_bytes); res.setHeader("Content-Disposition",`attachment; filename*=UTF-8''${encodeURIComponent(doc.file_name)}`); res.setHeader("Cache-Control","private, no-store");
  const content=await db.pool.query("SELECT content FROM manufacturer_verification_documents WHERE id=$1",[id]);
  res.end(content.rows[0].content);
});

module.exports=router;
module.exports.planState=planState;
module.exports.featureAccess=featureAccess;
module.exports.plans=PLANS;
module.exports.databaseReady=databaseReady;
