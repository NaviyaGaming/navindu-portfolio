import {useEffect,useRef} from 'react';

export function ChatMark(){
  return <span className="chat-mark" aria-hidden="true">
    <svg viewBox="0 0 32 32" width="27" height="27" fill="currentColor">
      <path fillRule="evenodd" d="M16 2a14 14 0 1 1-6.8 26.2L2 30l1.9-7.1A14 14 0 0 1 16 2Zm0 2.4a11.6 11.6 0 0 0-9.6 18.1l-1.1 4.2 4.3-1.1A11.6 11.6 0 1 0 16 4.4Z"/>
      <path d="M10.1 9.4c.4-.5 1.1-.6 2-.5.5 0 .7.3.9.8l1.3 3.1c.3.8-.4 1.4-1.1 2.2-.3.3-.3.6-.1 1a11 11 0 0 0 4.8 4c.5.2.8.1 1.1-.3l1.3-1.7c.3-.4.6-.4 1.1-.2l3 1.5c.5.2.5.5.5 1-.1 2.2-2.4 3.6-4.5 3.3-4.4-.7-8.5-4-10.9-7.9-1.4-2.3-1.3-4.4.6-6.3Z"/>
    </svg>WhatsApp
  </span>
}

export function useContactEffects(){
  const section=useRef<HTMLElement>(null);
  useEffect(()=>{
    const root=section.current!;
    const link=root.querySelector<HTMLElement>('.whatsapp-link')!;
    const badge=link.querySelector<HTMLElement>('.chat-mark')!;
    const background=root.querySelector<HTMLElement>('.contact-light')!;
    const socials=Array.from(root.querySelectorAll<HTMLElement>('.socials a'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const viewport=window.visualViewport;
    let frame=0,x=0,y=0,timer=0,tracking=false;
    const clamp=(v:number,low:number,high:number)=>Math.max(low,Math.min(high,v));
    function paint(){
      frame=0;
      const area=root.getBoundingClientRect();
      const rect=link.getBoundingClientRect();
      const gap=14, w=badge.offsetWidth, h=badge.offsetHeight;
      const right=document.documentElement.clientWidth-8, bottom=innerHeight-8;
      const icons=socials.map(a=>a.getBoundingClientRect());
      const dx=x-clamp(x,rect.left,rect.right),dy=y-clamp(y,rect.top,rect.bottom);
      const strength=clamp(1-Math.hypot(dx,dy)/72,0,1);
      const motion=reduced.matches?0:1;
      if(motion){
        background.style.setProperty('--px',x-area.left+'px');
        background.style.setProperty('--py',y-area.top+'px');
        background.classList.add('lit');
      }else background.classList.remove('lit');
      link.style.setProperty('--attraction',Math.round(strength*100)+'%');
      link.style.setProperty('--mx',motion*strength*clamp((x-rect.left-rect.width/2)*.075,-13,13)+'px');
      link.style.setProperty('--my',motion*strength*clamp((y-rect.top-rect.height/2)*.09,-9,9)+'px');
      const badgeX=x+gap+w<=right?x+gap:x-gap-w;
      const badgeY=y+gap+h<=bottom?y+gap:y-gap-h;
      link.style.setProperty('--chat-x',clamp(badgeX,8,right-w)-rect.left+'px');
      link.style.setProperty('--chat-y',clamp(badgeY,8,bottom-h)-rect.top+'px');
      link.classList.toggle('near',strength>.68);
      icons.forEach((box,i)=>{
        const a=x-box.left-box.width/2,b=y-box.top-box.height/2;
        const pull=motion*.5*Math.max(0,1-Math.hypot(a,b)/54);
        socials[i].style.setProperty('--mx',a*pull+'px');
        socials[i].style.setProperty('--my',b*pull+'px');
      });
    }
    function reset(){
      if(!tracking)return;
      tracking=false;cancelAnimationFrame(frame);frame=0;
      background.classList.remove('lit');
      link.classList.remove('near');
      link.removeAttribute('style');
      socials.forEach(a=>a.removeAttribute('style'));
    }
    function move(e:PointerEvent){
      if(e.pointerType==='touch'){reset();return}
      tracking=true;x=e.clientX;y=e.clientY;
      if(!frame)frame=requestAnimationFrame(paint);
    }
    // Wait for the software keyboard to settle before correcting obscured fields.
    function reveal(){
      clearTimeout(timer);
      timer=window.setTimeout(()=>{
        const field=document.activeElement;
        if(!field||!root.contains(field)||!field.matches('input,textarea')||
          !matchMedia('(pointer:coarse), (max-width:800px)').matches)return;
        const rect=field.getBoundingClientRect();
        const top=viewport?.offsetTop??0;
        const height=viewport?.height??innerHeight;
        const upper=top+Math.min(85,height*.24),lower=top+height-22;
        if(rect.top<upper||rect.bottom>lower){
          const delta=rect.top-upper-Math.max(0,(lower-upper-rect.height)*.45);
          window.scrollBy({top:delta,behavior:reduced.matches?'instant':'smooth'});
        }
      },140);
    }
    root.addEventListener('pointermove',move,{passive:true});
    root.addEventListener('pointerleave',reset);
    root.addEventListener('focusin',reveal);
    viewport?.addEventListener('resize',reveal);
    window.addEventListener('blur',reset);
    window.addEventListener('scroll',reset,{passive:true});
    return ()=>{
      reset();clearTimeout(timer);
      root.removeEventListener('pointermove',move);
      root.removeEventListener('pointerleave',reset);
      root.removeEventListener('focusin',reveal);
      viewport?.removeEventListener('resize',reveal);
      window.removeEventListener('blur',reset);
      window.removeEventListener('scroll',reset);
    };
  },[]);
  return section;
}
