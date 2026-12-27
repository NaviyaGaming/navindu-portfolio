import {useEffect,useRef} from 'react';

const fragment=`#version 300 es
precision highp float;
uniform vec2 size, cursor, tail;
uniform float time, force;
out vec4 color;

float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float ridge(float x,float k){
  float d=sin(x);
  return exp(-k*d*d);
}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  vec2 aspect=size/min(size.x,size.y);
  vec2 p=(uv-.5)*aspect;
  vec2 delta=(cursor-uv)*aspect;
  float nearMouse=force*exp(-dot(delta,delta)*12.);
  // The surface stretches into the wake left by the pointer.
  p-=nearMouse*(.82*delta+.45*(cursor-tail)*aspect);
  float t=time*.22;
  vec2 warp=vec2(noise(p*2.9+t*.37),noise(p*3.2-t*.28+12.));
  vec2 q=p+.24*(warp-.5);
  q+=.038*vec2(sin(q.y*13.+t),cos(q.x*11.-t));
  float grain=noise(q*16.+t*.24);
  float flow=length(q*vec2(.76,1.12))*32.+noise(q*4.-t*.14)*5.+grain*.42;
  float crossFlow=dot(q,vec2(14.,-9.))+noise(q*3.+t*.16)*6.;
  // Layer the rounded cords, fine veins and broad folds into one height field.
  float h=.036*noise(q*5.+t*.12)+.013*ridge(flow,3.5)
    +.004*ridge(flow*2.1+grain,8.)+.011*ridge(crossFlow,6.)
    +.0008*ridge(flow*3.+grain,3.)+.00018*noise(q*78.);
  h+=nearMouse*.055;
  vec3 n=normalize(vec3(-dFdx(h)*min(size.x,size.y),-dFdy(h)*min(size.x,size.y),1.));
  vec3 r=reflect(vec3(0,0,-1),n);
  float strip=exp(-abs(r.y-.72+.18*r.x)*12.);
  float blue=exp(-abs(r.x+.75-.28*r.y)*9.);
  float sheen=pow(max(0.,dot(n,normalize(vec3(-.36,.52,1.)))),14.);
  float light=pow(max(0.,dot(n,normalize(vec3(delta*4.,1.)))),24.)*nearMouse;
  vec3 c=vec3(.012,.018,.032)+vec3(.075,.105,.15)*sheen+
    vec3(.8,.89,1.)*strip*(.21+.59*grain)+vec3(.12,.32,.68)*blue*.65+
    vec3(.52,.76,1.)*light;
  color=vec4(c,1.);
}`;

export default function LiquidSurface(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const gl=canvas.getContext('webgl2',{antialias:false});
    if(!gl)return;
    const program=gl.createProgram()!;
    function attach(type:number,source:string){
      const shader=gl!.createShader(type)!;
      gl!.shaderSource(shader,source);
      gl!.compileShader(shader);
      gl!.attachShader(program,shader);
      gl!.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return}
    const loc=(key:string)=>gl.getUniformLocation(program,key);
    const size=loc('size'),mouse=loc('cursor'),trail=loc('tail'),time=loc('time'),power=loc('force');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let x=.5,y=.5,tx=x,ty=y,a=x,b=y,strength=0,active=false,visible=false,frame=0,last=0;
    function move(e:PointerEvent){
      const bounds=canvas.getBoundingClientRect();
      tx=(e.clientX-bounds.left)/bounds.width;
      ty=1-(e.clientY-bounds.top)/bounds.height;
      active=tx>=0&&tx<=1&&ty>=0&&ty<=1;
    }
    function leave(){active=false}
    function draw(now:number){
      if(!gl)return;
      const still=reduce.matches;
      if(!still)frame=requestAnimationFrame(draw);
      if(!still&&now-last<32)return;
      last=now;
      x+=(tx-x)*.32;y+=(ty-y)*.32;
      a+=(x-a)*.14;b+=(y-b)*.14;
      strength+=((active?1:0)-strength)*.16;
      gl.useProgram(program);
      gl.uniform2f(size,canvas.width,canvas.height);
      gl.uniform2f(mouse,x,y);gl.uniform2f(trail,a,b);
      gl.uniform1f(power,still?0:strength);
      gl.uniform1f(time,now/1000);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    function sync(){
      cancelAnimationFrame(frame);
      if(!visible||!gl)return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const scale=Math.min(devicePixelRatio,1.5,Math.sqrt(1250000/(w*h)));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      gl.viewport(0,0,canvas.width,canvas.height);
      frame=requestAnimationFrame(draw);
    }
    const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    const resize=new ResizeObserver(sync);
    view.observe(canvas);resize.observe(canvas);
    reduce.addEventListener('change',sync);
    window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('blur',leave);
    document.addEventListener('pointerleave',leave);
    window.addEventListener('scroll',leave,{passive:true});
    return ()=>{
      view.disconnect();resize.disconnect();cancelAnimationFrame(frame);
      reduce.removeEventListener('change',sync);
      window.removeEventListener('pointermove',move);
      window.removeEventListener('blur',leave);
      document.removeEventListener('pointerleave',leave);
      window.removeEventListener('scroll',leave);
      gl.deleteProgram(program);
    };
  },[]);
  return <canvas ref={ref} className="liquid-surface" aria-hidden="true"/>;
}
