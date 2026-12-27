import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import './projects.css';

const projects = [
  {name:'Portfolio', repo:'portfolio', type:'Web design', tools:'HTML / CSS / JavaScript', color:'#bac4fb',
    info:'My first portfolio brings together a swinging light switch, letter scrambling and 3D transitions built in vanilla JavaScript.'},
  {name:'Session Lab', repo:'php-cookies-sessions-lab', type:'Web development', tools:'PHP / JavaScript', color:'#ddf686',
    info:'An interactive lab that shows how a browser stores cookies and how a server keeps track of a PHP session.'},
  {name:'Vehicle Service', repo:'Vehicle_Service_Center_Management_System', type:'Full stack', tools:'PHP / MySQL / Stripe', color:'#ff9283',
    info:'A service center app where drivers book appointments, track their vehicle’s progress and pay online.'},
  {name:'POLA', repo:'monopoly-sri-lanka', type:'Game development', tools:'TypeScript', color:'#7edcdc',
    info:'A Sri Lankan property trading game. Players bid for land, collect rent and adapt as economic cycles change the market.'},
  {name:'Yahboom 6WD', repo:'Yahboom6WCar', type:'Robotics', tools:'ESP32 / C++ / BTS7960', color:'#ffb26b',
    info:'A six-wheel rover with a Wi-Fi dashboard served directly from the ESP32. Steer each side independently and adjust speed on the fly.'},
  {name:'Face Tracker', repo:'6wd_face_tracking_robot', type:'Computer vision', tools:'ESP32 / Wi-Fi / JavaScript', color:'#8ec8ff',
    info:'A six-wheel robot that follows a face using two phones. One relays the camera feed while the other helps guide the rover.'},
  {name:'Award Robot', repo:'Smart_Robot_For_Award_Distribution', type:'Robotics', tools:'ESP32 / Face recognition', color:'#f2d28f',
    info:'An autonomous robot that recognizes a guest, approaches them and raises a certificate tray. The operator can send it back from a browser.'},
  {name:'CodeQuest Academy', repo:'bwai-adk-basic-demo', type:'AI agent', tools:'Python / Google ADK', color:'#e1b4ed',
    info:'A story-driven programming guide that recommends missions, explains each challenge and checks whether students are ready to start.'}
];
const count=projects.length;
const number=(i:number)=>String(i+1).padStart(2,'0');
const wrap=(n:number)=>((n%count)+count)%count;
const url=(i:number)=>'https://github.com/NaviyaGaming/'+projects[i].repo;
function Case({i}:{i:number}){
  const p=projects[i];
  return <span className="jewel" aria-hidden="true" style={{'--label':p.color,'--print':(i%3)*50+'% '+Math.floor(i/3)*50+'%'} as CSSProperties}>
    <span className="jc-back"><span/></span>
    <span className="jc-edge left">{p.name} <b>NV–{number(i)}</b></span>
    <span className="jc-edge right"/>
    <span className="jc-edge top"/><span className="jc-edge bottom"/>
    <span className="jc-tray">
      <span className="jc-corners"><i/><i/><i/><i/></span>
      <span className="jc-cd"><span className="jc-hub"/></span>
      <span className="jc-strip"><i/> <b>NV–{number(i)}</b></span>
    </span>
    <span className="jc-lid"/>
  </span>
}

export default function Projects(){
  const [active,setActive]=useState(4);
  const [shelf,setShelf]=useState(false);
  const [lid,setLid]=useState(false);
  const [removed,setRemoved]=useState(false);
  const free=useRef({yaw:12,pitch:-8});
  const velocity=useRef(0);
  const hit=useRef<((i:number,x:number,y:number)=>boolean) | undefined>(undefined);
  const redraw=useRef(()=>{});
  const field=useRef<HTMLDivElement>(null);
  const viewer=useRef<HTMLDialogElement>(null);
  const rotor=useRef<HTMLDivElement>(null);
  const inspection=useRef({index:4,opened:false,out:false});
  const aim=useRef(4);
  const drag=useRef({x:0,lastX:0,time:0,start:0,moved:false,id:-1});
  const spin=useRef({x:0,y:0,yaw:0,pitch:0,moved:false,id:-1});
  const p=projects[active];
  function choose(n:number){
    velocity.current=0;
    aim.current=wrap(Math.round(n));redraw.current();
    setActive(aim.current);
  }
  function step(d:number){choose(active+d)}
  function inspect(i:number){
    choose(i);setLid(false);setRemoved(false);
    inspection.current={index:i,opened:false,out:false};
    spin.current.yaw=13;spin.current.pitch=-7;
    rotor.current!.style.transform='';
    viewer.current!.showModal();
  }
  useEffect(()=>{
    const stage=field.current!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let lastWheel=-Infinity;
    function wheel(e:WheelEvent){
      if(e.ctrlKey||e.metaKey||viewer.current?.open||drag.current.id!==-1)return;
      const bounds=stage.getBoundingClientRect();
      const middle=bounds.top+bounds.height/2;
      if(middle<0||middle>innerHeight)return;
      const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if(!delta)return;
      e.preventDefault();
      if(reduced.matches){
        if(e.timeStamp-lastWheel>140)choose(aim.current+Math.sign(delta));
        lastWheel=e.timeStamp;return;
      }
      const pixels=delta*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
      if(velocity.current*pixels<0)velocity.current=0;
      velocity.current=Math.max(-.011,Math.min(.011,velocity.current+pixels*.000055));
      redraw.current();
    }
    stage.addEventListener('wheel',wheel,{passive:false});
    return ()=>stage.removeEventListener('wheel',wheel);
  },[]);

  useLayoutEffect(()=>{
    inspection.current={index:active,opened:lid,out:removed};
    redraw.current();
  },[active,lid,removed]);
  function toggleDisc(){
    if(!removed)free.current={yaw:12,pitch:-8};
    setRemoved(!removed);
  }

  // Move the whole stack with one clock. Stop updating when it settles.
  useEffect(()=>{
    const stage=field.current!;
    const items=Array.from(stage.querySelectorAll('button'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let pos=aim.current,layout=0,x=0,y=0,tx=0,ty=0,raf=0,then=0;
    let width=0,height=0,unit=0;
    const panel=viewer.current!, turntable=rotor.current!, area=turntable.parentElement!;
    let models:Awaited<ReturnType<typeof import('./ProjectCases.js').createCases>>;
    let cancelled=false,opening=0,hingeSpeed=0,out=0,hover=-1;
    let pointerX=0,pointerY=0;
    const pullX=items.map(()=>0),pullY=items.map(()=>0);
    const lift=items.map(()=>0);
    const proximity=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      proximity.disconnect();
      stage.closest("section")?.setAttribute("data-ready","");
      import('./ProjectCases.js').then(module=>module.createCases(stage,panel,projects)).then(scene=>{
        if(cancelled){scene?.dispose();return}
        models=scene;hit.current=scene?.hitDisc;wake();
      }).catch(error=>console.warn('Using CSS case rendering',error));
    },{rootMargin:'500px'});
    proximity.observe(stage);
    function highlight(e:PointerEvent){
      hover=reduced.matches||e.type==='pointerleave'||e.pointerType!=='mouse'||e.buttons?-1:items.indexOf(e.target as HTMLButtonElement);
      wake();
    }
    function render(now:number){
      raf=0;
      const elapsed=Math.min(60,now-then);
      const speed=reduced.matches?1:1-Math.exp(-elapsed/110);
      then=now;
      const target=stage.dataset.layout==='shelf'?1:0;
      let moving=false;
      const ease=(a:number,b:number)=>{
        if(reduced.matches||Math.abs(a-b)<.001)return b;
        moving=true;return a+(b-a)*speed;
      };
      if(panel.open){
        const {index,opened,out:loose}=inspection.current;
        const goal=opened?1:0;
        // Integrate a damped hinge in small steps, even on slower phones.
        if(reduced.matches){opening=goal;hingeSpeed=0}
        else for(let dt=elapsed;dt>0;dt-=8){
          const seconds=Math.min(8,dt)/1000;
          hingeSpeed+=((goal-opening)*118-hingeSpeed*17)*seconds;
          opening+=hingeSpeed*seconds;
          if(opening<0||opening>1){opening=goal;hingeSpeed=0}
          if(Math.abs(goal-opening)<.0004&&Math.abs(hingeSpeed)<.01){opening=goal;hingeSpeed=0}
        }
        const release=loose&&opening>.92?1:0;
        out=reduced.matches?release:out+Math.sign(release-out)*Math.min(elapsed/540,Math.abs(release-out));
        models?.detail(index,spin.current.yaw,spin.current.pitch,opening,area.clientWidth,area.clientHeight,turntable.offsetWidth,out,free.current.yaw,free.current.pitch);
        if(opening!==goal||out!==release)raf=requestAnimationFrame(render);
        return;
      }
      opening=0;hingeSpeed=0;out=0;
      if(drag.current.id===-1&&velocity.current){
        const decay=Math.exp(-elapsed/175);
        aim.current=wrap(aim.current+velocity.current*175*(1-decay));
        velocity.current*=decay;
        if(Math.abs(velocity.current)<.00065){
          velocity.current=0;aim.current=wrap(Math.round(aim.current));
        }
        setActive(wrap(Math.round(aim.current)));
      }
      if(pos-aim.current>count/2)pos-=count;
      if(aim.current-pos>count/2)pos+=count;
      pos=ease(pos,aim.current);layout=ease(layout,target);x=ease(x,tx);y=ease(y,ty);
      const mix=(a:number,b:number)=>a+(b-a)*layout;
      const gap=Math.min(width*.16,unit*.65);
      const poses=items.map((button,i)=>{
        const d=wrap(i-pos+count/2)-count/2,dist=Math.abs(d),center=Math.exp(-d*d*2.1);
        const ax=mix(d*gap+Math.tanh(d)*unit*.105,d*gap*.82);
        const ay=mix(Math.sin(d*.73)*Math.min(height*.224,Math.max(0,(height-unit*1.06)*.46)),0);
        const yaw=mix(55-35*center,89+Math.tanh(d)*31);
        const tilt=mix(-15+Math.sin(d*.87)*19,-3);
        const roll=mix(-9-10*Math.sin(d*.92),0);
        const zoom=mix(.95+center*.14,.91+.08*center)*Math.max(.62,1-dist*.049);
        const opacity=Math.min(1,(count/2-dist)*2.5);
        const magnet=hover===i&&!velocity.current&&drag.current.id===-1?1:0;
        lift[i]=ease(lift[i],magnet);
        pullX[i]=ease(pullX[i],magnet*Math.tanh((pointerX-ax)/unit)*unit*.12);
        pullY[i]=ease(pullY[i],magnet*Math.tanh((pointerY-ay)/unit)*unit*.1);
        const px=ax+x*unit*.08+pullX[i],py=ay+y*unit*.04+pullY[i]-lift[i]*unit*.05;
        const turn=yaw+x*10-lift[i]*6;
        button.style.visibility=opacity<.02?'hidden':'visible';
        button.style.opacity=String(opacity);
        button.style.zIndex=String(50-Math.round(dist*5));
        button.style.transform='translate3d('+px+'px,'+py+'px,0) perspective(1100px) rotateZ('+roll+'deg) rotateX('+(tilt-y*9)+'deg) rotateY('+turn+'deg) scale('+zoom+')';
        return {x:px,y:py,yaw:turn,pitch:tilt-y*9,roll,zoom,opacity,dist};
      });
      models?.stack(poses,width,height,unit);
      if((velocity.current&&drag.current.id===-1)||moving||pos!==aim.current||layout!==target||x!==tx||y!==ty)raf=requestAnimationFrame(render);
    }
    function wake(){if(!raf){then=performance.now();raf=requestAnimationFrame(render)}}
    redraw.current=wake;
    function resize(){
      width=stage.clientWidth;height=stage.clientHeight;unit=items[0].offsetWidth;wake();
    }
    function move(e:PointerEvent){
      if(e.pointerId===drag.current.id){
        const delta=drag.current.x-e.clientX;
        if(Math.abs(delta)>5)drag.current.moved=true;
        if(drag.current.moved){
          const d=drag.current;
          const v=(d.lastX-e.clientX)/(unit*.53*Math.max(8,e.timeStamp-d.time));
          velocity.current=reduced.matches?0:Math.max(-.013,Math.min(.013,velocity.current*.38+v*.62));
          d.lastX=e.clientX;d.time=e.timeStamp;
          aim.current=wrap(drag.current.start+delta/(unit*.53));
          setActive(wrap(Math.round(aim.current)));
        }
      }else if(e.pointerType==='mouse'&&!reduced.matches){
        const r=stage.getBoundingClientRect();
        pointerX=e.clientX-r.left-width/2;pointerY=e.clientY-r.top-height/2;
        hover=items.indexOf(e.target as HTMLButtonElement);
        tx=.5-(e.clientX-r.left)/width;ty=.5-(e.clientY-r.top)/height;
      }
      wake();
    }
    function reset(){tx=ty=0;wake()}
    const observer=new ResizeObserver(resize);
    observer.observe(stage);
    observer.observe(area);
    observer.observe(turntable);
    stage.addEventListener('pointerover',highlight);
    stage.addEventListener('pointerleave',highlight);
    panel.addEventListener('close',wake);
    const mutation=new MutationObserver(wake);
    mutation.observe(stage,{attributes:true});
    mutation.observe(panel,{attributes:true});
    mutation.observe(area,{attributes:true});
    mutation.observe(turntable,{attributes:true});
    stage.addEventListener('pointermove',move);
    stage.addEventListener('pointerleave',reset);
    stage.addEventListener('lostpointercapture',wake);
    resize();
    return ()=>{
      redraw.current=()=>{};hit.current=undefined;
      cancelled=true;proximity.disconnect();models?.dispose();
      stage.removeEventListener('pointerover',highlight);
      stage.removeEventListener('pointerleave',highlight);
      panel.removeEventListener('close',wake);
      observer.disconnect();mutation.disconnect();cancelAnimationFrame(raf);
      stage.removeEventListener('pointermove',move);
      stage.removeEventListener('pointerleave',reset);
      stage.removeEventListener('lostpointercapture',wake);
    };
  },[]);

  return <section id="projects" aria-label="Projects" onKeyDown={e=>{
    if(viewer.current?.open)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();step(e.key==='ArrowRight'?1:-1);
    }
  }}>
    <div className="archive-top archive-heading">
      <h2>Project</h2>
      <div className="archive-tabs" role="group" aria-label="Project layout">
        <button aria-pressed={!shelf} onClick={()=>setShelf(false)}>Wave</button>
        <button aria-pressed={shelf} onClick={()=>setShelf(true)}>Shelf</button>
      </div>
    </div>
    <div ref={field} className="case-field" data-active={active} data-layout={shelf?'shelf':'wave'}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return;
        velocity.current=0;
        drag.current={x:e.clientX,lastX:e.clientX,time:e.timeStamp,start:aim.current,moved:false,id:e.pointerId};
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onLostPointerCapture={e=>{
        if(e.pointerId!==drag.current.id)return;
        drag.current.id=-1;
        if(!velocity.current||e.timeStamp-drag.current.time>85)choose(aim.current);
        else redraw.current();
      }}>
      {projects.map((project,i)=><button className="case-slot" key={project.repo}
        aria-label={'Inspect '+project.name} aria-current={active===i?'true':undefined}
        onClick={e=>{if(!drag.current.moved||e.detail===0)inspect(i)}}>
        <Case i={i}/>
      </button>)}
    </div>
    <div className="archive-ticks" role="group" aria-label="Select a project">
      {projects.map((project,i)=><button key={project.repo} aria-pressed={active===i}
        aria-label={'Select '+project.name} title={project.name} onClick={()=>choose(i)}>{number(i)}</button>)}
    </div>
    <div className="archive-summary">
      <div aria-live="polite">
        <div className="catalog-line">{number(active)} / {number(count-1)} <span>{p.type}</span></div>
        <h3><button onClick={()=>inspect(active)}><span className="project-title" key={p.repo}>{p.name}</span></button></h3>
      </div>
      <div className="archive-info"><p>{p.info}</p>
        <a href={url(active)} target="_blank" rel="noreferrer">View on GitHub <ArrowUpRight size={16}/></a>
      </div>
    </div>
    <dialog ref={viewer} onClose={()=>{setLid(false);setRemoved(false)}} className="archive-view" aria-label={p.name} onKeyDown={e=>{
      if(removed&&['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();
        free.current.yaw+=(e.key==='ArrowRight'?15:e.key==='ArrowLeft'?-15:0);
        free.current.pitch+=(e.key==='ArrowDown'?15:e.key==='ArrowUp'?-15:0);
        redraw.current();return;
      }
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){step(e.key==='ArrowRight'?1:-1);setLid(false)}
    }}>
      <div className="archive-top">
        <button onClick={()=>viewer.current!.close()}><ArrowLeft size={19}/>Back</button>
      </div>
      <div role="button" tabIndex={0}
        aria-label={removed?'Return disc':lid?'Remove disc. Press C to close the lid.':'Open lid'}
        onKeyDown={e=>{
          if(e.key==='Enter'||e.key===' '){
            e.preventDefault();
            if(!e.repeat){if(lid)toggleDisc();else setLid(true)}
          }else if(e.key.toLowerCase()==='c'&&!removed)setLid(false);
        }}
        className={'case-inspect'+(lid?' opened':'')+(removed?' detached':'')}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          Object.assign(spin.current,{x:e.clientX,y:e.clientY,id:e.pointerId,moved:false});
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          const s=spin.current;
          if(e.pointerId!==s.id)return;
          const dx=e.clientX-s.x,dy=e.clientY-s.y;
          if(!s.moved&&Math.hypot(dx,dy)<4)return;
          s.moved=true;
          const pose=removed?free.current:s;
          pose.yaw+=dx*.6;pose.pitch-=dy*.5;
          if(!removed)pose.pitch=Math.max(-70,Math.min(70,pose.pitch));
          redraw.current();
          s.x=e.clientX;s.y=e.clientY;
          rotor.current!.style.transform='rotateX('+pose.pitch+'deg) rotateY('+pose.yaw+'deg)';
        }}
        onPointerUp={e=>{
          if(e.pointerId===spin.current.id&&!spin.current.moved){
            if(removed||(lid&&(hit.current?.(active,e.clientX,e.clientY)??true)))toggleDisc();
            else setLid(!lid);
          }
          spin.current.id=-1;
        }} onPointerCancel={()=>spin.current.id=-1}>
        <div ref={rotor} className="case-rotation"><Case i={active}/></div>
      </div>
      <div className="view-info"><div className="catalog-line">{p.tools}</div>
        <h2 className="project-title" key={p.repo}>{p.name}</h2><p>{p.info}</p>
        <a href={url(active)} target="_blank" rel="noreferrer">View on GitHub <ArrowUpRight size={17}/></a>
      </div>
    </dialog>
  </section>
}




