/* Simple, dependency-free mobile navigation and active section tracking. */
(()=>{
  const body=document.body;
  const trigger=document.querySelector('.mobile-menu-button');
  const sidebar=document.querySelector('.sidebar');
  const backdrop=document.querySelector('.mobile-backdrop');
  if(!trigger||!sidebar||!backdrop)return;
  const iconOpen='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const iconClose='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  const closeMenu=()=>{body.classList.remove('nav-open');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','Open navigation');trigger.innerHTML=iconOpen+'<span>Menu</span>';backdrop.hidden=true;};
  const openMenu=()=>{body.classList.add('nav-open');trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-label','Close navigation');trigger.innerHTML=iconClose+'<span>Close</span>';backdrop.hidden=false;sidebar.querySelector('.nav-link')?.focus();};
  trigger.addEventListener('click',()=>body.classList.contains('nav-open')?closeMenu():openMenu());
  backdrop.addEventListener('click',closeMenu);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&body.classList.contains('nav-open')){closeMenu();trigger.focus();}});
  sidebar.querySelectorAll('.nav-link').forEach(a=>a.addEventListener('click',closeMenu));
  window.addEventListener('resize',()=>{if(innerWidth>850&&body.classList.contains('nav-open'))closeMenu();});
  // Section links only exist on the homepage; project detail pages have a simple return link.
  const links=[...document.querySelectorAll('.nav-link[data-nav]')];
  const sections=links.map(a=>document.getElementById(a.dataset.nav)).filter(Boolean);
  if('IntersectionObserver'in window&&sections.length){
    const watcher=new IntersectionObserver(entries=>{
      const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio);
      if(!visible.length)return;
      const id=visible[0].target.id;
      links.forEach(a=>a.classList.toggle('is-active',a.dataset.nav===id));
    },{rootMargin:'-12% 0px -55% 0px',threshold:[0,.1,.4]});
    sections.forEach(s=>watcher.observe(s));
  }
})();
