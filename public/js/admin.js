let dashboardData=null;
const $=s=>document.querySelector(s);
const money=n=>'₦'+Number(n||0).toLocaleString('en-NG');
const dateFmt=v=>v?new Date(String(v).replace(' ','T')+'Z').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'—';
const timeFmt=v=>v?new Date(String(v).replace(' ','T')+'Z').toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'Never';
function showError(message){$('#errorBox').textContent=message;$('#errorBox').classList.remove('hidden')}
function hideError(){$('#errorBox').classList.add('hidden')}
function empty(msg){return `<div class="empty-state">${escapeHtml(msg)}</div>`}
function badge(text,kind=''){return `<span class="badge ${kind}">${escapeHtml(text)}</span>`}
function statCard(label,value,foot,icon){return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${Number(value||0).toLocaleString()}</div><div class="stat-foot">${foot}</div></article>`}
function renderStats(s){$('#statsGrid').innerHTML=[
statCard('Total users',s.users,'All registered accounts','♙'),statCard('Brand accounts',s.brands,'Clothing brands','◈'),statCard('Manufacturers',s.manufacturers,'Production partners','◇'),statCard('Active users',s.activeUsers,'Signed in within 30 days','●'),statCard('Product listings',s.products,'Published products','▦'),statCard('New today',s.signupsToday,'Registrations today','＋'),statCard('New this week',s.signupsWeek,'Registrations in 7 days','↗'),statCard('New this month',s.signupsMonth,'Registrations in 30 days','▤'),statCard('Quote requests',s.quotes,'Brand sourcing activity','⇄'),statCard('Pending reviews',s.pendingVerifications,'Verification applications','!')].join('');
$('#pendingBadge').style.display=s.pendingVerifications?'block':'none';$('#attention').innerHTML=`<div class="attention-row"><span>Manufacturer verifications awaiting review</span><strong>${s.pendingVerifications}</strong></div><div class="attention-row"><span>New registrations today</span><strong>${s.signupsToday}</strong></div><div class="attention-row"><span>Quote requests received</span><strong>${s.quotes}</strong></div><div class="attention-row"><span>Products currently listed</span><strong>${s.products}</strong></div>`;
const total=Math.max(1,s.users);$('#accountMix').innerHTML=`<div class="mix-row"><div class="mix-label"><span>Brands</span><b>${s.brands} · ${Math.round(s.brands/total*100)}%</b></div><div class="mix-track"><div class="mix-fill" style="width:${s.brands/total*100}%"></div></div></div><div class="mix-row"><div class="mix-label"><span>Manufacturers</span><b>${s.manufacturers} · ${Math.round(s.manufacturers/total*100)}%</b></div><div class="mix-track"><div class="mix-fill alt" style="width:${s.manufacturers/total*100}%"></div></div></div>`}
function renderChart(rows){const days=[];const map=new Map(rows.map(x=>[x.day,Number(x.total)]));for(let i=29;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=d.toISOString().slice(0,10);days.push({day:key,total:map.get(key)||0})}const max=Math.max(1,...days.map(x=>x.total));$('#growthChart').innerHTML=days.map((x,i)=>`<div class="bar-col" title="${x.day}: ${x.total} registrations"><div class="bar" style="height:${Math.max(2,x.total/max*100)}%"></div>${i%5===0||i===29?`<small>${new Date(x.day+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short'})}</small>`:''}</div>`).join('')}
function renderActivity(rows,target){$(target).innerHTML=rows.length?rows.map(x=>`<div class="activity-row"><span class="activity-dot"></span><div class="activity-copy"><b>${escapeHtml(x.title||x.type)}</b><small>${escapeHtml(x.detail||'')} · ${escapeHtml(x.type||'event')}</small></div><span class="activity-time">${timeFmt(x.at)}</span></div>`).join(''):empty('No platform activity yet.')}
function renderUsers(rows){$('#usersTable').innerHTML=rows.length?rows.map(u=>`<tr><td><b>${escapeHtml(u.name)}</b><span class="subtext">${escapeHtml(u.email)}</span></td><td>${badge(u.account_type)}</td><td>${u.email_verified?badge('Verified','good'):badge('Unverified','warn')}</td><td>${timeFmt(u.last_login_at)}</td><td>${u.is_suspended?badge('Suspended','bad'):badge('Active','good')}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="small-btn ${u.is_suspended?'':'danger'}" onclick="toggleSuspension(${u.id},${!u.is_suspended})">${u.is_suspended?'Restore':'Suspend'}</button><button class="small-btn danger" onclick="deleteUserAccount(${u.id},'${escapeHtml(u.name).replace(/'/g, '&#39;')}','${escapeHtml(u.email).replace(/'/g, '&#39;')}','${u.account_type}')">Delete account</button></div></td></tr>`).join(''):`<tr><td colspan="6">${empty('No matching accounts found.')}</td></tr>`}
function renderVerifications(rows){
  $('#verificationCount').textContent=`${rows.length} SUBMISSIONS`;

  $('#verificationList').innerHTML=rows.length?rows.map(v=>{
    let evidence=[];
    try{evidence=JSON.parse(v.evidence||'[]')}catch{}

    const actions = v.status==='pending'
      ? `<div class="verification-actions">
          <input id="admin-note-${v.id}" placeholder="Optional note to manufacturer">
          <button class="primary-btn" onclick="reviewVerification(${v.id},'approved')">Approve</button>
          <button class="small-btn danger" onclick="reviewVerification(${v.id},'rejected')">Reject</button>
        </div>`
      : v.status==='approved'
        ? `<div class="verification-actions">
            <input id="admin-note-${v.id}" placeholder="Reason for revocation">
            <button class="small-btn danger" onclick="reviewVerification(${v.id},'revoked')">Revoke verification</button>
          </div>`
        : '';

    return `<article class="verification-card">
      <div class="verification-top">
        <div>
          <b>${escapeHtml(v.manufacturer_name)}</b>
          <div class="verification-meta">${escapeHtml(v.email)} · Submitted ${dateFmt(v.created_at)}</div>
        </div>
        ${badge(v.status,v.status==='approved'?'good':v.status==='rejected'||v.status==='revoked'?'bad':'warn')}
      </div>
      <div class="verification-detail">
        Business registration: ${escapeHtml(v.business_registration||'Not supplied')}<br>
        ${escapeHtml(v.notes||'No additional notes.')}
        <br>Business: ${escapeHtml([v.manufacturer_city,v.manufacturer_country].filter(Boolean).join(', ')||'Location not supplied')} · ${Number(v.manufacturer_years||0)} years · MOQ ${Number(v.manufacturer_moq||0)}
        <br>Profile: ${escapeHtml(v.manufacturer_description||'No profile description supplied.')}
        ${evidence.length?'<br>Evidence: '+evidence.map(escapeHtml).join(' · '):''}
        ${v.admin_notes?'<br>Admin note: '+escapeHtml(v.admin_notes):''}
      </div>
      ${actions}
    </article>`;
  }).join(''):empty('No verification applications have been submitted.');
}
function renderProducts(rows){$('#productsTable').innerHTML=rows.length?rows.map(p=>`<tr><td><b>${escapeHtml(p.name)}</b><span class="subtext">#${p.id}</span></td><td>${escapeHtml(p.manufacturer_name)}<span class="subtext">${escapeHtml(p.email)}</span></td><td>${escapeHtml(p.category)}</td><td>${money(p.price)}</td><td>${Number(p.moq).toLocaleString()}</td><td>${dateFmt(p.created_at)}</td><td><button class="small-btn danger" onclick="removeProduct(${p.id})">Remove</button></td></tr>`).join(''):`<tr><td colspan="7">${empty('No product listings yet.')}</td></tr>`}
function renderQuotes(rows){$('#quotesTable').innerHTML=rows.length?rows.map(q=>`<tr><td><b>${escapeHtml(q.product_type)}</b><span class="subtext">Quote #${q.id}</span></td><td>${escapeHtml(q.brand_name)}</td><td>${escapeHtml(q.manufacturer_name)}</td><td>${Number(q.quantity).toLocaleString()}</td><td>${badge(q.status,q.status==='quoted'||q.status==='accepted'?'good':q.status==='declined'?'bad':'warn')}</td><td>${dateFmt(q.created_at)}</td></tr>`).join(''):`<tr><td colspan="6">${empty('No quote requests yet.')}</td></tr>`}
async function loadDashboard(){hideError();$('#refreshBtn').textContent='…';try{await api('/auth/me');dashboardData=await api('/platform/admin/overview');const d=dashboardData;renderStats(d.stats);renderChart(d.registrations||[]);renderActivity(d.activity||[],'#recentActivity');renderActivity(d.activity||[],'#activityFeed');renderUsers(d.users||[]);renderVerifications(d.verifications||[]);renderProducts(d.products||[]);renderQuotes(d.quotes||[]);$('#todayLabel').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});}catch(e){showError(e.message);if(/administrator|admin access/i.test(e.message))setTimeout(()=>{document.querySelector('.content').innerHTML=`<div class="panel"><h2>Administrator access required</h2><p class="empty-state">Sign in with the account configured in MANUFA_ADMIN_EMAILS, then reopen this page.</p><a class="primary-btn" href="login.html">Go to login</a></div>`},300)}finally{$('#refreshBtn').textContent='↻'}}
async function searchUsers(){try{const q=encodeURIComponent($('#userSearch').value.trim()),type=encodeURIComponent($('#userType').value);const d=await api(`/platform/admin/users?q=${q}&type=${type}`);renderUsers(d.users)}catch(e){showError(e.message)}}
async function reviewVerification(id,status){const adminNotes=$(`#admin-note-${id}`)?.value||'';if(status==='revoked'&&!adminNotes.trim()){showError('Enter a reason before revoking verification.');return;}try{await api(`/platform/admin/verifications/${id}`,{method:'PATCH',body:{status,adminNotes}});await loadDashboard()}catch(e){showError(e.message)}}
async function toggleSuspension(id,suspended){const action=suspended?'suspend':'restore';if(!confirm(`Are you sure you want to ${action} this account?`))return;try{await api(`/platform/admin/users/${id}/suspension`,{method:'PATCH',body:{suspended}});await loadDashboard();if($('#view-users').classList.contains('active'))await searchUsers()}catch(e){showError(e.message)}}
async function deleteUserAccount(id,name,email,accountType){
  const confirmation = `PERMANENT ACCOUNT DEACTIVATION\n\nName: ${name}\nEmail: ${email}\nAccount type: ${accountType}\n\nThis immediately blocks login and revokes active JWT sessions. The account row is anonymized, while related marketplace records are retained. This action cannot be undone from the Admin Center.\n\nContinue?`;
  if(!confirm(confirmation)) return;
  const typed = prompt(`To confirm, type the account email exactly:\n${email}`);
  if(typed !== email) { if(typed !== null) showError('Email confirmation did not match. No changes were made.'); return; }
  try{await api(`/platform/admin/users/${id}`,{method:'DELETE'});await loadDashboard();if($('#view-users').classList.contains('active'))await searchUsers();}catch(e){showError(e.message)}
}
async function removeProduct(id){if(!confirm('Remove this product listing from MANUFA?'))return;try{await api(`/platform/admin/products/${id}`,{method:'PATCH',body:{}});await loadDashboard()}catch(e){showError(e.message)}}
function openView(name){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===name));const labels={overview:'Overview',users:'User management',manufacturers:'Manufacturers',listings:'Product listings',quotes:'Quote requests',activity:'Platform activity'};$('#pageTitle').textContent=labels[name]||'Overview';$('#sidebar').classList.remove('open');if(name==='users')searchUsers()}
document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>openView(b.dataset.view)));document.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',()=>openView(b.dataset.jump)));$('#refreshBtn').addEventListener('click',loadDashboard);$('#userSearchBtn').addEventListener('click',searchUsers);$('#userSearch').addEventListener('keydown',e=>{if(e.key==='Enter')searchUsers()});$('#userType').addEventListener('change',searchUsers);$('#menuBtn').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));document.addEventListener('click',e=>{if(window.innerWidth<=760&&!$('#sidebar').contains(e.target)&&!$('#menuBtn').contains(e.target))$('#sidebar').classList.remove('open')});
loadDashboard();
