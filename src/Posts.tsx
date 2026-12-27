import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { PostArt, hasArt } from './PostArt';
import './posts.css';

const linkedin=(id:string)=>({url:'https://www.linkedin.com/feed/update/urn:li:activity:'+id+'/',source:'LinkedIn'});
const number=(n:number)=>String(n).padStart(2,'0');
const instagram='https://www.instagram.com/navindu_vishvanath/p/';
const curated = [
  {year:'2026',category:'Robotics',name:'Award Delivery Robot',title:'A first-year hardware project at KDU',body:'Our team built a robot that recognises the chief guest, approaches them and lifts a tray of certificates. The hardest part was balancing the tray so the servos could lift it. A Raspberry Pi handles vision while an ESP32 drives the motors.',photo:'award-robot',...linkedin('7542493763055665153')},
  {year:'2026',category:'Science',name:'Life in Space',title:'Exploring NASA data with araCreate',body:'What happens to the human body in space? On 29 November I joined Keerthana G.’s online workshop at araCreate Academy to explore that question using NASA data.',photo:'space',...linkedin('7536428381450665985')},
  {year:'2026',category:'Gaming',name:'RESPAWN 2.0',title:'Coordinating Mortal Kombat at KDU',body:'I coordinated the Mortal Kombat event at RESPAWN 2.0, organised by the IEEE Computer Society of KDU. Running the competition gave me a chance to practise leading a team and communicating with the organisers.',photo:'respawn',...linkedin('7521872715197087744')},
  {year:'2026',category:'AI',name:'TensorForge 2.0',title:'Team Hydra at the MLOps buildathon',body:'I led Team Hydra at KDU’s inter-university AI engineering and MLOps buildathon. We placed 14th in the quiz and 11th in the MVP development round, earning an Outstanding Performance Certificate.',photo:'tensor',...linkedin('7520728312818606080')},
  {year:'2026', category:'Tech', name:'Build with AI', title:'Buildathon & Workshop at KDU', body:'I explored AI agents and put Google Cloud tools to work at a hands-on workshop and buildathon at KDU.', photo:'build', ...linkedin('7494253785817550848')},
  {year:'2023', category:'Aviation', name:'Aerotech ’23', title:'Empowering young minds to soar high', body:'A look back at the aviation programme organised by the Aeronautical Society of Bandaranayake College.', photo:'aero', url:'https://www.facebook.com/BCaviation/', source:'Facebook'},
  {year:'2023', category:'Awards', name:'Felicitation Ceremony', title:'Clubs & Societies Felicitation Ceremony', body:'Our Aeronautical Society received a B Grade at the Clubs and Societies Felicitation Ceremony.', photo:'scout', url:'https://royalcollege.lk/clubs-societies-felicitation-ceremony/', source:'Royal College'},
  {year:'2026', category:'Learning', name:'Web Development', title:'Sololearn certification', body:'I earned my Web Development certificate from Sololearn. Next up is putting those skills to work on the web.', photo:'study', ...linkedin('7502239727866159104')},
  {year:'2026', category:'Photography', name:'In uniform', title:'November 27 · Portraits', body:'A portrait from my November photo carousel.', photo:'ig0', url:instagram+'DgRbheziBRS/', source:'Instagram'},
  {year:'2026', category:'Development', name:'My portfolio', title:'Behind the scenes with vanilla JavaScript', body:'For my university portfolio, I built the theme switch physics, text scramble and 3D effects using HTML, CSS and JavaScript. I shared a walkthrough on LinkedIn.', photo:'code', ...linkedin('7498916008280260608')},
  {year:'2025', category:'Hiking', name:'On the ridge', title:'August 15 · Mountain trails', body:'A narrow path through the grass, with the ridge stretching out ahead.', photo:'ig3', url:instagram+'DNZtImTBeaG/', source:'Instagram'},
  {year:'2026', category:'Hiking', name:'Waterfall trail', title:'February 14 · In the forest', body:'A waterfall framed by trees and a rocky hillside.', photo:'ig1', url:instagram+'DUw5nRlgYQP/', source:'Instagram'},
  {year:'2025', category:'Hiking', name:'No internet', title:'November 24 · Above the valley', body:'An offline moment overlooking the mountains.', photo:'ig2', url:instagram+'DRdv9GACPaY/', source:'Instagram'},
  {year:'2026',category:'Learning',name:'Intro to HTML',title:'SkillUp by Simplilearn',body:'I completed Introduction to HTML through Simplilearn’s SkillUp programme. This was one of my first steps into building pages for the web.',photo:'html',...linkedin('7488203581632708608')},
  {year:'2026',category:'Programming',name:'Python Basics',title:'University of Moratuwa',body:'I completed Python for Beginners on the University of Moratuwa’s open learning platform as part of its Trainee Full Stack Developer programme.',photo:'python',...linkedin('7472623658172227584')},
  {year:'2026',category:'Learning',name:'Web Design',title:'University of Moratuwa',body:'I completed Web Design for Beginners, an open online course from the University of Moratuwa.',photo:'design',...linkedin('7472623269171404800')}
];

// Opening positions are fractions of the visible stage.
const layout = [
  [-.36,-.012,.62], [-.052,-.278,.42], [.248,.288,.415], [-.25,.316,.38],
  [.36,.01,.57], [.066,.345,.40], [-.233,-.285,.39], [.441,-.256,.22],
  [-.098,.26,.39], [.29,-.264,.315], [-.43,.302,.29], [.132,-.24,.335],
  [.427,.34,.29], [-.206,.025,.23], [-.426,-.334,.30], [.21,-.042,.235]
];
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

function MovingPrint({photo,active}:{photo:string;active:boolean}){
  if(photo.startsWith('feed-'))return <div className="code-cover">in</div>
  if(photo==='award-robot')return <div className="moving-print robot-print" aria-hidden="true">
    <img decoding="async" loading="lazy" src="/site/award-robot-team.jpg" alt=""/>
  </div>
  if(hasArt(photo))return <PostArt subject={photo}/>
  if(photo==='code')return <div className="moving-print portfolio-print" aria-hidden="true">
    <img decoding="async" loading="lazy" src="/site/portfolio-home.png" alt=""/>
  </div>
  return <FilmPrint photo={photo} active={active}/>
}

function FilmPrint({photo,active}:{photo:string;active:boolean}){
  const film=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    const video=film.current!;
    const small=matchMedia('(max-width:760px)');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let inView=false;
    function update(){
      if((navigator as Navigator & {connection?:{saveData:boolean}}).connection?.saveData||!active||!inView||document.hidden||reduced.matches){
        video.pause();
        return;
      }
      if(!video.hasAttribute('src'))video.src='/site/films/'+photo+'.webm';
      video.play().catch(()=>{}); // Keep the print visible if autoplay is blocked.
    }
    const observer=new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting&&(!small.matches||entry.intersectionRatio>=.55);
      update();
    },{threshold:[0,.55]});
    observer.observe(video);
    reduced.addEventListener('change',update);
    document.addEventListener('visibilitychange',update);
    return ()=>{
      observer.disconnect();
      reduced.removeEventListener('change',update);
      document.removeEventListener('visibilitychange',update);
      video.pause();
    };
  },[active,photo]);
  return <div className="moving-print" aria-hidden="true">
    {photo==='study'
      ? <div className="code-cover">〈/〉</div>
      : <img decoding="async" loading="lazy" src={'/site/'+photo+'.jpg'} alt=""/>}
    <video ref={film} muted playsInline loop preload="none" disablePictureInPicture
      onPlaying={e=>e.currentTarget.classList.add('playing')}
      onError={e=>e.currentTarget.classList.remove('playing')}/>
  </div>
}

type Post=typeof curated[number];
const groups=[
  ['award-robot','award-robot.jpg','robot-plan.png'],
  ['ig1','ig2','ig3'],['ig0','portrait.jpg'],['aero','scout'],
  ['code','study','html','design','python'],['tensor','build','space','respawn']
];
function galleryFor(photo:string){
  const related=groups.find(items=>items.includes(photo))||[];
  return [photo,...related.filter(item=>item!==photo)];
}
function useFeed(reading:boolean){
  const [posts,setPosts]=useState(curated);
  useEffect(()=>{
    if(reading)return;
    const controller=new AbortController();
    let pending=false;
    async function update(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const res=await fetch('/api/linkedin',{signal:controller.signal});
        if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))return;
        const data=await res.json();
        if(!Array.isArray(data))return;
        const latest:Post[]=data.filter(p=>/^urn:li:(share|ugcPost):\d+$/.test(p?.id)&&typeof p.text==='string'&&/^\d{4}$/.test(p.year))
          .slice(0,12).map(p=>({
            year:p.year,category:'LinkedIn',body:p.text,name:p.text.slice(0,30)+(p.text.length>30?'…':''),
            title:'New on LinkedIn',source:'LinkedIn',photo:'feed-'+p.id,url:'https://www.linkedin.com/feed/update/'+p.id+'/'
          }));
        if(!controller.signal.aborted)setPosts(old=>old.length===curated.length+latest.length&&latest.every((p,i)=>old[i].photo===p.photo&&old[i].body===p.body)?old:[...latest,...curated]);
      }catch{/* Curated posts are always available offline. */}
      finally{pending=false}
    }
    update();
    const timer=setInterval(update,900000);
    return ()=>{controller.abort();clearInterval(timer)};
  },[reading]);
  return posts;
}

function Paper({index,active,p}:{index:number;active:boolean;p:Post}){
  return <span className={'ticket receipt '+p.photo}>
    <span>NV / {number(index+1)} <time>{p.year}</time></span>
    <b>{p.name}</b>
    <MovingPrint key={p.photo} photo={p.photo} active={active}/>
    <em>{p.title}</em>
    <span>{p.category}<ArrowUpRight size={18}/></span><i/>
  </span>
}

export default function Posts(){
  const section=useRef<HTMLElement>(null);
  const reel=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const [reading,setReading]=useState(false);
  const posts=useFeed(reading);
  const [slide,setSlide]=useState<number|null>(null);
  const touch=useRef(0);
  const selected=posts[index]||posts[0];
  const gallery=galleryFor(selected.photo);
  const frame=gallery[slide??0];
  const caption=curated.find(post=>post.photo===frame)?.name??({
    'portrait.jpg':'Portrait','award-robot.jpg':'Robot build','robot-plan.png':'Project diagram'
  } as Record<string,string>)[frame]??selected.name;
  const next=(index+1)%posts.length;
  function step(delta:number){if(slide!==null){setSlide((slide+delta+gallery.length)%gallery.length);return}setIndex(i=>(i+delta+posts.length)%posts.length)}

  useEffect(()=>{
    const root=section.current!, field=reel.current!, stage=field.parentElement!;
    const heading=stage.querySelector<HTMLElement>('.post-intro')!;
    const cards=Array.from(field.querySelectorAll('button'));
    const motion=matchMedia('(min-width:761px) and (min-height:521px) and (prefers-reduced-motion:no-preference)');
    let frame=0,last=0,clock=0,width=0,height=0,top=0;
    let x=0,y=0,mx=0,my=0,progress=0,target=0,visible=false;
    let extra=0,entry=0,pinned=false;
    const lanes=4, groups=Math.ceil(cards.length/lanes);
    function draw(now:number){
      frame=0;
      if(!visible||!motion.matches||dialog.current?.open||document.hidden)return;
      const dt=Math.min(50,now-last);
      last=now;
      clock+=dt*.00036;
      const smooth=1-Math.exp(-dt/155);
      x=mix(x,mx,smooth);y=mix(y,my,smooth);
      progress=mix(progress,target,1-Math.exp(-dt/105));
      const enter=entry?1:clamp(Math.abs(progress)*5);
      if(!entry&&enter===1)entry=Math.sign(progress)*.2;
      const travel=entry?(progress-entry)/.8*groups:0;
      const speed=Math.tanh((target-progress)*14);
      heading.style.opacity=String(clamp(1-enter*1.6));
      heading.style.transform='translate(-50%,-50%) scale('+(1+enter*.22)+')';
      cards.forEach((card,i)=>{
        const [startX,startY,startScale]=layout[i%layout.length];
        const group=Math.floor(i/lanes),lane=i%lanes-1.5;
        // Recycle a sheet only when it has faded past the camera.
        const distance=travel-group;
        const z=distance-groups*Math.ceil((distance-.82)/groups);
        const depth=1/(1-Math.min(.8,z)*.72);
        const scale=mix(startScale,.66*depth,enter);
        const swing=Math.sin(clock+i*2.4);
        const side=lane*.224+Math.sin(group*2+lane)*.02;
        const rise=((i+group)%2?-.135:.135)+lane*.026;
        const dx=mix(startX,side*Math.pow(depth,.76),enter)+scale*(x*mix(.092,.17,enter)+swing*.022);
        const dy=mix(startY,rise*Math.pow(depth,.76),enter)+scale*(y*mix(.075,.15,enter)+Math.cos(clock*.83+i)*.04);
        const alpha=mix(i<layout.length?1:0,clamp((.82-z)*3.6)*clamp((z+groups-.82)*1.3)*Math.min(1,.24+.94*depth),enter);
        card.style.opacity=String(alpha);
        card.style.zIndex=String(Math.round(scale*100));
        if(card.tabIndex!==(alpha<.25?-1:0))card.tabIndex=alpha<.25?-1:0;
        card.style.pointerEvents=alpha<.25?'none':'';
        card.style.transform='translate3d('+dx*width+'px,'+dy*height+'px,0) perspective(950px) rotateX('+
          (speed*36-y*9)+'deg) rotateY('+(x*13-dx*10)+'deg) rotateZ('+(swing*2.4+speed*lane*7)+'deg) scale('+scale+')';
      });
      frame=requestAnimationFrame(draw);
    }
    function resume(){
      if(!frame){last=performance.now();frame=requestAnimationFrame(draw)}
    }
    function update(){
      const bounds=root.getBoundingClientRect();
      top=stage.getBoundingClientRect().top;
      height=stage.offsetHeight;width=stage.offsetWidth;
      visible=bounds.top<innerHeight&&bounds.bottom>0;
      pinned=bounds.top<=1&&bounds.bottom>=height-1;
      if(!visible||!motion.matches||bounds.top>=-1){
        extra=0;entry=0;progress=0;
      }
      target=clamp(-bounds.top/Math.max(1,bounds.height-height))+extra;
      if(!frame||Math.abs(target-progress)>.25)progress=target;
      root.toggleAttribute('data-dark-nav',bounds.top<=44&&bounds.bottom>44);
      root.toggleAttribute("data-in-view",visible);
      if(!motion.matches){
        cards.forEach(c=>{c.removeAttribute('style');c.tabIndex=0});
        heading.removeAttribute('style');
      }else if(visible)resume();
    }
    function wheel(e:WheelEvent){
      // Leave the page edges and navigation available for normal scrolling.
      if(!motion.matches||!pinned||dialog.current?.open||e.ctrlKey||e.metaKey||
        e.clientX<width*.05||e.clientX>width*.95||e.clientY<82||e.clientY>height-45)return;
      if(!e.deltaY||!e.cancelable)return;
      e.preventDefault();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
      const delta=Math.max(-.23,Math.min(.23,pixels/(height*3.05)));
      extra+=delta;
      target+=delta;
    }
    function track(e:PointerEvent){
      if(!visible||e.pointerType!=='mouse'||dialog.current?.open)return;
      mx=.5-clamp(e.clientX/width);my=.5-clamp((e.clientY-top)/height);
    }
    function reset(){mx=my=0}
    const panel=dialog.current!;
    update();
    panel.addEventListener('close',resume);
    stage.addEventListener('wheel',wheel,{passive:false});
    motion.addEventListener('change',update);
    document.addEventListener('visibilitychange',update);
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    window.addEventListener('pointermove',track,{passive:true});
    document.documentElement.addEventListener('pointerleave',reset);
    return ()=>{
      cancelAnimationFrame(frame);
      panel.removeEventListener('close',resume);
      stage.removeEventListener('wheel',wheel);
      motion.removeEventListener('change',update);
      document.removeEventListener('visibilitychange',update);
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',update);
      window.removeEventListener('pointermove',track);
      document.documentElement.removeEventListener('pointerleave',reset);
    };
  },[posts]);
  return <section id="posts" ref={section} aria-labelledby="posts-heading">
    <div className="post-stage">
      <div className="post-intro"><h2 id="posts-heading">Posts &amp; <br/>Highlights</h2></div>
      <div className="receipt-reel" ref={reel}>
        {posts.map((p,i)=><button key={p.photo} className="sheet" aria-label={'Open '+p.name}
          onClick={e=>{
            const panel=dialog.current!,r=e.currentTarget.getBoundingClientRect();
            panel.style.setProperty('--from-x',r.left+r.width/2-innerWidth/2+'px');
            panel.style.setProperty('--from-y',r.top+r.height/2-innerHeight/2+'px');
            setIndex(i);setReading(true);panel.showModal();
          }}><Paper p={p} index={i} active={!reading}/></button>)}
      </div>
    </div>
    <dialog ref={dialog} aria-labelledby="receipt-title" onCancel={e=>{if(slide!==null){e.preventDefault();setSlide(null)}}} onClose={()=>{setReading(false);setSlide(null)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}
      onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}}>
      {slide!==null?<div className="gallery-view">
        <button className="close-paper" autoFocus onClick={()=>setSlide(null)}>← Back to post</button>
        <figure key={frame} data-ready={frame.includes('.')?'loading':'true'} className={frame} onTouchStart={e=>touch.current=e.touches[0].clientX}
          onTouchEnd={e=>{const dx=touch.current-e.changedTouches[0].clientX;if(Math.abs(dx)>48)step(Math.sign(dx))}}>
          {frame.includes('.')?<img decoding="async" src={'/site/'+frame} alt={caption} onLoad={e=>e.currentTarget.parentElement!.dataset.ready='true'} onError={e=>e.currentTarget.parentElement!.dataset.ready='error'}/>:<MovingPrint photo={frame} active={false}/>}
        </figure>
        <h3 id="receipt-title" aria-live="polite">{slide>0&&!frame.includes('.')?'Related highlight · ':''}{caption}</h3>
        <div className="paper-controls">
          <button aria-label="Previous image" onClick={()=>step(-1)}>←</button>
          {number(slide+1)} / {number(gallery.length)}
          <button aria-label="Next image" onClick={()=>step(1)}>→</button>
        </div>
      </div>:<>
      <button className="close-paper" onClick={()=>dialog.current!.close()}><X size={17}/> Close</button>
      <article aria-live="polite">
        <div className="paper-copy">
          <time>{selected.category} / {selected.year}</time>
          <h3 id="receipt-title">{selected.name}</h3><p>{selected.body}</p>
          <a href={selected.url} target="_blank" rel="noreferrer">View on {selected.source} <ArrowUpRight size={18}/></a>
        </div>
        {gallery.length>1?<button className="chosen gallery-trigger" key={index} onClick={()=>setSlide(0)}>
          <Paper p={selected} index={index} active={reading}/><strong>View gallery · {gallery.length} ↗</strong>
        </button>:<div className="chosen"><Paper p={selected} index={index} active={reading}/></div>}
        <button className="next-paper" aria-label={'Next post, '+posts[next].name} onClick={()=>step(1)}><Paper p={posts[next]} index={next} active={reading}/></button>
      </article>
      <div className="paper-controls">
        <button aria-label="Previous post" onClick={()=>step(-1)}>←</button>
        {number(index+1)} / {number(posts.length)}
        <button aria-label="Next post" onClick={()=>step(1)}>→</button>
      </div>
      </>}
    </dialog>
  </section>
}
