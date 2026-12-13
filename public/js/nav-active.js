(function(){
  const current=(location.pathname.split('/').pop()||'index.html').toLowerCase();
  const aliases={'manufacturer-messages.html':'messages.html','requests.html':'messages.html','request-details.html':'messages.html'};
  const active=aliases[current]||current;
  document.querySelectorAll('nav a[href], .sidebar a[href], .side-nav a[href], .sidebar .nav-item[href]').forEach(a=>{
    let target=(a.getAttribute('href')||'').split('?')[0].split('#')[0].toLowerCase();
    if(!target||target==='#'||target.startsWith('http'))return;
    if((aliases[target]||target)===active || (active==='manufacturer-dashboard.html' && target==='index.html')){a.classList.add('active','is-active');a.setAttribute('aria-current','page');}
    else {a.classList.remove('active','is-active');a.removeAttribute('aria-current');}
  });
})();
