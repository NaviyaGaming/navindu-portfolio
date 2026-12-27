import {useEffect, useRef} from 'react';

// Adapted from NaviyaGaming/portfolio's script.js. Integrate at 60 Hz so the
// spring and damping stay consistent on high-refresh displays.
export function HangingBulb({dark,toggle}:{dark:boolean,toggle:()=>void}){
  const button=useRef<HTMLButtonElement>(null);
  const wire=useRef<SVGPathElement>(null);
  useEffect(()=>{
    const bulb=button.current!, cord=wire.current!, hero=bulb.closest('section')!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let x=0,y=0,vx=0,vy=0,angle=0,rx=0,ry=0,frame=0,last=0,elapsed=0;
    let drag:{id:number,sx:number,sy:number,dx:number,dy:number,time:number,moved:boolean}|null=null;
    let suppress=false;
    const cap=(value:number,max:number)=>Math.max(-max,Math.min(max,value));
    function place(){
      bulb.style.setProperty('--glow',String(Math.min(1,Math.hypot(x-rx,y-ry)/185)));
      const slack=Math.max(0,ry-Math.hypot(x-rx,y))*.38;
      cord.setAttribute('d','M '+rx+' 0 Q '+(rx+x)/2+' '+(y/2+slack)+' '+x+' '+y);
      bulb.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+angle+'deg)';
    }
    function tick(t:number){
      elapsed+=Math.min(48,t-last);last=t;
      while(elapsed>=1000/60){
        elapsed-=1000/60;
        vx=(vx+(rx-x)*.028)*.84;
        vy=(vy+(ry-y)*.056)*.68;
        x+=vx;y+=vy;
        angle+=(cap(-Math.atan2(x-rx,Math.max(1,y))*52-vx*.55,50)-angle)*.16;
      }
      if(reduced.matches||Math.hypot(x-rx,y-ry,vx,vy,angle)<.15){
        x=rx;y=ry;vx=vy=angle=frame=0;
      }else frame=requestAnimationFrame(tick);
      place();
    }
    function start(){last=performance.now();frame=requestAnimationFrame(tick)}
    function measure(){
      const bounds=hero.getBoundingClientRect();
      const mobile=matchMedia('(max-width:760px)').matches;
      rx=bounds.width/2;
      ry=mobile ? Math.min(110,bounds.height*.115) : bounds.height*.44-bulb.offsetHeight/2;
      if(!drag){x=rx;y=ry;vx=vy=angle=0;place()}
    }
    function down(e:PointerEvent){
      if(e.button!==0||drag)return;
      cancelAnimationFrame(frame);
      suppress=false;
      drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,dx:x-e.clientX,dy:y-e.clientY,time:e.timeStamp,moved:false};
      bulb.setPointerCapture(e.pointerId);
    }
    function move(e:PointerEvent){
      if(!drag||e.pointerId!==drag.id)return;
      if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>=4)drag.moved=true;
      if(!drag.moved)return;
      const bounds=hero.getBoundingClientRect();
      const nx=Math.max(20-bounds.left,Math.min(innerWidth-bounds.left-26,e.clientX+drag.dx));
      const ny=Math.max(8,Math.min(bounds.height-bulb.offsetHeight,e.clientY+drag.dy));
      const dt=Math.max(8,e.timeStamp-drag.time);
      vx=cap((nx-x)*16.67/dt,28);vy=cap((ny-y)*16.67/dt,28);
      drag.time=e.timeStamp;x=nx;y=ny;
      angle+=(cap(-Math.atan2(x-rx,y)*48,55)-angle)*.25;
      place();
    }
    function release(e:PointerEvent){
      if(!drag||drag.id!==e.pointerId)return;
      suppress=drag.moved||e.type!=='pointerup';
      if(e.timeStamp-drag.time>80)vx=vy=0;
      vx=cap(vx,14);vy=cap(vy,10);
      drag=null;start();
    }
    function click(e:MouseEvent){
      if(suppress&&e.detail>0){e.preventDefault();e.stopPropagation()}
      suppress=false;
    }
    measure();
    if(!reduced.matches){y=-bulb.offsetHeight;vy=7;place();start()}
    bulb.addEventListener('pointerdown',down);
    bulb.addEventListener('pointermove',move);
    bulb.addEventListener('pointerup',release);
    bulb.addEventListener('pointercancel',release);
    bulb.addEventListener('lostpointercapture',release);
    bulb.addEventListener('click',click);
    const observer=new ResizeObserver(()=>{
      if(!drag && !frame) measure();
    });
    observer.observe(hero.querySelector('h1')!);
    observer.observe(hero.querySelector('.figure')!);
    window.addEventListener('resize',measure);
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      bulb.removeEventListener('pointerdown',down);
      bulb.removeEventListener('pointermove',move);
      bulb.removeEventListener('pointerup',release);
      bulb.removeEventListener('pointercancel',release);
      bulb.removeEventListener('lostpointercapture',release);
      bulb.removeEventListener('click',click);
      window.removeEventListener('resize',measure);
    };
  },[]);
  return <>
    <svg className="cord" aria-hidden="true"><path ref={wire} stroke="currentColor" fill="none" strokeWidth="2.5"/></svg>
    <button ref={button} className="pendant" aria-label={dark?'Turn the lights on':'Turn the lights off'} aria-pressed={!dark} onClick={toggle}>
      <img draggable="false" src={dark?'/site/bulb-off.png':'/site/bulb-on.png'} alt=""/>
    </button>
  </>;
}

const glyphs='ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&';
const words=['Navindu','Vishvanath'];
export function ScrambleName(){
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const lines=Array.from(heading.current!.querySelectorAll('span'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,start=0,update=0,near=false;
    function animate(now:number){
      if(now-update>=45||now-start>=2200){
        update=now;
        lines.forEach((line,i)=>{
          const t=(now-start-i*200)/(1600+i*400);
          if(t<0)return;
          const word=words[i];
          const count=Math.floor((1-Math.pow(1-Math.min(t,1),3))*(word.length+1));
          line.textContent=Array.from(word,(ch,j)=>j<count?ch:glyphs[Math.floor(Math.random()*glyphs.length)]).join('');
          line.style.transform='';
          if(count<word.length&&line.scrollWidth>line.clientWidth)
            line.style.transform='scaleX('+line.clientWidth/line.scrollWidth+')';
        });
      }
      if(now-start<2200)frame=requestAnimationFrame(animate);
    }
    function approach(e:PointerEvent){
      if(e.buttons||e.pointerType==='touch'||reduced.matches)return;
      const close=lines.some(line=>{
        const b=line.parentElement!.getBoundingClientRect();
        return e.clientX>b.left-40&&e.clientX<b.right+40&&e.clientY>b.top-36&&e.clientY<b.bottom+36;
      });
      const now=performance.now();
      if(close&&!near&&(!start||now-start>=2600)){
        start=now;update=0;frame=requestAnimationFrame(animate);
      }
      near=close;
    }
    window.addEventListener('pointermove',approach,{passive:true});
    return ()=>{window.removeEventListener('pointermove',approach);cancelAnimationFrame(frame)};
  },[]);
  return <h1 aria-label={words.join(' ')} ref={heading}>{words.map(word=>
    <b key={word} aria-hidden="true" data-word={word}><span>{word}</span></b>
  )}</h1>
}
