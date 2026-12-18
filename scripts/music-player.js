/* One shared shark DJ. Accessible, click-to-play, and position-aware.
   Navigation is enhanced separately by seamless-navigation.js; every page also
   works as a normal standalone HTML document without the router. */
(() => {
  'use strict';
  if (window.__sharkMusic) {
    window.__sharkMusic.place();
    return;
  }
  const player = document.querySelector('.shark-player');
  const audio = document.querySelector('#shark-site-audio');
  if (!player || !audio) return;
  const TARGET_VOLUME = 0.23;
  const FADE_IN_MS = 2000;
  let fadeFrame = 0;
  let inFlight = false;

  // Freeze relative paths so they remain valid while the URL changes during
  // enhanced navigation. The same audio node survives every soft navigation.
  audio.src = audio.src;
  player.querySelectorAll('img[src]').forEach(img => { img.src = img.src; });
  const root = document.createElement('div');
  root.id = 'music-persistent-root';
  document.body.append(root);
  root.append(audio);
  root.append(player);
  const dock = document.createElement('div');
  dock.className = 'shark-project-dock';
  dock.setAttribute('aria-label','Shark music player');
  root.append(dock);

  const button = player.querySelector('.shark-music-button');
  const label = player.querySelector('.shark-music-label');
  const status = player.querySelector('.shark-music-status');

  function cancelFade() { if (fadeFrame) {cancelAnimationFrame(fadeFrame);fadeFrame=0;} }
  function fadeIn(){
    cancelFade();audio.volume=0;
    const start=performance.now();
    function tick(now){
      if (audio.paused){fadeFrame=0;return;}
      const p=Math.min(1,(now-start)/FADE_IN_MS);
      audio.volume=TARGET_VOLUME*(p*p*(3-2*p));
      if(p<1)fadeFrame=requestAnimationFrame(tick);
      else {audio.volume=TARGET_VOLUME;fadeFrame=0;}
    }
    fadeFrame=requestAnimationFrame(tick);
  }
  function render(){
    const playing=!audio.paused;
    player.classList.toggle('is-playing',playing);
    button?.setAttribute('aria-pressed',String(playing));
    button?.setAttribute('aria-label',playing?'Pause background music':'Play background music');
    if(label)label.textContent=playing?'Pause the music':'Play some music';
    if(status)status.textContent=playing?'Now playing · Elevator jazz ♪':'Click the shark to listen';
    document.querySelectorAll('[data-shark-quick]').forEach(el=>{
      el.setAttribute('aria-pressed',String(playing));
      el.setAttribute('aria-label',playing?'Pause background music':'Play background music');
      el.innerHTML=`<span aria-hidden="true">${playing?'❚❚':'♫'}</span> ${playing?'Pause music':'Play music'}`;
      el.classList.toggle('is-playing',playing);
    });
  }
  async function toggle(){
    if(inFlight)return;
    if(!audio.paused){audio.pause();return;}
    inFlight=true;
    audio.volume=0;
    try{await audio.play();}
    catch(error){cancelFade();render();if(status)status.textContent='Tap to play music';}
    finally{inFlight=false;}
  }
  if(button)button.addEventListener('click',toggle);
  document.addEventListener('click',event=>{
    const quick=event.target.closest('[data-shark-quick]');
    if(quick){event.preventDefault();toggle();}
  });
  audio.addEventListener('play',()=>{fadeIn();render();});
  audio.addEventListener('pause',()=>{cancelFade();render();});
  audio.addEventListener('ended',()=>{cancelFade();render();});
  audio.addEventListener('error',()=>{cancelFade();render();if(status)status.textContent='Music file unavailable';});
  // Rare fallback: a mounted Spline viewer requires a full document navigation.
  // Save position so a subsequent page can offer/resume the opted-in music.
  const KEY='portfolio-shark-music-v1';
  let pageLeaving=false;
  const store=()=>{
    try {
      if(!audio.paused) sessionStorage.setItem(KEY,JSON.stringify({time:audio.currentTime,playing:true}));
      else sessionStorage.removeItem(KEY);
    }catch{}
  };
  window.addEventListener('pagehide',()=>{pageLeaving=true;store();cancelFade();});
  audio.addEventListener('pause',()=>{if(!pageLeaving)try{sessionStorage.removeItem(KEY);}catch{}});
  try {
    const saved=JSON.parse(sessionStorage.getItem(KEY)||'null');
    sessionStorage.removeItem(KEY);
    if(saved?.playing){
      const restore=()=>{if(Number.isFinite(saved.time))audio.currentTime=Math.max(0,saved.time);};
      if(audio.readyState>=1)restore(); else audio.addEventListener('loadedmetadata',restore,{once:true});
      audio.play().catch(()=>{
        render();
        if(status)status.textContent='Tap the shark to resume your music';
      });
    }
  }catch{}

  function ensureQuick(parent, position){
    if(!parent)return;
    let control=parent.querySelector('[data-shark-quick]');
    if(!control){
      control=document.createElement('button');
      control.type='button';
      control.className='shark-music-quick';
      control.dataset.sharkQuick='';
      if(position==='menu')parent.append(control);
      else parent.prepend(control);
    }
  }
  function place(){
    // Remove copies from newly fetched pages, leaving the one real control.
    document.querySelectorAll('.shark-player').forEach(node=>{if(node!==player)node.remove();});
    document.querySelectorAll('audio#shark-site-audio').forEach(node=>{if(node!==audio)node.remove();});
    const sidebar=document.querySelector('.sidebar');
    const footer=document.querySelector('.footer .shark-music-mobile-slot') || document.querySelector('.project-music-zone');
    const desktopSlot=document.querySelector('.shark-music-desktop-slot');
    const mobile=window.matchMedia('(max-width: 850px)').matches;
    if(sidebar){
      // In the slide-out mobile menu, put a quick pause control before the PDF link.
      const nav=sidebar.querySelector('.main-nav');
      ensureQuick(nav,'menu');
    } else {
      // Project pages have a header, not a navigation drawer.
      ensureQuick(document.querySelector('.project-top-links') || document.querySelector('.project-topbar'),'header');
    }
    const destination=mobile ? (footer||dock) : (desktopSlot||dock);
    if(player.parentNode!==destination)destination.append(player);
    root.classList.toggle('has-project-dock',!mobile&&!desktopSlot);
    render();
  }
  const media=window.matchMedia('(max-width: 850px)');
  media.addEventListener?.('change',place);
  window.__sharkMusic={place,toggle,audio,root,player};
  place();
})();