import PortraitEyes from './PortraitEyes';
import { useEffect, useRef } from 'react';

const cardScale=.69;
const cardCenter=174*cardScale;

function particle(x:number,y:number,mass=1) {
  return {x,y,oldX:x,oldY:y,weight:mass ? 1/mass : 0};
}
type Point = ReturnType<typeof particle>;

function constrain(a:Point,b:Point,length:number) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const d=Math.hypot(dx,dy) || .001;
  const stretch=(d-length)/d/(a.weight+b.weight);
  a.x+=dx*stretch*a.weight;
  a.y+=dy*stretch*a.weight;
  b.x-=dx*stretch*b.weight;
  b.y-=dy*stretch*b.weight;
}

function curve(points:Point[]) {
  let d='M'+points[0].x+' '+points[0].y;
  for(let i=1;i<points.length-1;i++) {
    const a=points[i], b=points[i+1];
    d+=' Q'+a.x+' '+a.y+' '+(a.x+b.x)/2+' '+(a.y+b.y)/2;
  }
  const last=points[points.length-1];
  return d+' L'+last.x+' '+last.y;
}

export default function ProfileBadge(){
  const ref=useRef<SVGSVGElement>(null);
  useEffect(()=>{
    const svg=ref.current!;
    const canvas=svg.parentElement!.querySelector('canvas')!;
    let pass:ReturnType<typeof import('./pass3d.js').createPass>|undefined;
    let stopped=false, tilt=0, lift=0;
    const img=new Image();
    img.src='/navindu-profile.png';
    Promise.all([import('./pass3d.js'),img.decode()]).then(([module])=>{
      if(stopped)return;
      pass=module.createPass(canvas,img,cardScale);
      draw();
      svg.classList.add('has-pass');
      wake();
    }).catch(error=>console.warn('Using the SVG badge fallback',error));
    const badge=svg.querySelector<SVGGElement>('#badge')!;
    const paths=Array.from(svg.querySelectorAll<SVGPathElement>('path[data-band]'));
    const floor=1510, cardHeight=325*cardScale, halfCard=285*cardScale;
    const segmentLength=69, restPitch=1.02;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pitch=reduced?restPitch:.07, pitchSpeed=0, grounded=reduced;
    const initialDrop=reduced?floor-cardHeight*Math.cos(restPitch)-729.28:255;
    const anchorY=729.28;
    const halfWidth=155*1.08;
    const drop=Math.sqrt((10*segmentLength)**2-halfWidth**2);
    const hook=particle(515,anchorY+initialDrop,3);
    const center=particle(hook.x,hook.y+cardCenter*Math.cos(pitch),5);
    const bands=[515-halfWidth,515+halfWidth].map(x=>[
      ...Array.from({length:10},(_,i)=>particle(x+(hook.x-x)*i/10,anchorY+initialDrop*i/10,i===0?0:1)),hook
    ]);
    const points=[...new Set([...bands.flat(),center])];
    let drag: {id:number,point:Point,x:number,y:number,ox:number,oy:number}|undefined;
    let returning=false;
    let frame=0, previous=0, accumulator=0, quiet=0;
    function bottom(angle:number){
      return hook.y+cardHeight*Math.cos(pitch)*Math.cos(angle)+halfCard*Math.abs(Math.sin(angle));
    }
    let breeze=0;
    function draw(){
      paths.forEach((p,i)=>p.setAttribute('d',curve(bands[i])));
      const radians=Math.atan2(hook.x-center.x,center.y-hook.y);
      pass?.render(bands,hook,radians,tilt,lift,pitch,svg.getBoundingClientRect(),breeze);
      const shadow=svg.parentElement!.style;
      shadow.setProperty('--shadow-x', (center.x-512)/1024*100+'%');
      const proximity=Math.exp(-Math.max(0,floor-bottom(radians))/165);
      const lean=Math.min(1,Math.max(0,(pitch-.07)/(restPitch-.07)));
      shadow.setProperty('--shadow-alpha',String(.085+.24*proximity));
      shadow.setProperty('--shadow-blur',(4+9*(1-proximity))+'px');
      shadow.setProperty('--shadow-top',(floor-70-44*lean)/1410*100+'%');
      shadow.setProperty('--shadow-depth',String(.42+.68*lean));
      shadow.setProperty('--contact',String(proximity*lean));
      shadow.setProperty('--slope',(radians*180/Math.PI-2.85*lean)+'deg');
      const angle=radians*180/Math.PI;
      badge.setAttribute('transform','translate('+hook.x+' '+hook.y+') rotate('+angle+') scale('+cardScale+' '+cardScale*Math.cos(pitch)+')');
    }
    // Once in contact, pivot about the bottom edge. Do not feed floor
    // corrections back into the free-fall solver as new velocity.
    function settle(){
      const angle=Math.atan2(hook.x-center.x,center.y-hook.y)*.86;
      const x=hook.x+(515-hook.x)*.065;
      const y=floor-cardHeight*Math.cos(pitch)*Math.cos(angle)-halfCard*Math.abs(Math.sin(angle));
      const span=cardCenter*Math.cos(pitch);
      function pin(p:Point,x:number,y:number){
        p.oldX=p.x=x;
        p.oldY=p.y=y;
      }
      pin(hook,x,y);
      pin(center,x-span*Math.sin(angle),y+span*Math.cos(angle));
      for(const line of bands){
        const anchor=line[0];
        for(let i=1;i<10;i++){
          const t=i/10, p=line[i];
          const tx=anchor.x+(x-anchor.x)*t*t;
          const ty=anchor.y+(y-anchor.y)*t;
          pin(p,p.x+(tx-p.x)*.105,p.y+(ty-p.y)*.105);
        }
      }
      tilt*=.86;
      lift*=.86;
    }
    function step(){
      // The lower edge strikes first, then the sleeve tips forward onto the floor.
      const target=grounded?restPitch:.07;
      // Let gravity tip the sleeve, then absorb the impact in one short rebound.
      if(grounded&&!reduced){
        pitchSpeed+=.0029+.0037*Math.sin(pitch);
        pitchSpeed*=.973;
      }else pitchSpeed+=(target-pitch)*.022-pitchSpeed*.28;
      pitch+=pitchSpeed;
      if(pitch>=restPitch){
        pitch=restPitch;
        pitchSpeed=!reduced&&pitchSpeed>.041?-pitchSpeed*.145:0;
      }
      if(grounded && !drag){settle();return}
      const projected=cardCenter*Math.cos(pitch);
      const yaw=(center.x-hook.x)*.0016+(center.x-center.oldX)*.018;
      tilt+=(Math.max(-.53,Math.min(.53,yaw)) - tilt)*.105;
      lift+=((drag?48:0)-lift)*.09;
      for(const p of points) {
        if(!p.weight) continue;
        const friction=reduced ? .84 : p===center ? .983 : .97;
        const vx=(p.x-p.oldX)*friction,vy=(p.y-p.oldY)*friction;
        p.oldX=p.x; p.oldY=p.y;
        p.x+=vx; p.y+=vy+.46;
        if(p.y>floor)p.y=floor;
      }

      // Feed out the ribbon as the card drops, keeping the loose folds soft.
      const held=drag && (drag.point===center || drag.point===hook);
      const followX=held ? drag!.x : returning ? 515+(center.x-515)*.95 : null;
      if(returning && Math.abs(center.x-515)<1)returning=false;
      const lengths=bands.map(([start])=>{
        const distance=Math.hypot((followX??hook.x)-start.x,hook.y-anchorY);
        return followX===null ? Math.min(segmentLength,(distance+18)/10) : (distance+18)/10;
      });
      // Resolve both straps toward the shared swivel, alternating sides for symmetry.
      for(let j=0;j<18;j++) {
        for(const side of [j%2,1-j%2]){
          const line=bands[side];
          for(let i=0;i<10;i++) constrain(line[i],line[i+1],lengths[side]);
        }
        constrain(hook,center,projected);
        if(drag){
          const p=drag.point;
          p.x+=(drag.x-p.x)*.048;
          p.y+=(drag.y-p.y)*.048;
        }
        center.y=Math.max(center.y,hook.y+projected*.6);
        if(followX!==null){
          center.x=hook.x=followX;
          center.oldX=hook.oldX=followX;
        }

        const angle=Math.atan2(hook.x-center.x,center.y-hook.y);
        const penetration=bottom(angle)-floor;
        if(penetration>0){
          hook.y-=penetration;
          center.y-=penetration;
          if(!drag){
            grounded=true;
            pitchSpeed=0;
            return;
          }
        }
      }
    }
    function tick(time:number){
      accumulator+=Math.min(48,time-(previous||time));
      previous=time;
      while(accumulator>=1000/120){step();accumulator-=1000/120}
      if(!reduced)breeze=time*.001;
      draw();
      const calm=grounded&&Math.abs(pitch-(grounded?restPitch:.07))<.001&&lift<.1&&Math.abs(tilt)<.005&&points.every(p=>Math.hypot(p.x-p.oldX,p.y-p.oldY)<.025);
      quiet=calm&&!drag?quiet+1:0;
      frame=quiet>15?0:requestAnimationFrame(tick);
    }
    function wake(){
      quiet=0;
      if(!frame){previous=0;frame=requestAnimationFrame(tick)}
    }
    function local(e:PointerEvent){
      return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    }
    function down(e:PointerEvent){
      if(drag||e.button!==0)return;
      const target=e.target as Element;
      if(!target.closest('.grab'))return;
      const {x,y}=local(e);
      const choices=target.closest('#badge')?[center]:points.filter(p=>p.weight);
      const dist=(p:Point)=>Math.hypot(x-p.x,y-p.y);
      const point=choices.reduce((a,b)=>dist(a)<dist(b)?a:b);
      returning=false;
      drag={id:e.pointerId,point,x:point.x,y:point.y,ox:x-point.x,oy:y-point.y};
      e.preventDefault();svg.setPointerCapture(e.pointerId);
      svg.classList.add('dragging');
      wake();
    }
    function move(e:PointerEvent){
      if(!drag||drag.id!==e.pointerId)return;
      const {x,y}=local(e);
      if(Math.hypot(x-drag.ox-drag.x,y-drag.oy-drag.y)>0)grounded=false;
      // Convert the visible page edges to the portrait's SVG coordinates.
      const rect=svg.getBoundingClientRect();
      const scale=1024/rect.width;
      const inset=halfCard+6;
      const left=-rect.left*scale+inset;
      const right=(document.documentElement.clientWidth-rect.left)*scale-inset;
      drag.x=Math.max(left,Math.min(right,x-drag.ox));
      drag.y=Math.max(600,Math.min(anchorY+drop+(drag.point===center?cardCenter+27:31),y-drag.oy));
    }
    function release(e:PointerEvent){
      if(e.pointerId!==drag?.id)return;
      returning=drag.point===center || drag.point===hook;
      drag=undefined;svg.classList.remove('dragging');
    }
    function key(e:KeyboardEvent){
      if(['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)){
        e.preventDefault();
        grounded=false;
        hook.oldY=hook.y+16;center.oldY=center.y+16;
        center.oldX=center.x+(e.key==='ArrowLeft'?18:-18);
        wake();
      }
    }
    // Drift the fabric alone at rest. Leave the card and its contacts asleep.
    let inView=false;
    const visibility=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting});
    visibility.observe(svg);
    const idle=reduced?0:window.setInterval(()=>{
      if(inView&&!frame&&!document.hidden&&pass){
        breeze=performance.now()*.001;
        draw();
      }
    },matchMedia('(pointer:coarse)').matches?100:50);
    const theme=new MutationObserver(draw);
    const site=svg.closest('.site');
    if(site)theme.observe(site,{attributes:true,attributeFilter:['class']});
    const observer=new ResizeObserver(wake);
    observer.observe(canvas);
    observer.observe(document.documentElement);
    if(reduced)for(let i=0;i<240;i++)step();
    draw();wake();
    svg.addEventListener('pointerdown',down);
    svg.addEventListener('pointermove',move);
    svg.addEventListener('pointerup',release);
    svg.addEventListener('pointercancel',release);
    svg.addEventListener('lostpointercapture',release);
    svg.addEventListener('keydown',key);
    return ()=>{
      stopped=true;clearInterval(idle);theme.disconnect();visibility.disconnect();observer.disconnect();pass?.dispose();cancelAnimationFrame(frame);
      svg.removeEventListener('pointerdown',down);
      svg.removeEventListener('pointermove',move);
      svg.removeEventListener('pointerup',release);
      svg.removeEventListener('pointercancel',release);
      svg.removeEventListener('lostpointercapture',release);
      svg.removeEventListener('keydown',key);
    };
  },[]);
  return <div className="profile-badge"><svg ref={ref} viewBox="0 70 1024 1410" role="group" aria-label="Navindu Vishvanath's interactive portrait">
    <defs>
      <clipPath id="portrait-head">
        <path d="M0 0H1024V590H622L623 621Q624 634 631 646Q619 691 578 734L541 772L518 808L484 753L458 745Q417 705 398 648Q407 625 406 590H0Z"/>
      </clipPath>
      <linearGradient id="shirt" x1=".1" y1="0" x2=".85" y2="1">
        <stop stopColor="#35405f"/><stop offset=".43" stopColor="#202943"/><stop offset=".78" stopColor="#2b3553"/><stop offset="1" stopColor="#1b243e"/>
      </linearGradient>
      <linearGradient id="collar" x2=".3" y2="1">
        <stop stopColor="#11192d"/><stop offset=".7" stopColor="#35405e"/><stop offset="1" stopColor="#25304c"/>
      </linearGradient>
      <circle id="portrait-frame" cx="515" cy="540" r="500"/>
      <clipPath id="portrait-crop"><use href="#portrait-frame"/></clipPath>
      <clipPath id="shirt-edge">
        <path d="M147 775Q157 758 194 742L340 674L379 615Q387 596 409 590H620Q646 596 655 621L691 672L840 741Q869 754 881 769L990 1020H40Z"/>
      </clipPath>
      <linearGradient id="satin" x1="0" x2=".22" y2="1">
        <stop stopColor="#28579c"/><stop offset=".28" stopColor="#4388eb"/><stop offset=".65" stopColor="#175bc3"/><stop offset=".87" stopColor="#448ffc"/><stop offset="1" stopColor="#174493"/>
      </linearGradient>
      <linearGradient id="paper" x2=".9" y2="1">
        <stop stopColor="#ffffff"/><stop offset=".45" stopColor="#e9eff7"/><stop offset="1" stopColor="#bdccdf"/>
      </linearGradient>
      <pattern id="weave" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0H5" stroke="#fff" strokeOpacity=".28" strokeWidth="1.8"/>
      </pattern>
      <path id="left-band" data-band="left"/><path id="right-band" data-band="right"/>
      <clipPath id="round"><circle cx="-195" cy="169" r="68"/></clipPath>
    </defs>
    <use href="#portrait-frame" fill="var(--disc)"/>
    <g clipPath="url(#portrait-crop)">
      <g transform="translate(515 280) scale(1.08) translate(-515 -280)">
        <g clipPath="url(#shirt-edge)">
          <rect y="580" width="1024" height="400" fill="url(#shirt)"/>
          <path d="M143 785Q162 760 208 744L345 678M685 675L835 744Q873 760 885 783" fill="none" stroke="#495575" strokeWidth="8"/>
          <path fill="#121b31" opacity=".55" d="M223 880Q238 815 262 792Q247 821 258 894ZM298 794Q305 748 338 685Q305 714 298 794ZM804 881Q795 829 770 797Q787 849 777 911ZM722 802L690 677Q718 729 722 802Z"/>
          <path fill="#111a30" d="M372 636Q313 682 338 813L428 779L488 844L483 1000H535L546 827L602 778L681 807Q710 735 668 644Z"/>
          <path fill="#26304c" d="M414 768L474 755L515 820L482 900Q488 817 414 768Z"/>
          <path fill="#2c3755" stroke="#151e36" strokeWidth="4" d="M487 1000Q485 818 576 755L610 770Q528 806 536 1000Z"/>
          <path fill="url(#collar)" stroke="#111a30" strokeWidth="5" d="M408 591Q367 592 342 680Q325 726 344 803L421 754Q441 742 464 752Q385 670 408 591ZM620 591Q663 593 684 674Q704 728 682 798L605 753Q593 744 574 752Q648 664 620 591Z"/>
          <path fill="none" stroke="#495878" strokeWidth="5" d="M343 752Q332 627 393 601M687 749Q697 631 640 603"/>
          {[785,880].map((y,i)=><g transform={'translate('+(i?517:474)+' '+y+')'} key={y}>
            <circle r="11" fill="#35405c" stroke="#10172a" strokeWidth="4"/>
            <path stroke="#121b31" strokeWidth="3" d="M-3 -3L3 3M3 -3L-3 3"/>
          </g>)}
        </g>
        <image href="/navindu-profile.png" width="1024" height="1024" clipPath="url(#portrait-head)"/>
        <PortraitEyes />
      </g>
    </g>
    <use href="#portrait-frame" className="portrait-disc"/>
    {['#left-band','#right-band'].map(id=>
      <g key={id} className="grab" fill="none" strokeLinejoin="round">
        <use href={id} stroke="transparent" strokeWidth="86"/>
        <use href={id} transform="translate(3 6)" stroke="#070e20" opacity=".55" strokeWidth="29"/>
        <use href={id} stroke="#112b58" strokeWidth="26"/>
        <use href={id} stroke="#749ee2" strokeWidth="23"/>
        <use href={id} stroke="url(#satin)" strokeWidth="21"/>
        <use href={id} stroke="url(#weave)" strokeWidth="20"/>
      </g>)}
    <g id="badge" className="grab" tabIndex={0} role="button" aria-label="Drag the blue lanyard or ID card. Press Enter or an arrow key to swing it." fontFamily="Arial,sans-serif" fill="#11213b">
      <rect x="-286" y="36" width="572" height="284" rx="25" fill="#050a16" opacity=".45"/>
      <rect x="-286" y="30" width="572" height="284" rx="25" fill="#8fa5c1"/>
      <rect x="-286" y="26" width="572" height="282" rx="25" fill="url(#paper)" stroke="#fff" strokeWidth="3"/>
      <rect x="-49" y="44" width="98" height="16" rx="8" fill="#101421"/>
      <image href="/clip.png" x="-39" y="-22" width="78" height="104"/>
      <text x="-254" y="63" fontSize="22" fontWeight="700">PixalAi</text>
      <circle cx="-195" cy="169" r="68" fill="#a5c8ff"/>
      <image href="/navindu-profile.png" x="-270" y="92" width="150" height="150" clipPath="url(#round)"/>
      <text x="-100" y="147" fontSize="34" fontWeight="800" letterSpacing="-1.1">Navindu Vishvanath</text>
      <text x="-100" y="188" fontSize="26" fontWeight="600" fill="#1a57b6">Computer Science</text>
      <text x="-100" y="222" fontSize="23">Sri Lanka</text>
      <path d="M-285 254H285V283Q285 307 261 307H-261Q-285 307 -285 283Z" fill="#1958c2"/>
      <text x="-256" y="289" fill="white" fontSize="22" fontWeight="bold" letterSpacing="2">PORTFOLIO</text>
      {Array.from({length:36},(_,i)=><rect key={i} x={76+i*5} y="266" width={i%3===0?4:i%5===0?1:2} height="28" fill="white"/>)}
      <rect x="-294" y="-20" width="588" height="360" rx="20" fill="transparent"/>
    </g>
  </svg><canvas aria-hidden="true"/></div>
}




