import {ChatMark,useContactEffects} from './ContactEffects';
import {Mountains,ProfileDetails} from './ProfileDetails';
import Projects from './Projects';
import Posts from './Posts';
import ContactForm from './ContactForm';
import {useInkMotion} from './components/useInkMotion';
import {HangingBulb,ScrambleName} from './components/HomeEffects';
import {useEffect, useState} from 'react';
import {ArrowUp,ArrowUpRight,Github,Linkedin,Instagram,Youtube,Menu,X,Mail,Copy,Check} from 'lucide-react';
import ProfileBadge from './components/ProfileBadge';

const links = [['Home','home'],['About Me','about'],['Posts','posts'],['Projects','projects'],['Contact Me','contact']];
const email='navindu.subasinghe@gmail.com';

function Socials(){
  return <div className="socials">
    <a aria-label="GitHub" href="https://github.com/NaviyaGaming"><Github/></a>
    <a aria-label="LinkedIn" href="https://www.linkedin.com/in/navindu-subasinghe/"><Linkedin/></a>
    <a aria-label="Instagram" href="https://www.instagram.com/navindu_vishvanath/"><Instagram/></a>
    <a aria-label="YouTube" href="https://www.youtube.com/@the-traitor-s"><Youtube/></a>
  </div>
}
export default function App(){
  const ink=useInkMotion();
  const contact=useContactEffects();

  const [dark,setDark]=useState(false);
  const [menu,setMenu]=useState(false);
  const [active,setActive]=useState('home');
  const [copied,setCopied]=useState(false);
  useEffect(()=>{
    function update(){
      const current=links.filter(([,id])=>document.getElementById(id)!.getBoundingClientRect().top<=innerHeight*.4);
      setActive(innerHeight+scrollY>=document.documentElement.scrollHeight-5?'contact':current.at(-1)?.[1]||'home');
    }
    function close(e:KeyboardEvent){if(e.key==='Escape')setMenu(false)}
    // Resolve section links after React has mounted the page.
    const initial=location.hash.slice(1);
    if(links.some(([,id])=>id===initial)){
      document.getElementById(initial)?.scrollIntoView({behavior:'instant'});
    }
    update(); window.addEventListener('scroll',update,{passive:true});window.addEventListener('keydown',close);
    return ()=>{window.removeEventListener('scroll',update);window.removeEventListener('keydown',close)}
  },[]);
  async function copy(){
    try{await navigator.clipboard.writeText(email);setCopied(true);setTimeout(()=>setCopied(false),2000)}
    catch{location.href='mailto:'+email}
  }
  return <div className={dark?'site night':'site'}>
    <header><div className="wrap bar">
      <button className="toggle" aria-expanded={menu} aria-label="Toggle navigation" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      <nav className={menu?'open':''}>{links.map(([name,id])=><a key={id} href={'#'+id} aria-current={active===id?'location':undefined} onClick={()=>setMenu(false)}>{name}{id==='contact'&&<ArrowUpRight size={17}/>}</a>)}</nav>
    </div></header>
    <main>
      <section id="home" className="wrap hero">
        <HangingBulb dark={dark} toggle={()=>setDark(v=>!v)}/>
        <div className="intro">
          <div className="hello">Hi, I’m <svg viewBox="0 0 50 46" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"><path d="M6 24L12 4M18 30L36 12M24 41L46 36"/></svg></div>
          <ScrambleName/>
        </div>
        <div className="figure"><ProfileBadge/></div>
      </section>
      <section id="about" className="stripe" aria-labelledby="bio-title">
        <Mountains/>
        <div className="about">
          <svg className="bio-ink" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="bio-glass" x1="0" y1="0" x2=".75" y2="1">
                <stop stopColor="var(--glass-top)" stopOpacity=".78"/>
                <stop offset=".55" stopColor="var(--glass-middle)" stopOpacity=".57"/>
                <stop offset="1" stopColor="var(--glass-top)" stopOpacity=".73"/>
              </linearGradient>
            </defs>
            <path ref={ink} fill="url(#bio-glass)" stroke="var(--glass-edge)" strokeWidth="1.4"
              vectorEffect="non-scaling-stroke"
              d="M500 28 C690 40 862 -12 946 51 C1000 95 956 190 976 292 C995 408 996 506 916 528 C794 564 675 519 466 539 C302 553 130 558 62 510 C2 464 44 356 25 273 C4 166 5 68 92 35 C195 3 319 16 500 28Z"/>
          </svg>
          <h2 id="bio-title">About Me</h2>
          <ProfileDetails>
          <p>I'm Navindu Vishvanath, a Computer Science undergraduate at KDU. I am passionate about technology and plan to specialize in Artificial Intelligence and Cybersecurity after my degree.</p>
          <p>I enjoy solving complex problems and continuously learning new technologies to expand my skill set.</p>
          <p>Beyond academics, I work as a graphic designer and am an active scout who enjoys hiking. These pursuits have shaped my discipline, teamwork and spirit of exploration.</p>
          </ProfileDetails>
        </div>
      </section>
      <Posts/>
      <Projects/>
      <section id="contact" ref={contact} className="wrap block">
        <div className="contact-light" aria-hidden="true"/>
        <div className="contact-intro">
        <h2><a className="whatsapp-link" href="https://wa.me/94755389813?s=t" target="_blank" rel="noopener noreferrer"
          aria-label="Let’s build something. Chat on WhatsApp (opens in a new tab)">
          <span className="chat-title">Let’s build something.</span><ChatMark/>
        </a></h2>
        <p>Have a project in mind or a question about my work?</p>
        <div className="email"><a href={'mailto:'+email}><Mail/>{email}</a><button onClick={copy} aria-label="Copy email address">{copied?<Check/>:<Copy/>}</button><span aria-live="polite">{copied?'Copied':''}</span></div>
        <Socials/>
        </div>
        <ContactForm/>
      </section>
    </main>
    <footer className="wrap"><span>© {new Date().getFullYear()} Navindu Vishvanath</span><a href="#home">Back to top <ArrowUp size={16}/></a></footer>
  </div>
}


