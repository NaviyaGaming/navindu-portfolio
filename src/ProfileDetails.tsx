import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Code2,Cpu,Database,ArrowUpRight} from 'lucide-react';

export function Mountains(){
  const layer=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const scene=layer.current!,root=scene.parentElement!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,visible=false,offset=0;
    function paint(){
      frame=0;
      const box=root.getBoundingClientRect();
      const amount=Math.min(1,Math.max(-1,(box.top+box.height/2-innerHeight/2)/innerHeight));
      scene.style.transform=reduced.matches?'none':'translate3d('+offset+'%, '+(-amount*5)+'%,0) scale(1.11)';
    }
    function update(){if(visible&&!frame)frame=requestAnimationFrame(paint)}
    function follow(e:PointerEvent){
      if(e.pointerType!=='mouse'||reduced.matches)return;
      offset=e.type==='pointerleave'?0:(.5-e.clientX/innerWidth)*2.8;
      update();
    }
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;scene.classList.toggle('visible',visible);update();
    });
    observer.observe(root);
    root.addEventListener('pointermove',follow);
    root.addEventListener('pointerleave',follow);
    window.addEventListener('scroll',update,{passive:true});
    reduced.addEventListener('change',update);
    return ()=>{
      observer.disconnect();cancelAnimationFrame(frame);
      root.removeEventListener('pointermove',follow);root.removeEventListener('pointerleave',follow);
      window.removeEventListener('scroll',update);reduced.removeEventListener('change',update);
    };
  },[]);
  return <div className="mountain-scene" aria-hidden="true" ref={layer}><div className="mist-window"><div className="valley-mist"/></div></div>
}

const skills=[
  [Code2,'Web development','HTML · CSS · JavaScript · TypeScript','portfolio'],
  [Cpu,'Robotics & vision','ESP32 · C++ · Python · OpenCV','Smart_Robot_For_Award_Distribution'],
  [Database,'Backend & data','PHP · MySQL · Stripe','Vehicle_Service_Center_Management_System']
] as const;

export function ProfileDetails({children}:{children:ReactNode}){
  const [view,setView]=useState(0);
  return <>
    <div className="bio-switch" role="group" aria-label="About Me sections">
      {['Bio','Skills'].map((title,i)=><button key={title} aria-pressed={view===i} onClick={()=>setView(i)}>{title}</button>)}
    </div>
    <div className="bio-panels">
      <div aria-hidden={view!==0}>{children}</div>
      <div aria-hidden={view!==1} className="skill-set">
        {skills.map(([Icon,title,tools,repo])=><a key={title} href={'https://github.com/NaviyaGaming/'+repo} target="_blank" rel="noreferrer">
          <Icon size={26}/><span>{title}<em>{tools}</em></span><ArrowUpRight size={18}/></a>)}
      </div>
    </div>
  </>
}
