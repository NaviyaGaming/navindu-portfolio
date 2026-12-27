import {useEffect, useRef} from 'react';

export function useInkMotion(){
  const ref=useRef<SVGPathElement>(null);
  useEffect(()=>{
    const path=ref.current!, svg=path.ownerSVGElement!;
    const original=path.getAttribute('d')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const count=384, length=path.getTotalLength();
    const ring=Array.from({length:count},(_,i)=>{
      const {x,y}=path.getPointAtLength(length*i/count);
      return {x,y,pull:0,speed:0};
    });
    let pointer:{x:number,y:number}|null=null;
    let visible=false, frame=0, last=0;
    function move(e:PointerEvent){
      pointer=e.pointerType==='touch'?null:{x:e.clientX,y:e.clientY};
    }
    function leave(){pointer=null}
    function draw(now:number){
      const bounds=svg.getBoundingClientRect();
      const sx=bounds.width/1000, sy=bounds.height/560;
      const dt=Math.min(.032,(now-last)/1000);
      last=now;
      const t=now/1000;
      // Sample the original outline, so the reach never feeds back into hit testing.
      const points=ring.map((p,i)=>{
        const prev=ring[(i+count-1)%count], next=ring[(i+1)%count];
        const dx=(next.y-prev.y)*sy, dy=(prev.x-next.x)*sx;
        const norm=Math.hypot(dx,dy)||1;
        const nx=dx/norm, ny=dy/norm;
        const phase=2*Math.PI*i/count;
        const drift=9*Math.sin(phase*5+t*1.25)+5*Math.sin(phase*8-t*.94);
        let target=0;
        if(pointer){
          const x=pointer.x-bounds.left-p.x*sx, y=pointer.y-bounds.top-p.y*sy;
          const outward=x*nx+y*ny, along=x*ny-y*nx;
          // A narrow tip and two shorter filaments grow out of a soft base.
          const reach=Math.exp(-(x*x+y*y)/42000);
          const strand=(offset:number,width:number)=>Math.exp(-Math.pow((along-offset)/width,2));
          const bend=5*Math.sin(t*3.2+phase*3);
          const base=strand(0,64);
          const tips=strand(bend,13)+.39*strand(38-bend,9)+.27*strand(-44-bend,10);
          target=reach*(base*16+tips*(26+Math.max(0,outward)*.86));
        }
        // Each point carries momentum so the rim trails the pointer and recoils.
        p.speed+=((target-p.pull)*155-p.speed*16)*dt;
        p.pull+=p.speed*dt;
        const offset=(drift+p.pull)*Math.min(1,sx*1.15,sy*1.15);
        return {x:p.x+nx*offset/sx,y:p.y+ny*offset/sy};
      });
      const mid=(i:number)=>{
        const a=points[i],b=points[(i+1)%count];
        return ((a.x+b.x)/2).toFixed(1)+' '+((a.y+b.y)/2).toFixed(1);
      };
      let d='M'+mid(count-1);
      points.forEach((p,i)=>{d+='Q'+p.x.toFixed(1)+' '+p.y.toFixed(1)+' '+mid(i)});
      path.setAttribute('d',d+'Z');
      frame=requestAnimationFrame(draw);
    }
    function sync(){
      cancelAnimationFrame(frame);
      if(reduce.matches)path.setAttribute('d',original);
      else if(visible)frame=requestAnimationFrame(draw);
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(svg);
    reduce.addEventListener('change',sync);
    window.addEventListener('pointermove',move,{passive:true});
    document.addEventListener('pointerleave',leave);
    window.addEventListener('blur',leave);
    return ()=>{
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduce.removeEventListener('change',sync);
      window.removeEventListener('pointermove',move);
      document.removeEventListener('pointerleave',leave);
      window.removeEventListener('blur',leave);
      path.setAttribute('d',original);
    };
  },[]);
  return ref;
}
