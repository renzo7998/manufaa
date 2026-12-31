let dashboardData = null;
const $ = (selector) => document.querySelector(selector);
const money = (value) => '₦' + Number(value || 0).toLocaleString('en-NG');
function parseDbDate(value) {
  if (!value) return null;
  const raw = String(value).trim().replace(' ', 'T');
  const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
const dateFmt = (value) => { const date = parseDbDate(value); return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; };
const timeFmt = (value) => { const date = parseDbDate(value); return date ? date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Never'; };

function showError(message) {
  $('#errorBox').textContent = message;
  $('#errorBox').classList.remove('success');
  $('#errorBox').classList.remove('hidden');
}
function hideError() { $('#errorBox').classList.add('hidden'); }
function empty(message) { return `<div class="empty-state">${escapeHtml(message)}</div>`; }
function badge(text, kind = '') { return `<span class="badge ${kind}">${escapeHtml(text)}</span>`; }
function formatCount(value) { return Number(value || 0).toLocaleString(); }

function statCard(label, value, foot, icon, tone) {
  return `<article class="stat-card tone-${tone}">
    <div class="stat-top"><span>${label}</span><span class="stat-icon" aria-hidden="true">${icon}</span></div>
    <div class="stat-value">${formatCount(value)}</div><div class="stat-foot">${foot}</div>
  </article>`;
}

function renderStats(stats) {
  const icons = {
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c0-3 2.3-5 5.5-5s5.5 2 5.5 5M16 5.2a3.1 3.1 0 0 1 0 5.9M17 14c2.2.5 3.5 2.2 3.5 4.5"/></svg>',
    manufacturers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 20V9l6 3V9l6 3V5l6 3v12H3Z"/><path d="M7 16h2m3 0h2m3 0h2"/></svg>',
    brands: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h10l6 6-9 9-7-7V5Z"/><circle cx="9" cy="10" r="1.3"/></svg>',
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v8.5"/></svg>'
  };
  $('#statsGrid').innerHTML = [
    statCard('Total users', stats.users, `${formatCount(stats.signupsToday)} registered today`, icons.users, 'blue'),
    statCard('Manufacturers', stats.manufacturers, 'Registered production partners', icons.manufacturers, 'purple'),
    statCard('Brands', stats.brands, 'Registered clothing brands', icons.brands, 'red'),
    statCard('Products', stats.products, 'Current marketplace listings', icons.products, 'green'),
    `<button class="stat-card stat-card-button tone-green" id="revenueStat" type="button" aria-haspopup="dialog" aria-controls="revenueDialog">
      <span class="stat-top"><span>Revenue (30 days)</span><span class="stat-icon" aria-hidden="true">₦</span></span>
      <span class="stat-value">${money(Number(dashboardData?.revenue?.month || 0) / 100)}</span><span class="stat-foot">Tap to view weekly, monthly and yearly totals</span>
    </button>`
  ].join('');

  const pending = Number(stats.pendingVerifications || 0);
  const pendingBadge = $('#pendingBadge');
  pendingBadge.textContent = formatCount(pending);
  pendingBadge.hidden = pending < 1;
  const userTotal = Math.max(1, Number(stats.users || 0));
  const brandShare = Math.round(Number(stats.brands || 0) / userTotal * 100);
  const manufacturerShare = Math.round(Number(stats.manufacturers || 0) / userTotal * 100);
  $('#accountMix').innerHTML = `
    <div class="mix-row"><div class="mix-label"><span>Brands</span><b>${formatCount(stats.brands)} · ${brandShare}%</b></div><div class="mix-track"><div class="mix-fill" style="width:${brandShare}%"></div></div></div>
    <div class="mix-row"><div class="mix-label"><span>Manufacturers</span><b>${formatCount(stats.manufacturers)} · ${manufacturerShare}%</b></div><div class="mix-track"><div class="mix-fill alt" style="width:${manufacturerShare}%"></div></div></div>`;
}

function renderChart(rows, rangeDays = 30) {
  const counts = new Map(rows.map((row) => [String(row.day).slice(0, 10), Number(row.total || 0)]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const days = [];
  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - offset);
    const key = date.toISOString().slice(0, 10);
    days.push({ day: key, total: counts.get(key) || 0 });
  }

  const maxValue = Math.max(1, ...days.map((day) => day.total));
  const axisMax = Math.max(4, Math.ceil(maxValue / 4) * 4);
  const left = 50, right = 744, top = 20, bottom = 148;
  const xAt = (index) => left + (right - left) * index / (days.length - 1);
  const yAt = (value) => bottom - (bottom - top) * value / axisMax;
  const points = days.map((day, index) => `${xAt(index).toFixed(1)},${yAt(day.total).toFixed(1)}`);
  const line = points.join(' ');
  const area = `M${left},${bottom} L${points.join(' L')} L${right},${bottom} Z`;
  const grid = [0, 1, 2, 3, 4].map((step) => {
    const value = axisMax * (4 - step) / 4;
    const y = top + (bottom - top) * step / 4;
    return `<line class="chart-grid-line" x1="${left}" y1="${y}" x2="${right}" y2="${y}"/><text class="chart-axis-label" x="4" y="${y + 3}">${formatCount(Math.round(value))}</text>`;
  }).join('');
  const labelIndices = Array.from(new Set([0, 1, 2, 3, 4].map((step) => Math.round((days.length - 1) * step / 4))));
  const dateLabels = labelIndices.map((index) => {
    const date = new Date(`${days[index].day}T12:00:00Z`);
    return `<text class="chart-axis-label" x="${xAt(index)}" y="174" text-anchor="${index === 0 ? 'start' : index === days.length - 1 ? 'end' : 'middle'}">${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}</text>`;
  }).join('');
  const last = days[days.length - 1];
  const lastPoint = `<circle class="chart-point" cx="${right}" cy="${yAt(last.total)}" r="4"/>`;

  $('#growthChart').innerHTML = `<svg viewBox="0 0 760 190" role="img" aria-label="Daily user registrations over the last ${rangeDays} days">
    <defs><linearGradient id="usersArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d93636" stop-opacity=".34"/><stop offset="100%" stop-color="#d93636" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path class="chart-area-fill" d="${area}"/><polyline class="chart-series" points="${line}"/>${lastPoint}${dateLabels}
  </svg>`;
}

function renderActivity(rows, target) {
  $(target).innerHTML = rows.length ? rows.map((item) => `<div class="activity-row"><span class="activity-dot" aria-hidden="true"></span><div class="activity-copy"><b>${escapeHtml(item.title || item.type)}</b><small>${escapeHtml(item.detail || '')} · ${escapeHtml(item.type || 'event')}</small></div><span class="activity-time">${timeFmt(item.at)}</span></div>`).join('') : empty('No platform activity yet.');
}

function renderModerationQueue(rows) {
  const pending = rows.filter((item) => item.status === 'pending').slice(0, 4);
  $('#moderationQueue').innerHTML = pending.length ? pending.map((item) => `<div class="moderation-item"><span class="moderation-icon" aria-hidden="true">✓</span><div class="moderation-copy"><b>${escapeHtml(item.manufacturer_name)}</b><small>${escapeHtml([item.manufacturer_city, item.manufacturer_country].filter(Boolean).join(', ') || 'Location not provided')} · ${dateFmt(item.created_at)}</small></div><span class="badge warn">Pending</span></div>`).join('') : '<div class="moderation-empty">No pending manufacturer verifications.</div>';
}

function renderUsers(rows) {
  $('#userResultCount').textContent = `${formatCount(rows.length)} ACCOUNTS`;
  $('#usersTable').innerHTML = rows.length ? rows.map((user) => `<tr>
    <td><b>${escapeHtml(user.name)}</b><span class="subtext">${escapeHtml(user.email)}</span></td>
    <td>${badge(user.account_type)}</td>
    <td>${user.email_verified ? badge('Verified', 'good') : badge('Unverified', 'warn')}</td>
    <td>${timeFmt(user.last_login_at)}</td>
    <td>${user.is_suspended ? badge('Suspended', 'bad') : badge('Active', 'good')}</td>
    <td><div class="row-actions"><button class="small-btn ${user.is_suspended ? '' : 'danger'}" onclick="toggleSuspension(${user.id},${!user.is_suspended})">${user.is_suspended ? 'Restore' : 'Suspend'}</button><button class="small-btn danger" onclick="deleteUserAccount(${user.id},'${escapeHtml(user.name).replace(/'/g, '&#39;')}','${escapeHtml(user.email).replace(/'/g, '&#39;')}','${user.account_type}')">Delete</button></div></td>
  </tr>`).join('') : `<tr><td colspan="6">${empty('No matching accounts found.')}</td></tr>`;
}

function renderVerifications(rows) {
  $('#verificationCount').textContent = `${rows.length} SUBMISSIONS`;
  $('#verificationList').innerHTML = rows.length ? rows.map((item) => {
    const status = item.effective_status || item.status;
    let evidence = [];
    try { evidence = JSON.parse(item.evidence || '[]'); } catch {}
    let details = item.application_details || {};
    if (typeof details === 'string') { try { details = JSON.parse(details); } catch { details = {}; } }
    const authenticityStatus = item.business_authenticity_status || 'not_assessed';
    const capabilityStatus = item.manufacturing_capability_status || 'not_assessed';
    const assessmentOptions = current => [['not_assessed','Not assessed'],['supported','Supported'],['incomplete','Incomplete'],['not_supported','Not supported'],['not_applicable','Not applicable']].map(([value,label])=>`<option value="${value}"${current===value?' selected':''}>${label}</option>`).join('');
    const assessmentFields = status === 'pending' ? `<section class="verification-assessments" aria-label="Independent verification assessments">
      <h3>Business authenticity assessment</h3><p>Assess identity, authority, registration, contact and operating-location consistency independently.</p>
      <label>Finding<select id="auth-assessment-${item.id}">${assessmentOptions(authenticityStatus)}</select></label>
      <label>Review notes<textarea id="auth-notes-${item.id}" rows="3" maxlength="1500" placeholder="Evidence reviewed, gaps or reason for this finding">${escapeHtml(item.business_authenticity_notes||'')}</textarea></label>
      <h3>Manufacturing capability assessment</h3><p>Assess facilities, equipment, process, capacity, quality controls and internal or partner production separately.</p>
      <label>Finding<select id="capability-assessment-${item.id}">${assessmentOptions(capabilityStatus)}</select></label>
      <label>Review notes<textarea id="capability-notes-${item.id}" rows="3" maxlength="1500" placeholder="Evidence reviewed, gaps or reason for this finding">${escapeHtml(item.manufacturing_capability_notes||'')}</textarea></label>
      <p class="assessment-approval-help">Approval requires both findings to be marked Supported. Save these assessments before making a final decision.</p>
      <button class="small-btn" type="button" onclick="saveVerificationAssessment(${item.id})">Save assessments</button>
    </section>` : '';

    const docs = Array.isArray(item.documents) ? item.documents : [];
    const actions = status === 'payment_pending'
      ? `<div class="payment-pending-actions"><p>Run a read-only Paystack and account comparison. This diagnostic does not update payments or subscriptions.</p><button class="small-btn" type="button" onclick="checkVerificationPayment(${item.id},this)">Run payment diagnostic</button><span class="payment-check-result" role="status"></span></div>`
      : status === 'pending'
      ? `<div class="verification-actions"><input id="admin-note-${item.id}" placeholder="Reason or feedback (required for other actions)" aria-label="Review note to manufacturer"><button class="primary-btn" onclick="reviewVerification(${item.id},'approved')">Approve</button><button class="small-btn" onclick="reviewVerification(${item.id},'additional_info_required')">Request information</button><button class="small-btn danger" onclick="reviewVerification(${item.id},'rejected')">Reject</button></div>`
      : status === 'approved'
        ? `<div class="verification-actions"><input id="admin-note-${item.id}" placeholder="Reason for revocation" aria-label="Reason for revocation"><button class="small-btn danger" onclick="reviewVerification(${item.id},'revoked')">Revoke verification</button></div>`
        : '';

    const statusLabel = status === 'payment_pending' ? 'Payment pending' : status;
    return `<article class="verification-card"><div class="verification-top"><div><b>${escapeHtml(item.manufacturer_name)}</b><div class="verification-meta">${escapeHtml(item.email)} · Submitted ${dateFmt(item.created_at)}</div></div>${badge(statusLabel, status === 'approved' ? 'good' : status === 'rejected' || status === 'revoked' ? 'bad' : 'warn')}</div>
      <div class="verification-detail"><h3>Business authenticity evidence</h3>Business registration: ${escapeHtml(item.business_registration || 'Not supplied')}<br>Business phone: ${escapeHtml(item.business_phone || 'Not supplied')}<br>Operating / workshop address: ${escapeHtml(item.factory_address || 'Not supplied')}<br>Applicant relationship: ${escapeHtml(details.representativeName||'Not supplied')} · ${escapeHtml(details.representativeRole||'Role not supplied')}<br>Authority to represent: ${escapeHtml(details.authorityBasis||'Not supplied')}<br>Business model: ${escapeHtml(details.businessType||'Not supplied')}<br>Consistency statement: ${escapeHtml(details.evidenceConsistency||'Not supplied')}<br>Profile location: ${escapeHtml([item.manufacturer_city,item.manufacturer_country].filter(Boolean).join(', ')||'Not supplied')}<br>Profile: ${escapeHtml(item.manufacturer_description||'No profile description supplied.')}
      <h3>Manufacturing capability evidence</h3>Facility arrangement: ${escapeHtml(details.facilityArrangement||'Not supplied')}<br>Production handling: ${escapeHtml(details.productionHandling||'Not supplied')}${details.outsourcingDetails?`<br>Partner / outsourcing details: ${escapeHtml(details.outsourcingDetails)}`:''}<br>Workshop/factory address: ${escapeHtml(item.factory_address||'Not supplied')}<br>Capacity: ${escapeHtml(item.production_capacity||'Not supplied')} · Experience: ${escapeHtml(item.experience||'Not supplied')}<br>Machinery: ${escapeHtml(details.machinery||'Not supplied')}<br>Production processes: ${escapeHtml(details.productionProcesses||'Not supplied')}<br>Quality control: ${escapeHtml(details.qualityControl||'Not supplied')}<br>Additional applicant notes: ${escapeHtml(item.notes||'None supplied.')}${evidence.length?'<br>Legacy evidence: '+evidence.map(escapeHtml).join(' · '):''}<br>Payment: ${escapeHtml(item.payment_status||'legacy')} · Submitted ${dateFmt(item.created_at)}${item.admin_notes?'<br>Final decision note: '+escapeHtml(item.admin_notes):''}${docs.length?`<br>Documents: ${docs.map(doc=>`<a href="#" onclick="downloadVerificationDocument(${Number(doc.id)});return false">${escapeHtml(doc.name)} (${escapeHtml(doc.type)})</a>`).join(' · ')}`:''}${Array.isArray(item.review_history)&&item.review_history.length?`<br>Review history: ${item.review_history.map(record=>`${escapeHtml(record.status)} · ${dateFmt(record.at)}${record.notes?`: ${escapeHtml(record.notes)}`:""}`).join(' | ')}`:""}</div>${assessmentFields}${actions}</article>`;
  }).join('') : empty('No verification applications have been submitted.');
}

async function saveVerificationAssessment(id) {
  const assessments = {
    businessAuthenticityStatus: $(`#auth-assessment-${id}`).value,
    businessAuthenticityNotes: $(`#auth-notes-${id}`).value,
    manufacturingCapabilityStatus: $(`#capability-assessment-${id}`).value,
    manufacturingCapabilityNotes: $(`#capability-notes-${id}`).value
  };
  try {
    await api(`/platform/admin/verifications/${id}`, { method: 'PATCH', body: { assessments } });
    await loadDashboard();
  } catch (error) { showError(error.message); }
}

function renderPayments(rows) {
  $('#paymentsTable').innerHTML = rows.length ? rows.map((p) => `<tr><td><b>${escapeHtml(p.manufacturer_name)}</b><span class="subtext">${escapeHtml(p.email)}</span></td><td>${escapeHtml(p.plan_code)}</td><td>${money(Number(p.amount_kobo)/100)}</td><td>${escapeHtml(p.reference)}</td><td>${badge(p.status,p.status==='success'?'good':p.status==='failed'?'bad':'warn')}</td><td>${dateFmt(p.paid_at)}</td><td>${dateFmt(p.ends_at)}</td><td><button class="small-btn check-paystack-payment" type="button" data-payment-reference="${escapeHtml(p.reference)}">Check Paystack</button><span class="payment-check-result" aria-live="polite"></span></td></tr>`).join('') : `<tr><td colspan="8">${empty('No plan payments yet.')}</td></tr>`;
}

function renderRevenueDialog(revenue = {}, payments = []) {
  const periods = [
    ['week', 'Last 7 days'],
    ['month', 'Last 30 days'],
    ['sixMonths', 'Last 6 months'],
    ['year', 'Last year']
  ];
  $('#revenuePeriodGrid').innerHTML = periods.map(([key, label]) => `<div class="revenue-period-card"><span>${label}</span><strong>${money(Number(revenue[key] || 0) / 100)}</strong></div>`).join('');
  const recent = payments.slice(0, 8);
  $('#revenuePaymentList').innerHTML = recent.length ? recent.map(payment => `<div class="revenue-payment-row"><div><b>${escapeHtml(payment.manufacturer_name)} · ${escapeHtml(payment.plan_code)}</b><span>${money(Number(payment.amount_kobo)/100)} · ${escapeHtml(payment.status)} · ${dateFmt(payment.created_at)}</span></div><button class="small-btn check-paystack-payment" type="button" data-payment-reference="${escapeHtml(payment.reference)}">Check</button><span class="payment-check-result" aria-live="polite"></span></div>`).join('') : empty('No Paystack transactions have been recorded yet.');
}

async function downloadVerificationDocument(id) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/manufacturer-plans/documents/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${getAdminToken()}` } });
    if (response.status === 401) { adminLogout(); return; }
    if (!response.ok) throw new Error('Could not download this verification document.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `manufacturer-evidence-${id}`; anchor.click(); URL.revokeObjectURL(url);
  } catch (error) { showError(error.message); }
}

function renderProducts(rows) {
  $('#productsTable').innerHTML = rows.length ? rows.map((product) => `<tr><td><b>${escapeHtml(product.name)}</b><span class="subtext">#${product.id}</span></td><td>${escapeHtml(product.manufacturer_name)}<span class="subtext">${escapeHtml(product.email)}</span></td><td>${escapeHtml(product.category)}</td><td>${money(product.price)}</td><td>${formatCount(product.moq)}</td><td>${dateFmt(product.created_at)}</td><td><button class="small-btn danger" onclick="removeProduct(${product.id})">Remove</button></td></tr>`).join('') : `<tr><td colspan="7">${empty('No product listings yet.')}</td></tr>`;
}

function renderQuotes(rows) {
  $('#quotesTable').innerHTML = rows.length ? rows.map((quote) => `<tr><td><b>${escapeHtml(quote.product_type)}</b><span class="subtext">Quote #${quote.id}</span></td><td>${escapeHtml(quote.brand_name)}</td><td>${escapeHtml(quote.manufacturer_name)}</td><td>${formatCount(quote.quantity)}</td><td>${badge(quote.status, quote.status === 'quoted' || quote.status === 'accepted' ? 'good' : quote.status === 'declined' ? 'bad' : 'warn')}</td><td>${dateFmt(quote.created_at)}</td></tr>`).join('') : `<tr><td colspan="6">${empty('No quote requests yet.')}</td></tr>`;
}

function setAdminIdentity(user) {
  const name = user && (user.name || user.username) || 'Admin';
  const initial = name.trim().charAt(0).toUpperCase() || 'A';
  $('#adminName').textContent = name;
  $('#topAdminName').textContent = name;
  $('#adminAvatar').textContent = initial;
  $('#topAdminAvatar').textContent = initial;
}

async function loadDashboard() {
  if (!getAdminToken()) {
    window.location.replace('admin-login.html');
    return;
  }
  hideError();
  $('#refreshBtn').setAttribute('aria-busy', 'true');
  try {
    const session = await api('/auth/me');
    setAdminIdentity(session.user);
    dashboardData = await api('/platform/admin/overview');
    const data = dashboardData;
    renderStats(data.stats);
    renderChart(data.registrations || [], Number($('#chartRangeSelect').value) || 30);
    renderRevenueDialog(data.revenue || {}, data.payments || []);
    renderActivity(data.activity || [], '#recentActivity');
    renderActivity(data.activity || [], '#activityFeed');
    renderModerationQueue(data.verifications || []);
    renderUsers(data.users || []);
    renderVerifications(data.verifications || []);
    renderPayments(data.payments || []);
    renderProducts(data.products || []);
    renderQuotes(data.quotes || []);
    $('#todayLabel').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch (error) {
    if (/administrator access required/i.test(error.message)) {
      clearAdminSession();
      window.location.replace('admin-login.html?reason=unauthorized');
      return;
    }
    showError(error.message);
  } finally {
    $('#refreshBtn').removeAttribute('aria-busy');
  }
}

async function searchUsers() {
  try {
    const query = encodeURIComponent($('#userSearch').value.trim());
    const type = encodeURIComponent($('#userType').value);
    const data = await api(`/platform/admin/users?q=${query}&type=${type}`);
    renderUsers(data.users);
  } catch (error) { showError(error.message); }
}

async function reviewVerification(id, status) {
  const adminNotes = $(`#admin-note-${id}`)?.value || '';
  if (status === 'revoked' && !adminNotes.trim()) { showError('Enter a reason before revoking verification.'); return; }
  try {
    if (['revoked','rejected','additional_info_required'].includes(status) && !adminNotes.trim()) { showError('Add a reason or feedback for this decision.'); return; }
    await api(`/platform/admin/verifications/${id}`, { method: 'PATCH', body: { status, adminNotes } });
    await loadDashboard();
  } catch (error) { showError(error.message); }
}

async function checkVerificationPayment(id, button) {
  const resultElement=button.parentElement.querySelector('.payment-check-result');
  button.disabled = true;
  button.textContent = 'Checking…';
  if(resultElement) resultElement.textContent='';
  try {
    const result = await api(`/manufacturer-plans/admin/verifications/${id}/check-payment`, { method: 'POST', body: {} });
    if(resultElement) resultElement.textContent=paymentDiagnosticText(result);
    button.textContent='Run again';
  } catch (error) {
    showError(error.message || 'Could not confirm this payment with Paystack.');
    button.textContent = 'Retry diagnostic';
  } finally {
    button.disabled = false;
  }
}

function paymentDiagnosticText(result) {
  const yesNo=value=>value===true?'PASS':value===false?'FAIL':'not checked';
  const parts=[`Database connection: ${yesNo(result.databaseConnectionSucceeded)}`,`Database target: ${result.environment||'unknown'}${result.databaseFingerprint?` · ${result.databaseFingerprint}`:''}`,`Payment record found: ${yesNo(result.paymentRecordFound)}`];
  if(result.paystackApiRequestSucceeded) {
    parts.push(`Paystack API: PASS · transaction ${result.paystack?.status||'unknown'}`);
    parts.push(`Amount: ${result.paystack?.amountKobo??'—'} kobo · expected ${result.expectedAmountKobo??'—'} · ${yesNo(result.checks?.amountMatch)}`);
    parts.push(`Currency: ${result.paystack?.currency||'—'} · ${yesNo(result.checks?.currencyMatch)}`);
    parts.push(`Customer email match: ${yesNo(result.checks?.customerEmailMatch)}`);
    parts.push(`Manufacturer association: ${yesNo(result.checks?.manufacturerAssociationMatch)}`);
    parts.push(`Plan match: ${yesNo(result.checks?.planMatch)}`);
    parts.push(`Reference match: ${yesNo(result.checks?.referenceMatch)}`);
    parts.push(`Verification link: ${yesNo(result.checks?.verificationPaymentAssociationMatch)}`);
    if(result.paystack?.requestedAmountKobo!=null) parts.push(`Requested amount: ${result.paystack.requestedAmountKobo} kobo`);
    if(result.paystack?.feesKobo!=null) parts.push(`Paystack fees: ${result.paystack.feesKobo} kobo`);
  } else {
    parts.push(`Paystack API request: FAIL${result.paystackApiError?` · ${result.paystackApiError}`:''}`);
  }
  return parts.join(' | ');
}

async function checkAdminPayment(button) {
  const reference=button.dataset.paymentReference;
  const resultElement=button.parentElement.querySelector('.payment-check-result');
  button.disabled=true;
  button.textContent='Checking…';
  if(resultElement) resultElement.textContent='';
  try {
    const result=await api(`/manufacturer-plans/admin/payments/${encodeURIComponent(reference)}/check`,{method:'POST',body:{}});
    if(resultElement) resultElement.textContent=paymentDiagnosticText(result);
    button.textContent='Run again';
  } catch(error) {
    if(resultElement) resultElement.textContent=error.message||'Could not check Paystack.';
    button.textContent='Retry check';
  } finally {
    button.disabled=false;
  }
}

async function toggleSuspension(id, suspended) {
  const action = suspended ? 'suspend' : 'restore';
  if (!confirm(`Are you sure you want to ${action} this account?`)) return;
  try {
    await api(`/platform/admin/users/${id}/suspension`, { method: 'PATCH', body: { suspended } });
    await loadDashboard();
    if ($('#view-users').classList.contains('active')) await searchUsers();
  } catch (error) { showError(error.message); }
}

async function deleteUserAccount(id, name, email, accountType) {
  const confirmation = `PERMANENT ACCOUNT DEACTIVATION\n\nName: ${name}\nEmail: ${email}\nAccount type: ${accountType}\n\nThis immediately blocks login and revokes active JWT sessions. The account row is anonymized, while related marketplace records are retained. This action cannot be undone from the Admin Center.\n\nContinue?`;
  if (!confirm(confirmation)) return;
  const typed = prompt(`To confirm, type the account email exactly:\n${email}`);
  if (typed !== email) { if (typed !== null) showError('Email confirmation did not match. No changes were made.'); return; }
  try {
    await api(`/platform/admin/users/${id}`, { method: 'DELETE' });
    await loadDashboard();
    if ($('#view-users').classList.contains('active')) await searchUsers();
  } catch (error) { showError(error.message); }
}

async function removeProduct(id) {
  if (!confirm('Remove this product listing from MANUFA?')) return;
  try { await api(`/platform/admin/products/${id}`, { method: 'PATCH', body: {} }); await loadDashboard(); }
  catch (error) { showError(error.message); }
}

const viewTitles = { overview: 'Dashboard', users: 'User Management', manufacturers: 'Verification Queue', payments: 'Plans & Payments', listings: 'Product Management', quotes: 'Quote Requests', activity: 'Activity Log' };
function openView(name, trigger = null) {
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${name}`));
  document.querySelectorAll('.nav-item').forEach((item) => {
    const active = item === trigger || (!trigger && item.dataset.view === name && !item.hasAttribute('data-user-type'));
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
  });
  const selected = trigger || document.querySelector(`.nav-item[data-view="${name}"]`);
  const userType = selected && selected.hasAttribute('data-user-type') ? selected.dataset.userType : '';
  if (name === 'users') $('#userType').value = userType;
  $('#pageTitle').textContent = selected?.dataset.pageTitle || viewTitles[name] || 'Dashboard';
  $('#sidebar').classList.remove('open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
  if (name === 'users') searchUsers();
}

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => openView(button.dataset.view, button)));
document.querySelectorAll('[data-jump]').forEach((button) => button.addEventListener('click', () => openView(button.dataset.jump)));
$('#refreshBtn').addEventListener('click', loadDashboard);
$('#chartRangeSelect').addEventListener('change', (event) => {
  const days = Number(event.target.value) || 30;
  const rangeLabel = days === 7 ? '7 days' : days === 30 ? '30 days' : days === 182 ? '6 months' : '1 year';
  $('#growthChartCaption').textContent = `New user registrations, daily · Last ${rangeLabel}`;
  if (dashboardData) renderChart(dashboardData.registrations || [], days);
});
$('#statsGrid').addEventListener('click', (event) => {
  if (!event.target.closest('#revenueStat')) return;
  const dialog = $('#revenueDialog');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
});
['#paymentsTable', '#revenuePaymentList'].forEach(selector => $(selector).addEventListener('click', event => {
  const button=event.target.closest('.check-paystack-payment');
  if(button && !button.disabled) checkAdminPayment(button);
}));
$('#closeRevenueDialog').addEventListener('click', () => $('#revenueDialog').close());
$('#revenueDialog').addEventListener('click', (event) => {
  if (event.target === $('#revenueDialog')) $('#revenueDialog').close();
});
$('#userSearchBtn').addEventListener('click', searchUsers);
$('#userSearch').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); searchUsers(); } });
$('#userType').addEventListener('change', searchUsers);
$('#globalSearchForm').addEventListener('submit', (event) => {
  event.preventDefault();
  $('#userSearch').value = $('#globalSearch').value.trim();
  openView('users', document.querySelector('.nav-item[data-view="users"][data-page-title="User Management"]'));
  $('#userSearch').focus();
});
$('#menuBtn').addEventListener('click', () => {
  const open = $('#sidebar').classList.toggle('open');
  $('#menuBtn').setAttribute('aria-expanded', String(open));
});
$('#drawerClose').addEventListener('click', () => {
  $('#sidebar').classList.remove('open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
});
document.addEventListener('click', (event) => {
  if (window.innerWidth <= 760 && $('#sidebar').classList.contains('open') && !$('#sidebar').contains(event.target) && !$('#menuBtn').contains(event.target)) {
    $('#sidebar').classList.remove('open');
    $('#menuBtn').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    $('#sidebar').classList.remove('open');
    $('#menuBtn').setAttribute('aria-expanded', 'false');
  }
});

loadDashboard();
