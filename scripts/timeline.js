// Accessible, progressive-disclosure homepage timeline with subtle scroll-line progress.
(()=>{
const root=document.getElementById('journey');if(!root)return;
const track=root.querySelector('.journey-track');const items=[...root.querySelectorAll('.journey-item')];const btn=document.getElementById('journey-toggle');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let expanded=false;
const render=()=>{items.forEach((item,i)=>{item.hidden=!expanded&&i>=4});btn.setAttribute('aria-expanded',String(expanded));btn.innerHTML=expanded?'Show fewer highlights <span aria-hidden="true">↑</span>':'Show my full journey <span aria-hidden="true">↓</span>';requestAnimationFrame(update);};
btn?.addEventListener('click',()=>{expanded=!expanded;render();if(!expanded)root.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});});
let ticking=false;
function update(){const r=track.getBoundingClientRect(), vh=innerHeight;const total=Math.max(1,r.height);const progress=Math.max(0,Math.min(1,(vh*.7-r.top)/total));track.style.setProperty('--journey-progress',progress.toFixed(3));ticking=false;}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(update)}},{passive:true});addEventListener('resize',update);
if('IntersectionObserver'in window&&!reduced.matches){root.classList.add('journey-ready');const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('journey-visible');io.unobserve(e.target)}}),{threshold:.1});items.forEach(i=>io.observe(i));}else{items.forEach(i=>i.classList.add('journey-visible'));}
render();
})();