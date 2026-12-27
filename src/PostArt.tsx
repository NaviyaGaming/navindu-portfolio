import { Gamepad2, MousePointer2 } from 'lucide-react';

const subjects=['space','respawn','tensor','html','python','design'] as const;
type Subject=typeof subjects[number];
export function hasArt(name:string):name is Subject{
  return subjects.some(subject=>name===subject);
}

function Illustration({subject}:{subject:Subject}){
  switch(subject){
    case 'space':return <>
      {Array.from({length:65},(_,i)=><circle key={i} cx={(71*i+11)%310} cy={(53*i*i+23)%200} r={i%4===0?1.4:.7}/>)}
      <g transform="rotate(-23 155 100)">
        <circle cx="155" cy="100" r="61" fill="#8db8e7"/>
        <path d="M144 40a61 61 0 0 1 0 120Q215 96 144 40" fill="#345075"/>
        <path d="M98 81q52 15 113 0M96 93q65 14 120 0M102 130q48 12 105 0" fill="none" stroke="#dfeaff" strokeWidth="5"/>
        <path d="M97 86a112 20 0 1 0 116 0" stroke="#fff7dc" fill="none" strokeWidth="7"/>
      </g>
      <g className="orbit"><circle cx="155" cy="16" r="6" fill="#ffda8b"/></g>
    </>;
    case 'respawn':return <>
      {Array.from({length:13},(_,i)=><path key={i} d={`M0 ${i*19}l310 -60`} stroke="#ae4869" strokeWidth="2"/>)}
      <g className="bob"><Gamepad2 x="63" y="8" size="184" strokeWidth="1.3" fill="#251727" color="#ffe7b6"/>
      <path d="M92 92h44m-22-22v44" stroke="#ffe7b6" strokeWidth="10" strokeLinecap="round"/>
      <circle cx="180" cy="100" r="8" fill="#ffe7b6"/>
      <circle className="signal" cx="202" cy="81" r="9" fill="#ff638e"/></g>
    </>;
    case 'tensor':return <g transform="translate(155 100)">
      {Array.from({length:18},(_,i)=><g key={i} transform={`rotate(${i*10})`}>
        <ellipse rx="117" ry="42" stroke={i%2?'#8efae0':'#bdabfb'} strokeWidth="1.6" fill="none" className="pulse" style={{animationDelay:(-i/6)+'s'}}/>
      </g>)}
    </g>;
    case 'html':return <>
      <path d="M85 21H225L213 160L155 179L97 160Z" fill="#ef602e"/>
      <path d="M155 32H212L202 152L155 167Z" fill="#ff9552"/>
      <path d="M193 58H117L121 94H189L185 132L155 142L126 132L124 118" stroke="white" fill="none" strokeWidth="14" className="draw-mark"/>
    </>;
    case 'python':return <g fontFamily="monospace" fontWeight="bold">
      <rect x="19" y="25" width="272" height="150" rx="10" fill="#0b1829" stroke="#e2e7f6"/>
      {[36,49,62].map(x=><circle key={x} cx={x} cy="42" r="4"/>)}
      <text x="37" y="88" fontSize="20" fill="#ffdc70">&gt;&gt;&gt; print("Hello!")</text>
      <text x="37" y="119" fontSize="23" fill="#92eac5">Hello!</text>
      <text x="37" y="151" fontSize="20">&gt;&gt;&gt;</text>
      <path className="signal" d="M85 134v20" strokeWidth="10" stroke="white"/>
    </g>;
    case 'design':return <>
      <rect x="46" y="28" width="218" height="143" rx="8" fill="#fff5da"/>
      <path d="M46 51H264M61 71H149M61 82H134M61 94H139" stroke="#122641" strokeWidth="5"/>
      <rect x="60" y="110" width="60" height="19" rx="9" fill="#2051af"/>
      <rect x="164" y="66" width="84" height="85" rx="4" fill="#97c6f6"/>
      <path d="M164 151l35-52 21 28 12-12 16 36Z" fill="#294584"/>
      <circle cx="228" cy="85" r="11" fill="#ffefbd"/>
      <g className="pointer-demo"><MousePointer2 x="96" y="111" size="43" fill="#111b2c" color="white"/></g>
    </>;
  }
}

export function PostArt({subject}:{subject:Subject}){
  return <div className="moving-print" aria-hidden="true">
    <svg className="post-art" viewBox="0 0 310 200" fill="#fff7eb">
      <Illustration subject={subject}/>
    </svg>
  </div>
}
