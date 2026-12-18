/* Progressive enhancement: keep the shark audio element playing during
   ordinary same-origin page transitions. Normal links remain valid without JS.
   Never soft-navigate away from a mounted WebGPU Spline viewer: destroying its
   live canvas caused a zero-sized swapchain error in some browsers. */
(() => {
  'use strict';
  if(window.__sharkRouterStarted)return;
  window.__sharkRouterStarted=true;

  const appScripts = new Set(['main.js','resume.js','timeline.js','spline-scenes.js']);
  let moving=false;
  function canEnhance(url){
    if(url.origin!==location.origin)return false;
    if(url.protocol!=='http:'&&url.protocol!=='https:')return false;
    if(!/\/(?:index\.html)?$/.test(url.pathname))return false;
    // A live Spline component must not be detached mid-frame.
    if(document.querySelector('spline-viewer'))return false;
    return true;
  }
  const abs=(value,base)=>new URL(value,base).href;
  function makeAbsolute(doc,base){
    // The parser document has no navigation URL. Resolve its own resources
    // before it is inserted into the current document.
    doc.body.querySelectorAll('[src],[href],[poster],[srcset]').forEach(el=>{
      for(const a of ['src','href','poster']){
        if(!el.hasAttribute(a))continue;
        const v=el.getAttribute(a);
        if(!v||v.startsWith('#')||/^(?:data:|blob:|javascript:|mailto:|tel:)/i.test(v))continue;
        el.setAttribute(a,abs(v,base));
      }
      if(el.hasAttribute('srcset')){
        const s=el.getAttribute('srcset');
        el.setAttribute('srcset',s.split(',').map(entry=>{
          const parts=entry.trim().split(/\s+/);
          return [abs(parts[0],base),...parts.slice(1)].join(' ');
        }).join(', '));
      }
    });
  }
  async function styleFor(next,base){
    const requested=[...next.querySelectorAll('head link[rel="stylesheet"]')]
      .map(el=>abs(el.getAttribute('href'),base));
    const current=[...document.querySelectorAll('head link[rel="stylesheet"]')];
    const old=new Set(current.map(el=>el.href));
    await Promise.all(requested.filter(url=>!old.has(url)).map(url=>new Promise(resolve=>{
      const link=document.createElement('link');link.rel='stylesheet';link.href=url;
      link.onload=resolve;link.onerror=resolve;document.head.append(link);
    })));
    current.forEach(link=>{if(!requested.includes(link.href))link.remove();});
  }
  async function navigate(href,mode='push'){
    if(moving)return;
    const target=new URL(href,location.href);
    if(!canEnhance(target)){
      // Full navigations still function when Spline is active. Audio may
      // require another click because browsers block autoplay on new pages.
      (mode === 'pop' ? location.replace : location.assign).call(location, target.href);return;
    }
    moving=true;
    try{
      const response=await fetch(target.href,{credentials:'same-origin'});
      if(!response.ok||!/text\/html/i.test(response.headers.get('content-type')||''))throw new Error('Not an HTML page');
      const html=await response.text();
      const next=new DOMParser().parseFromString(html,'text/html');
      if(!next.body||!next.querySelector('main'))throw new Error('Page does not match portfolio structure');
      makeAbsolute(next,target.href);
      // The scene may have mounted while the next page was being fetched.
      // Never detach a live WebGPU viewer mid-frame.
      if (document.querySelector('spline-viewer')) { (mode === 'pop' ? location.replace : location.assign).call(location, target.href); return; }
      await styleFor(next,target.href);
      const music=window.__sharkMusic;
      if(music){music.root.append(music.player);}
      const persistent=music?.root;
      for(const child of [...document.body.children]){
        if(child===persistent)continue;
        child.remove();
      }
      const fragment=document.createDocumentFragment();
      for(const child of [...next.body.children]){
        if(child.tagName==='AUDIO'&&child.id==='shark-site-audio')continue;
        fragment.append(child);
      }
      document.body.insertBefore(fragment,persistent||null);
      document.body.className=next.body.className;
      if(mode==='push')history.pushState({sharkSoftPage:true},'',target.href);
      document.title=next.title||document.title;
      const meta=document.querySelector('meta[name="description"]');
      const newDesc=next.querySelector('meta[name="description"]');
      if(meta&&newDesc)meta.content=newDesc.content;
      music?.place();
      // Page-scoped scripts are reinitialized against the new DOM. Music and
      // this router remain alive without needing duplicate event listeners.
      const files=[...next.querySelectorAll('script[src]')]
        .map(s=>abs(s.getAttribute('src'),target.href))
        .filter(s=>appScripts.has(new URL(s).pathname.split('/').at(-1)));
      for(const file of files){
        await new Promise(resolve=>{
          const script=document.createElement('script');script.src=file;
          script.onload=()=>{script.remove();resolve();};
          script.onerror=()=>{script.remove();resolve();};
          document.body.append(script);
        });
      }
      if(target.hash){
        const id=decodeURIComponent(target.hash.slice(1));
        document.getElementById(id)?.scrollIntoView({behavior:'instant'});
      }else window.scrollTo({top:0,behavior:'instant'});
      document.querySelector('h1')?.setAttribute('tabindex','-1');
      document.querySelector('h1')?.focus({preventScroll:true});
      window.dispatchEvent(new Event('shark:navigated'));
    }catch(error){
      console.warn('Returning to standard navigation:',error);
      (mode === 'pop' ? location.replace : location.assign).call(location, target.href);
    }finally{moving=false;}
  }
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    const a=event.target.closest('a[href]');
    if(!a||a.hasAttribute('download')||a.target&&a.target!=='_self'||a.getAttribute('rel')?.includes('external'))return;
    const url=new URL(a.href,location.href);
    if(!canEnhance(url) || !window.__sharkMusic || window.__sharkMusic.audio.paused)return;
    if(url.pathname===location.pathname&&url.search===location.search){
      // Native same-page hashes do not unload the player.
      return;
    }
    event.preventDefault();navigate(url.href);
  });
  let shownPath = location.pathname + location.search;
  window.addEventListener('shark:navigated',()=>{shownPath=location.pathname+location.search;});
  window.addEventListener('popstate',()=>{
    if(shownPath===location.pathname+location.search){
      if(location.hash)document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
      else window.scrollTo(0,0);
    }else navigate(location.href,'pop');
  });
})();