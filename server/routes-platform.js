const express = require("express");
const crypto = require("crypto");
const db = require("./db");
const { requireAuth, requireRole } = require("./auth");
const { getUser } = require("./users");
const router = express.Router();

const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const makeToken = () => crypto.randomBytes(32).toString("hex");
const clean = (v, max=2000) => String(v == null ? "" : v).trim().slice(0,max);
const plansNow = () => new Date().toISOString().slice(0,19).replace("T"," ");
const plansAddDays = (value, days) => new Date(new Date(String(value).replace(" ","T")+(String(value).includes("Z")?"":"Z")).getTime()+days*86400000).toISOString().slice(0,19).replace("T"," ");
async function notify(userId, type, title, body, link) {
  await db.prepare("INSERT INTO notifications(user_id,type,title,body,link) VALUES(?,?,?,?,?)")
    .run(userId,type,title,body,link || null);
}
async function adminOnly(req,res,next) {
  const configured = (process.env.MANUFA_ADMIN_EMAILS || "").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  const user = await getUser(req.user.id);
  if (!user || !configured.includes(user.email.toLowerCase())) return res.status(403).json({error:"Administrator access required."});
  next();
}

// Email verification: token delivery is logged in development. Configure a mail provider before production.
router.post("/email/verification", requireAuth, async (req, res) => {
  const user = await getUser(req.user.id);
  if (!user) return res.status(404).json({error:"Account not found."});
  if (user.email_verified) return res.json({ok:true, alreadyVerified:true});
  const token = makeToken();
  await db.prepare(`
  INSERT INTO email_tokens(user_id, token_hash, purpose, expires_at)
  VALUES (?, ?, ?, to_char((NOW() AT TIME ZONE 'UTC') + INTERVAL '24 hours', 'YYYY-MM-DD HH24:MI:SS'))
`)
    .run(user.id,hash(token),"verify");
  console.log(`[MANUFA DEV EMAIL] Verification token for ${user.email}: ${token}`);
  res.json({ok:true,message:"Verification instructions have been generated. In development, check the server terminal for the token.", ...(process.env.NODE_ENV !== "production" ? {devToken:token}: {})});
});
router.post("/email/verify", async (req, res) => {
  const token = clean(req.body.token,200);
  const row = await db.prepare("SELECT * FROM email_tokens WHERE token_hash=? AND purpose='verify' AND used_at IS NULL AND expires_at::timestamp > (NOW() AT TIME ZONE 'UTC')").get(hash(token));
  if (!row) return res.status(400).json({error:"This verification link is invalid or expired."});
  await db.prepare("UPDATE users SET email_verified=1 WHERE id=?").run(row.user_id);
  await db.prepare("UPDATE email_tokens SET used_at=NOW() WHERE id=?").run(row.id);
  res.json({ok:true,message:"Email verified."});
});
router.post("/password/forgot", async (req, res) => {
  const email=clean(req.body.email,200).toLowerCase();
  const user=await db.prepare("SELECT * FROM users WHERE email=?").get(email);
  // Generic response prevents account enumeration.
  if (user) {
    const token=makeToken();
    await db.prepare("INSERT INTO email_tokens(user_id,token_hash,purpose,expires_at) VALUES(?,?,?,to_char((NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour', 'YYYY-MM-DD HH24:MI:SS'))").run(user.id,hash(token),"reset");
    console.log(`[MANUFA DEV EMAIL] Password reset token for ${email}: ${token}`);
  }
  res.json({ok:true,message:"If the account exists, password reset instructions will be sent."});
});
router.post("/password/reset", async (req, res) => {
  const token=clean(req.body.token,200), password=String(req.body.password||"");
  if(password.length<8) return res.status(400).json({error:"Use a password with at least 8 characters."});
  const row=await db.prepare("SELECT * FROM email_tokens WHERE token_hash=? AND purpose='reset' AND used_at IS NULL AND expires_at::timestamp > (NOW() AT TIME ZONE 'UTC')").get(hash(token));
  if(!row) return res.status(400).json({error:"This reset token is invalid or expired."});
  const bcrypt=require("bcryptjs");
  await db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(bcrypt.hashSync(password,12),row.user_id);
  await db.prepare("UPDATE email_tokens SET used_at=NOW() WHERE id=?").run(row.id);
  res.json({ok:true,message:"Password updated. Please log in again."});
});
// Manufacturer checks their own verification application.

router.get("/verification/me", requireAuth, requireRole("manufacturer"), async (req, res) => {
  try {
    const profile = await db.prepare(
      "SELECT id FROM manufacturer_profiles WHERE user_id=?"
    ).get(req.user.id);

    if (!profile) {
      return res.status(404).json({
        error: "Manufacturer profile not found."
      });
    }

    const submission = await db.prepare(`
      SELECT id, business_registration, evidence, notes,
             status, admin_notes, created_at, reviewed_at
      FROM verification_submissions
      WHERE manufacturer_id=?
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `).get(profile.id);

    res.json({
      verified: submission?.status === "approved",
      submission: submission || null
    });

  } catch (error) {
    console.error("Verification status error:", error);
    res.status(500).json({
      error: "Could not load verification status."
    });
  }
});

// Manufacturer verification submission.
router.post("/verification", requireAuth, requireRole("manufacturer"), async (req, res) => {
  res.status(410).json({error:"Verification applications now require a saved application and confirmed payment. Use the Plans & Verification page."});
});

// Brand quote request creation and participant-only access.
router.post("/quotes", requireAuth, requireRole("brand"), async (req, res) =>{
  const manufacturerId=Number(req.body.manufacturerId), quantity=Number(req.body.quantity);
  const productType=clean(req.body.productType,100), details=clean(req.body.details,3000);
  const maker=await db.prepare("SELECT * FROM manufacturer_profiles WHERE id=?").get(manufacturerId);
  if(!maker || !productType || !details || !Number.isInteger(quantity) || quantity<1) return res.status(400).json({error:"Enter a product type, valid quantity and project details."});
  const result=await db.prepare("INSERT INTO quote_requests(brand_user_id,manufacturer_id,product_type,quantity,fabric,details) VALUES(?,?,?,?,?,?)")
    .run(req.user.id,manufacturerId,productType,quantity,clean(req.body.fabric,120),details);
  await notify(maker.user_id,"quote_request","New quote request",`A brand requested a quote for ${productType} (${quantity} units).`,"manufacturer-dashboard.html#quotes");
  res.status(201).json({quoteId:Number(result.lastInsertRowid),status:"pending"});
});
router.get("/quotes", requireAuth, async (req, res) =>{
  let rows;
  if(req.user.accountType==="brand") rows=await db.prepare(`SELECT q.*,m.name manufacturer_name FROM quote_requests q JOIN manufacturer_profiles m ON m.id=q.manufacturer_id WHERE q.brand_user_id=? ORDER BY q.created_at DESC`).all(req.user.id);
  else rows=await db.prepare(`SELECT q.*,u.name brand_name FROM quote_requests q JOIN manufacturer_profiles m ON m.id=q.manufacturer_id JOIN users u ON u.id=q.brand_user_id WHERE m.user_id=? ORDER BY q.created_at DESC`).all(req.user.id);
  res.json({quotes:rows});
});
router.patch("/quotes/:id", requireAuth, requireRole("manufacturer"), async (req, res) =>{
  const quote=await db.prepare(`SELECT q.*,m.user_id manufacturer_user_id FROM quote_requests q JOIN manufacturer_profiles m ON m.id=q.manufacturer_id WHERE q.id=?`).get(Number(req.params.id));
  if(!quote || quote.manufacturer_user_id!==req.user.id) return res.status(404).json({error:"Quote request not found."});
  const price=Number(req.body.quotedPrice), status=clean(req.body.status,20);
  if(!["quoted","declined"].includes(status) || (status==="quoted" && (!Number.isInteger(price)||price<0))) return res.status(400).json({error:"Provide a valid quote price or decline the request."});
  await db.prepare("UPDATE quote_requests SET status=?,quoted_price=?,lead_time=?,response_note=?,updated_at=NOW() WHERE id=?")
    .run(status,status==="quoted"?price:null,clean(req.body.leadTime,100),clean(req.body.responseNote,1500),quote.id);
  await notify(quote.brand_user_id,"quote_update",status==="quoted"?"Your quote is ready":"Quote request declined",status==="quoted"?`The manufacturer quoted ${price}.`:"The manufacturer declined your request.","brand-dashboard.html#quotes");
  res.json({ok:true});
});

// Reviews: one review per brand/manufacturer pair; must have an existing quote.
router.post("/reviews", requireAuth, requireRole("brand"), async (req, res) =>{
  const manufacturerId=Number(req.body.manufacturerId), rating=Number(req.body.rating), comment=clean(req.body.comment,1500);
  const hasRelationship=await db.prepare("SELECT 1 FROM quote_requests WHERE brand_user_id=? AND manufacturer_id=? AND status IN ('quoted','accepted','closed')").get(req.user.id,manufacturerId);
  if(!hasRelationship) return res.status(403).json({error:"You can review a manufacturer after a quote interaction."});
  if(!Number.isInteger(rating)||rating<1||rating>5||!comment) return res.status(400).json({error:"Choose a rating and enter a comment."});
  await db.prepare("INSERT INTO reviews(brand_user_id,manufacturer_id,rating,comment) VALUES(?,?,?,?) ON CONFLICT(brand_user_id,manufacturer_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,created_at=NOW()").run(req.user.id,manufacturerId,rating,comment);
  const avg=Number((await db.prepare("SELECT AVG(rating) avg FROM reviews WHERE manufacturer_id=?").get(manufacturerId)).avg || 0);
  await db.prepare("UPDATE manufacturer_profiles SET rating=? WHERE id=?").run(Number(avg.toFixed(2)),manufacturerId);
  const maker=await db.prepare("SELECT user_id FROM manufacturer_profiles WHERE id=?").get(manufacturerId);
  await notify(maker.user_id,"review","New brand review",`A brand left a ${rating}-star review.`,"manufacturer-dashboard.html#reviews");
  res.status(201).json({ok:true,rating:Number(avg.toFixed(2))});
});
router.get("/reviews/:manufacturerId", async (req, res) =>{
  const reviews=await db.prepare("SELECT r.id,r.rating,r.comment,r.created_at,u.name brand_name FROM reviews r JOIN users u ON u.id=r.brand_user_id WHERE r.manufacturer_id=? ORDER BY r.created_at DESC").all(Number(req.params.manufacturerId));
  res.json({reviews});
});

router.get("/notifications", requireAuth, async (req, res) =>{
  const notifications=await db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 60").all(req.user.id);
  res.json({notifications,unread:notifications.filter(n=>!n.read_at).length});
});
router.patch("/notifications/:id/read", requireAuth, async (req, res) =>{
  await db.prepare("UPDATE notifications SET read_at=NOW() WHERE id=? AND user_id=?").run(Number(req.params.id),req.user.id);
  res.json({ok:true});
});
router.post("/notifications/read-all", requireAuth, async (req, res) => {
  await db.prepare(`
    UPDATE notifications
    SET read_at = NOW()
    WHERE user_id = ? AND read_at IS NULL
  `).run(req.user.id);

  res.json({ ok: true });
});

// Admin overview and moderation.
router.get("/admin/overview", requireAuth, adminOnly, async (req, res) =>{
  const one = async (sql) => (await db.prepare(sql).get()).n;
const stats = {
  users: await one("SELECT COUNT(*) n FROM users WHERE deleted_at IS NULL"),
  brands: await one("SELECT COUNT(*) n FROM users WHERE account_type='brand' AND deleted_at IS NULL"),
  manufacturers: await one("SELECT COUNT(*) n FROM users WHERE account_type='manufacturer' AND deleted_at IS NULL"),
  products: await one("SELECT COUNT(*) n FROM products"),
  pendingVerifications: await one("SELECT COUNT(*) n FROM verification_submissions WHERE status='pending'"),
  quotes: await one("SELECT COUNT(*) n FROM quote_requests"),
  activeUsers: await one("SELECT COUNT(*) n FROM users WHERE last_login_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '30 days'"),
  signupsToday: await one("SELECT COUNT(*) n FROM users WHERE created_at::timestamp::date = (NOW() AT TIME ZONE 'UTC')::date"),
  signupsWeek: await one("SELECT COUNT(*) n FROM users WHERE created_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'"),
  signupsMonth: await one("SELECT COUNT(*) n FROM users WHERE created_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '30 days'")
};
const revenue = await db.prepare(`SELECT
  COALESCE(SUM(amount_kobo) FILTER (WHERE paid_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'),0) AS week,
  COALESCE(SUM(amount_kobo) FILTER (WHERE paid_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '30 days'),0) AS month,
  COALESCE(SUM(amount_kobo) FILTER (WHERE paid_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '6 months'),0) AS sixMonths,
  COALESCE(SUM(amount_kobo) FILTER (WHERE paid_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 year'),0) AS year
  FROM manufacturer_payments WHERE status='success' AND paid_at IS NOT NULL`).get();
const registrations = await db.prepare(`
  SELECT created_at::timestamp::date AS day, COUNT(*) AS total
  FROM users
  WHERE created_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '364 days'
  GROUP BY created_at::timestamp::date
  ORDER BY day
`).all();
  const activity=await db.prepare(`SELECT * FROM (
    SELECT 'signup' type, name title, email detail, created_at at FROM users
    UNION ALL SELECT 'quote' type, 'Quote request' title, product_type || ' · ' || quantity || ' units' detail, created_at at FROM quote_requests
    UNION ALL SELECT 'verification' type, 'Manufacturer verification' title, status detail, created_at at FROM verification_submissions
    UNION ALL SELECT 'product' type, 'New product listing' title, name detail, created_at at FROM products
    UNION ALL SELECT 'account_deleted' type, 'Account deactivated' title, COALESCE(target_name,'Account') || ' · ' || COALESCE(target_email,'') detail, created_at at FROM admin_activity_logs WHERE action='account_deleted'
  ) ORDER BY at DESC LIMIT 15`).all();
  res.json({stats,revenue,registrations,activity,
    verifications:await db.prepare(`SELECT v.*,CASE WHEN v.status='approved' AND v.expires_at IS NOT NULL AND v.expires_at::timestamp <= (NOW() AT TIME ZONE 'UTC') THEN 'expired' ELSE v.status END AS effective_status,m.name manufacturer_name,m.description manufacturer_description,m.city manufacturer_city,m.country manufacturer_country,m.years manufacturer_years,m.categories manufacturer_categories,m.moq manufacturer_moq,m.price manufacturer_price,m.profile_image manufacturer_image,u.email,(SELECT json_agg(json_build_object('id',d.id,'name',d.file_name,'type',d.document_type,'size',d.size_bytes)) FROM manufacturer_verification_documents d WHERE d.submission_id=v.id AND d.is_current=1) documents,(SELECT json_agg(json_build_object('id',rh.id,'status',rh.new_status,'notes',rh.notes,'at',rh.created_at) ORDER BY rh.created_at DESC) FROM verification_review_history rh WHERE rh.submission_id=v.id) review_history FROM verification_submissions v JOIN manufacturer_profiles m ON m.id=v.manufacturer_id JOIN users u ON u.id=m.user_id ORDER BY v.created_at DESC`).all(),
    payments:await db.prepare(`SELECT p.id,p.user_id,p.manufacturer_id,p.plan_code,p.amount_kobo,p.currency,p.reference,p.status,p.created_at,p.paid_at,m.name manufacturer_name,u.email,s.ends_at FROM manufacturer_payments p JOIN manufacturer_profiles m ON m.id=p.manufacturer_id JOIN users u ON u.id=p.user_id LEFT JOIN manufacturer_subscriptions s ON s.payment_id=p.id ORDER BY p.created_at DESC LIMIT 250`).all(),
    users:await db.prepare("SELECT id,name,email,account_type,email_verified,is_suspended,created_at,last_login_at,deleted_at FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100").all(),
    products:await db.prepare(`SELECT p.id,p.name,p.category,p.price,p.moq,p.created_at,m.name manufacturer_name,u.email FROM products p JOIN manufacturer_profiles m ON m.id=p.manufacturer_id JOIN users u ON u.id=m.user_id ORDER BY p.created_at DESC LIMIT 100`).all(),
    quotes:await db.prepare(`SELECT q.id,q.product_type,q.quantity,q.status,q.created_at,u.name brand_name,u.email,m.name manufacturer_name FROM quote_requests q JOIN users u ON u.id=q.brand_user_id JOIN manufacturer_profiles m ON m.id=q.manufacturer_id ORDER BY q.created_at DESC LIMIT 100`).all()
  });
});
router.get("/admin/users", requireAuth, adminOnly, async (req, res) =>{
  const q=clean(req.query.q,120).toLowerCase(), type=clean(req.query.type,20);
  let sql="SELECT id,name,email,account_type,email_verified,is_suspended,created_at,last_login_at,deleted_at FROM users WHERE deleted_at IS NULL", args=[];
  if(q){sql+=" AND (lower(name) LIKE ? OR lower(email) LIKE ?)";args.push(`%${q}%`,`%${q}%`)}
  if(["brand","manufacturer"].includes(type)){sql+=" AND account_type=?";args.push(type)}
  sql+=" ORDER BY created_at DESC LIMIT 200";
  res.json({users:await db.prepare(sql).all(...args)});
});

// Account deletion is deliberately a soft-deactivation. The existing schema uses
// ON DELETE CASCADE for profiles and marketplace records, so deleting users rows
// would destroy conversations, messages, products, quotes, reviews and saved items.
router.delete("/admin/users/:id", requireAuth, adminOnly, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isSafeInteger(targetId) || targetId <= 0) return res.status(400).json({error:"Invalid account ID."});
  const configuredAdmins = (process.env.MANUFA_ADMIN_EMAILS || "").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    const targetResult = await client.query("SELECT id,name,email,account_type,is_suspended,deleted_at FROM users WHERE id=$1 FOR UPDATE", [targetId]);
    const target = targetResult.rows[0];
    if (!target) { await client.query("ROLLBACK"); return res.status(404).json({error:"Account not found."}); }
    if (target.deleted_at) { await client.query("ROLLBACK"); return res.status(409).json({error:"This account has already been deactivated."}); }
    if (configuredAdmins.includes(String(target.email).toLowerCase())) {
      await client.query("ROLLBACK");
      return res.status(403).json({error:"Configured administrator accounts cannot be deleted from this screen."});
    }
    const adminResult = await client.query("SELECT name,email FROM users WHERE id=$1", [req.user.id]);
    const admin = adminResult.rows[0];
    await client.query(`
      UPDATE users
      SET name='Deleted MANUFA account',
          email='deleted+' || id::text || '@accounts.manufa.invalid',
          password_hash='', email_verified=0, is_suspended=1,
          deleted_at=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'),
          auth_version=COALESCE(auth_version,0)+1
      WHERE id=$1
    `, [targetId]);
    await client.query("DELETE FROM email_tokens WHERE user_id=$1", [targetId]);
    await client.query(`
      INSERT INTO admin_activity_logs(admin_user_id,action,target_user_id,target_name,target_email,target_account_type,details)
      VALUES($1,'account_deleted',$2,$3,$4,$5,$6)
    `, [req.user.id,target.id,target.name,target.email,target.account_type,JSON.stringify({adminEmail:admin?.email || null, method:"admin_soft_deactivation", businessRecordsPreserved:true})]);
    await client.query("COMMIT");
    return res.json({ok:true,message:"Account deactivated. Existing marketplace and business records were preserved."});
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
});

router.patch("/admin/products/:id", requireAuth, adminOnly, async (req, res) =>{
  const product=await db.prepare("SELECT id FROM products WHERE id=?").get(Number(req.params.id));
  if(!product)return res.status(404).json({error:"Product not found."});
  await db.prepare("DELETE FROM products WHERE id=?").run(product.id);res.json({ok:true});
});
router.patch("/admin/verifications/:id", requireAuth, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  const status = clean(req.body.status, 20);
  const notes = clean(req.body.adminNotes, 1500);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid verification ID." });
  }

  if (!["approved", "rejected", "revoked", "additional_info_required"].includes(status)) {
    return res.status(400).json({ error: "Invalid review decision." });
  }

  const client = await db.pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(`
      SELECT v.*, m.user_id
      FROM verification_submissions v
      JOIN manufacturer_profiles m ON m.id = v.manufacturer_id
      WHERE v.id = $1
      FOR UPDATE OF v, m
    `, [id]);

    const item = result.rows[0];
if (!item) {
  await client.query("ROLLBACK");
  return res.status(404).json({ error: "Submission not found." });
}
const latest = await client.query(`
  SELECT id
  FROM verification_submissions
  WHERE manufacturer_id = $1
  ORDER BY created_at DESC, id DESC
  LIMIT 1
`, [item.manufacturer_id]);

if (Number(latest.rows[0]?.id) !== Number(item.id)) {
  await client.query("ROLLBACK");
  return res.status(409).json({
    error: "This application is no longer the latest submission."
  });
}

    if (status === "revoked" && item.status !== "approved") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "Only an approved manufacturer can have verification revoked."
      });
    }

    if ((status === "approved" || status === "rejected" || status === "additional_info_required") && item.status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Only pending applications can be approved or rejected." });
    }
    if ((status === "revoked" || status === "rejected" || status === "additional_info_required") && !notes) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Add a reason or feedback for this review decision." });
    }

    if (status === "approved" && item.payment_status !== "legacy" && item.payment_status !== "paid") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "A successful verification payment is required before approval." });
    }

    let verifiedUntil=null;
    let paidPaymentId=item.payment_id;
    if(status==="approved"&&paidPaymentId){
      const paidSubscription=await client.query("SELECT status,starts_at,ends_at FROM manufacturer_subscriptions WHERE payment_id=$1 AND plan_code='verified' FOR UPDATE",[paidPaymentId]);
      const paidPlan=paidSubscription.rows[0];
      if(paidPlan?.status==="active"&&paidPlan.ends_at){
        if(new Date(String(paidPlan.ends_at).replace(" ","T")+"Z")<=new Date()){
          await client.query("ROLLBACK");
          return res.status(409).json({error:"The paid verification period has expired. Renew the plan before approving this application."});
        }
        verifiedUntil=paidPlan.ends_at;
      }else if(paidPlan?.status==="pending_review"){
        const start=plansNow();
        verifiedUntil=plansAddDays(start,365);
        await client.query("UPDATE manufacturer_subscriptions SET status='active',starts_at=$1,ends_at=$2,updated_at=$1 WHERE payment_id=$3 AND plan_code='verified'",[start,verifiedUntil,paidPaymentId]);
      }
    }
    if(status==="approved"&&!verifiedUntil)verifiedUntil=plansAddDays(plansNow(),365);

    await client.query(`
      UPDATE verification_submissions
      SET status = $1, admin_notes = $2, reviewed_at = NOW(), updated_at = NOW(),
          expires_at = CASE WHEN $1='approved' THEN $4 ELSE expires_at END
      WHERE id = $3
    `, [status, notes, id, verifiedUntil]);

    await client.query(`INSERT INTO verification_review_history(submission_id,admin_user_id,previous_status,new_status,notes) VALUES($1,$2,$3,$4,$5)`,[id,req.user.id,item.status,status,notes||null]);

    await client.query(`
      UPDATE manufacturer_profiles
      SET verified = $1
      WHERE id = $2
    `, [status === "approved" ? 1 : 0, item.manufacturer_id]);

    if (status === "rejected") {
      if (paidPaymentId) await client.query("UPDATE manufacturer_subscriptions SET status='rejected',updated_at=NOW() WHERE payment_id=$1 AND plan_code='verified'",[paidPaymentId]);
    }

    const title = status === "approved"
      ? "Manufacturer verified"
      : status === "revoked"
        ? "Verification revoked"
        : status === "additional_info_required" ? "More information needed" : "Verification update";

    const body = status === "approved"
      ? "Your manufacturer profile is now verified."
      : status === "revoked"
        ? `Your manufacturer verification has been revoked. ${notes}`
        : status === "additional_info_required" ? `Please update your verification application. ${notes}` : `Your verification was not approved. ${notes}`;

    await client.query(`
      INSERT INTO notifications(user_id, type, title, body, link)
      VALUES($1, 'verification', $2, $3, 'manufacturer-dashboard.html')
    `, [item.user_id, title, body]);

    await client.query("COMMIT");

    res.json({ ok: true, status });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Verification review error:", error);
    res.status(500).json({ error: "Could not update manufacturer verification." });
  } finally {
    client.release();
  }
});
router.patch("/admin/users/:id/suspension", requireAuth, adminOnly, async (req, res) =>{
  await db.prepare("UPDATE users SET is_suspended=? WHERE id=?").run(req.body.suspended?1:0,Number(req.params.id));
  res.json({ok:true});
});
module.exports=router;
