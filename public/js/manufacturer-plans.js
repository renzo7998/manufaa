(function () {
  const $ = (selector) => document.querySelector(selector);
  const form = $("#verification-application");
  const summary = $("#verification-summary-card");
  const feedback = $("#plans-feedback");
  const formFeedback = $("#verification-form-feedback");
  const plansModal = $("#plans-modal");
  const modalDialog = plansModal.querySelector(".plans-modal-dialog");
  const modalTitle = $("#plans-modal-title");
  const modalDescription = $("#plans-modal-description");
  const modalPanes = { verified:$("#plans-modal-verified"), verificationStatus:$("#plans-modal-verification-status"), premium:$("#plans-modal-premium"), starter:$("#plans-modal-starter") };
  let state = null;
  let draftSaved = false;
  let modalReturnFocus = null;
  const labels = { draft:"Not applied", payment_pending:"Payment pending", pending:"Under review", additional_info_required:"Additional information required", approved:"Approved", rejected:"Rejected", expired:"Expired", revoked:"Revoked" };
  const money = value => Number(value || 0).toLocaleString("en-NG", {style:"currency",currency:"NGN",maximumFractionDigits:0});
  const date = value => value ? new Date(String(value).replace(" ","T") + (String(value).includes("Z") ? "" : "Z")).toLocaleDateString() : "—";
  const esc = value => escapeHtml(value == null ? "" : value);
  function message(target,text,isError){target.textContent=text || "";target.style.color=isError?"#b3262d":"#21754a";}
  function openPlansModal(plan,trigger){
    modalReturnFocus=trigger||document.activeElement;
    const verificationStatus=state?.verification?.status;
    const applicationInProgress=["pending","payment_pending","approved"].includes(verificationStatus);
    const paneName=plan==="verified"&&applicationInProgress?"verificationStatus":plan;
    Object.entries(modalPanes).forEach(([key,pane])=>{pane.hidden=key!==paneName;});
    if(plan==="verified"){
      if(applicationInProgress){
        modalTitle.textContent=verificationStatus==="approved"?"Verification active":"Verification application in progress";
        modalDescription.textContent="Here’s the current status and what happens next.";
        $("#verification-process-message").textContent=verificationStatus==="approved"?`Your manufacturer is verified${state.verification.expiresAt?` until ${date(state.verification.expiresAt)}`:""}. Premium is available while verification is active.`:verificationStatus==="payment_pending"?"Your payment is pending confirmation. Once confirmed, MANUFA will review your application and documents.":"Your paid application is with the MANUFA review team. You’ll see the result and any request for more information here.";
        $("#renew-verified-plan").hidden=verificationStatus!=="approved";
      }else{
        modalTitle.textContent="Apply for verification";
        modalDescription.textContent="Share your business details and documents. Payment securely starts the review process.";
      }
    }else if(plan==="premium"){
      modalTitle.textContent="Upgrade to Premium";
      modalDescription.textContent=state?.premium?"Your Premium subscription is active.":state?.verified?"Review what’s included, then continue to secure checkout.":"Premium requires approved manufacturer verification. Start the verification process here.";
      $("#premium-process-message").textContent=state?.premium?"Your Premium access is active.":state?.verified?"No automatic renewals. You’ll review and complete payment securely through checkout.":"Complete the verification application and receive approval before Premium checkout becomes available.";
      $("#confirm-premium-checkout").hidden=!state?.verified;
      $("#confirm-premium-checkout").textContent=state?.premium?"Renew Premium":"Continue to secure checkout";
      $("#apply-for-premium-verification").hidden=!!state?.verified||!!state?.premium;
    }else{
      modalTitle.textContent="Starter plan";
      modalDescription.textContent="Your free manufacturer account includes the essentials to get started.";
    }
    plansModal.hidden=false;
    document.body.classList.add("plans-modal-open");
    $("#plans-modal-close").focus();
  }
  function closePlansModal(){
    if(plansModal.hidden)return;
    plansModal.hidden=true;
    document.body.classList.remove("plans-modal-open");
    if(modalReturnFocus?.isConnected)modalReturnFocus.focus();
  }
  function render(){
    const v=state.verification;
    const current=state.currentPlan;
    const planConfig=state.plans?.[current]||{};
    const planPrice=code=>code==="starter"?"Free":money(state.plans?.[code]?.amount||0);
    document.querySelectorAll("[data-plan-price]").forEach(node=>{node.textContent=planPrice(node.dataset.planPrice);});
    document.querySelectorAll("[data-plan-period]").forEach(node=>{const code=node.dataset.planPeriod;node.textContent=code==="starter"?"₦0 forever":state.plans?.[code]?.billingPeriod?`per ${state.plans[code].billingPeriod}`:"";});
    $("#plan-page-status").textContent=current==="premium"?"Premium subscription":current==="verified"?"Verified plan":"Starter plan";
    const ends=state.subscription?.ends_at||v?.expiresAt;
    const days=state.remainingDays;
    const planStatus=current==="starter"?(state.subscription?.status==="expired"?"Expired · Starter access restored":"Free plan"):state.subscription?.status==="active"?(v?.status==="pending"&&current==="verified"?"Active · verification review pending":"Active"):state.subscription?.status||"Active";
    const featureList=(state.features?.features||planConfig.features||[]).map(feature=>`<li>${esc(feature)}</li>`).join("");
    $("#current-plan-card").innerHTML=`<div class="current-plan-main"><p class="plans-eyebrow">${current.toUpperCase()} PLAN</p><h3>${current[0].toUpperCase()+current.slice(1)}</h3><p>${current==="premium"&&!state.verified?"Your paid Premium subscription is active; approve and maintain verification to unlock Premium features.":current==="premium"?"Premium access is active while verification remains active.":current==="verified"&&v?.status==="pending"?"Your paid verification plan is active. MANUFA is reviewing your application; the Verified badge appears after approval.":current==="verified"?"Your verification plan and approval are active.":state.subscription?.status==="expired"?`Your previous ${esc(state.subscription.plan_code)} subscription expired. Starter access is restored; choose a plan below to renew.`:"Your free manufacturer account is ready to use."}</p></div><div class="current-plan-meta"><div><span>Plan price</span><strong>${planPrice(current)}${planConfig.billingPeriod&&current!=="starter"?` / ${esc(planConfig.billingPeriod)}`:""}</strong></div><div><span>Subscription status</span><strong>${esc(planStatus)}</strong></div><div><span>Verification</span><strong>${v?esc(labels[v.status]||v.status):"Not applied"}</strong></div><div><span>Started</span><strong>${date(state.subscription?.starts_at)}</strong></div><div><span>Expires</span><strong>${date(ends)}</strong></div><div><span>Days remaining</span><strong>${days==null?"—":days}</strong></div></div><div class="current-plan-features"><strong>Plan features</strong><ul>${featureList}</ul></div>`;
    const status=v?.status || "not_applied";
    summary.innerHTML=`<h3>${esc(labels[status]||"Not applied")}</h3><p>${v?.adminNotes?`Review team: ${esc(v.adminNotes)}`:status==="pending"?"Your paid application is with the MANUFA review team.":status==="approved"?`Verification expires ${date(v.expiresAt)}. Premium eligibility is based on this active status.`:status==="payment_pending"?"Finish your secure payment to submit your application for review.":"Submit your business details and supporting documents to begin verification."}</p>${v?.createdAt?`<p>Application updated ${date(v.createdAt)} · Payment ${esc(v.paymentStatus||"unpaid")}</p>`:""}${(v?.documents||[]).length?`<p>Documents: ${v.documents.map(d=>`<a href="#" data-doc-id="${Number(d.id)}">${esc(d.file_name)}</a>`).join(" · ")}</p>`:""}`;
    const verifiedButton=$("[data-plan-action=verified]");
    verifiedButton.textContent=state.verified?"Renew verification": ["pending","payment_pending"].includes(status)?"Application in progress":"Apply for verification";
    verifiedButton.disabled=false;
    const premiumButton=$("[data-plan-action=premium]");
    premiumButton.disabled=false;
    premiumButton.textContent=state.premium?"Premium active":state.verified?"Upgrade to Premium":"Apply for verification first";
    $("[data-plan-action=starter]").textContent=current==="starter"?"Current plan":"Starter is free";
    const tbody=$("#payment-history");
    tbody.innerHTML=state.payments.length?state.payments.map(p=>`<tr><td>${esc(p.plan_code)}</td><td>${money(p.amount)}</td><td>${esc(p.reference)}</td><td>${date(p.created_at)}</td><td>${esc(p.status)}</td><td>${esc(p.subscription_status||"—")}</td><td>${date(p.ends_at)}</td><td>${p.status==="pending"?`<button type="button" class="payment-recheck-button" data-payment-reference="${esc(p.reference)}">Verify again</button>`:"—"}</td></tr>`).join(""):`<tr><td colspan="8" class="plans-loading">No payments yet.</td></tr>`;
    draftSaved=!!v && ["draft","rejected","additional_info_required","expired","revoked"].includes(v.status);
    if(v && !form.elements.businessRegistration.value){form.elements.businessRegistration.value=v.businessRegistration||"";form.elements.businessPhone.value=v.businessPhone||state.profile.phone||"";form.elements.factoryAddress.value=v.factoryAddress||[state.profile.city].filter(Boolean).join(", ");form.elements.productionCapacity.value=v.productionCapacity||"";form.elements.experience.value=v.experience||state.profile.years||"";form.elements.notes.value=v.notes||"";const details=v.applicationDetails||{};for(const key of ["businessType","representativeName","representativeRole","authorityBasis","facilityArrangement","machinery","productionProcesses","qualityControl","productionHandling","outsourcingDetails","evidenceConsistency"])if(form.elements[key])form.elements[key].value=details[key]||"";updateOutsourcingDetails();}
    if(!v){form.elements.businessPhone.value=state.profile.phone||"";form.elements.factoryAddress.value=state.profile.city||"";form.elements.experience.value=state.profile.years||"";}
  }
  async function load(){
    try {state=await api("/manufacturer-plans/me");render();}
    catch(error){$("#current-plan-card").innerHTML=`<p>${esc(error.message)}</p>`;summary.innerHTML=`<p>${esc(error.message)}</p>`;message(feedback,error.message,true);}
  }
  function filesAsData(){
    const files=[...form.elements.businessDocuments.files].map(file=>({file,documentType:"business_document"})).concat([...form.elements.facilityPhotos.files].map(file=>({file,documentType:"facility_photo"})));
    files.push(...[...form.elements.identityDocuments.files].map(file=>({file,documentType:"identity_document"})));
    if(files.length>8) return Promise.reject(new Error("Upload up to 8 verification files."));
    if(files.reduce((total,item)=>total+item.file.size,0)>12*1024*1024) return Promise.reject(new Error("Keep all verification files together under 12 MB."));
    return Promise.all(files.map(({file,documentType})=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,documentType,data:reader.result});reader.onerror=()=>reject(new Error(`Could not read ${file.name}.`));reader.readAsDataURL(file);})))
      .then(items=>{if(items.some(item=>atob(item.data.split(",")[1]).length>4*1024*1024))throw new Error("Each verification file must be smaller than 4 MB.");return items;});
  }
  function updateOutsourcingDetails(){const field=$("#outsourcing-details-field");const arrangement=form.elements.productionHandling.value;field.hidden=!arrangement||arrangement==="internal";form.elements.outsourcingDetails.required=arrangement==="outsourced"||arrangement==="mixed";}
  form.elements.productionHandling.addEventListener("change",updateOutsourcingDetails);
  async function saveDraft(){
    message(formFeedback,"Saving your application…",false);
    try{
      const documents=await filesAsData();
      const body=Object.fromEntries(["businessRegistration","businessPhone","factoryAddress","productionCapacity","experience","notes"].map(key=>[key,form.elements[key].value]));
      body.applicationDetails=Object.fromEntries(["businessType","representativeName","representativeRole","authorityBasis","facilityArrangement","machinery","productionProcesses","qualityControl","productionHandling","outsourcingDetails","evidenceConsistency"].map(key=>[key,form.elements[key].value]));
      body.documents=documents;
      await api("/manufacturer-plans/application",{method:"POST",body});
      draftSaved=true;message(formFeedback,"Application saved. Continue to payment when you are ready.",false);await load();
    }catch(error){message(formFeedback,error.message,true);throw error;}
  }
  async function startPayment(plan){
    try{
      if(plan==="verified" && !state?.verified && !draftSaved){await saveDraft();}
      message(feedback,"Connecting to secure checkout…",false);
      const data=await api("/manufacturer-plans/payments/initialize",{method:"POST",body:{plan}});
      location.href=data.authorizationUrl;
    }catch(error){message(feedback,error.message,true);}
  }
  form.addEventListener("submit",async event=>{event.preventDefault();if(!form.reportValidity())return;try{if(!draftSaved)await saveDraft();if(state?.verification?.status==="additional_info_required"&&state.verification.paymentStatus==="paid"){await api("/manufacturer-plans/application/resubmit",{method:"POST",body:{}});closePlansModal();await load();message(feedback,"Updated information sent for review.",false);}else await startPayment("verified");}catch(error){if(error)message(formFeedback,error.message,true);}});
  form.addEventListener("input",()=>{draftSaved=false;});
  form.addEventListener("change",()=>{draftSaved=false;});
  $("#save-verification-draft").addEventListener("click",async()=>{if(!form.reportValidity())return;try{await saveDraft();}catch(_){}});
  $("#plans-modal-close").addEventListener("click",closePlansModal);
  plansModal.querySelectorAll("[data-close-plans-modal]").forEach(button=>button.addEventListener("click",closePlansModal));
  $("#confirm-premium-checkout").addEventListener("click",()=>startPayment("premium"));
  $("#renew-verified-plan").addEventListener("click",()=>startPayment("verified"));
  $("#apply-for-premium-verification").addEventListener("click",()=>openPlansModal("verified",$('[data-plan-action="premium"]')));
  document.addEventListener("keydown",event=>{
    if(plansModal.hidden)return;
    if(event.key==="Escape"){event.preventDefault();closePlansModal();return;}
    if(event.key==="Tab"){
      const focusable=[...modalDialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>!el.closest("[hidden]"));
      if(!focusable.length){event.preventDefault();modalDialog.focus();return;}
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  function handlePlanAction(plan,trigger){
    if(plan==="verified"){
      openPlansModal("verified",trigger);return;
    }
    if(plan==="premium"){
      openPlansModal("premium",trigger);return;
    }
    if(plan==="starter")openPlansModal("starter",trigger);
  }
  document.querySelectorAll(".plan-card").forEach(card=>card.addEventListener("click",event=>{
    const planButton=event.target.closest("[data-plan-action]");
    const plan=planButton?.dataset.planAction||card.dataset.planCard;
    if(planButton?.disabled)return;
    handlePlanAction(plan,planButton||card);
  }));
  summary.addEventListener("click",async event=>{const link=event.target.closest("[data-doc-id]");if(!link)return;event.preventDefault();try{const response=await fetch(API_BASE_URL+"/api/manufacturer-plans/documents/"+link.dataset.docId,{headers:{Authorization:"Bearer "+getToken()}});if(response.status===401){logout();return;}if(!response.ok)throw new Error("Could not download this document.");const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=link.textContent;a.click();URL.revokeObjectURL(url);}catch(error){message(feedback,error.message,true);}});
  $("#payment-history").addEventListener("click",async event=>{
    const button=event.target.closest("[data-payment-reference]");
    if(!button||button.disabled)return;
    button.disabled=true;button.textContent="Verifying…";
    try{
      const result=await api("/manufacturer-plans/payments/verify",{method:"POST",body:{reference:button.dataset.paymentReference}});
      if(result.ok&&result.status==="success"){
        await load();
        message(feedback,result.plan==="verified"?"Payment confirmed. Your verification plan is active; approval review is still required for the Verified badge.":"Payment confirmed. Your Premium plan is active.",false);
      }else if(result.status==="pending"){
        button.textContent="Verify again";
        message(feedback,"Paystack still reports this payment as pending. You can check again later.",false);
      }else{
        button.textContent="Verify again";
        message(feedback,"Paystack did not confirm this payment. "+(result.reason||"Check the payment status before retrying."),true);
      }
    }catch(error){button.textContent="Verify again";message(feedback,error.message||"Could not verify this payment.",true);}
    finally{button.disabled=false;}
  });
  (async()=>{await load();const params=new URLSearchParams(location.search);const reference=params.get("reference")||params.get("trxref");if(reference){try{message(feedback,"Confirming payment with Paystack…",false);const result=await api("/manufacturer-plans/payments/verify",{method:"POST",body:{reference}});history.replaceState({},"",location.pathname);await load();if(result.accessActivated===false)message(feedback,result.message,true);else if(result.ok&&result.status==="success")message(feedback,result.plan==="verified"?"Payment confirmed. Your verification plan is active; approval review is still required for the Verified badge.":"Payment confirmed. Your Premium plan is active.",false);else if(result.status==="pending")message(feedback,"Paystack is still processing your payment. This page will show your plan once it is confirmed.",false);else message(feedback,"Paystack did not complete this payment. You can try again.",true);}catch(error){message(feedback,error.message,true);}}})();
})();
