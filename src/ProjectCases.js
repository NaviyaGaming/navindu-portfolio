import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// A 142 × 125 × 10 mm jewel box. Studio panels are reflected in view space
// so the highlights travel across the moulding as each case turns.
const vertex = `
varying vec3 N, P;
varying vec2 tex;
void main(){
  N=normalMatrix*normal;
  P=(modelViewMatrix*vec4(position,1.)).xyz;
  tex=uv;
  gl_Position=projectionMatrix*vec4(P,1.);
}`;
const studio = `
varying vec3 N, P;
varying vec2 tex;
vec3 reflection(){
  vec3 incidence=normalize(vec3(P.xy*.00048,-1.));
  return reflect(incidence,normalize(N));
}
float band(float x,float edge,float w){
  return 1.-smoothstep(w,w+.018,abs(x-edge));
}
float light(vec3 r){
  float a=dot(r,vec3(.84,.49,.15));
  float b=r.y-.22*r.x;
  return band(a,.54,.09)*.58+band(a,.68,.014)*.84+
    band(b,.78,.03)+band(a,-.72,.1)*.39+band(r.x,-.32,.009)*.55+
    pow(max(0.,r.y),4.)*.47;
}`;
// Radial diffraction follows the viewer and fades across the printed label.
function foil(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:vertex,
    fragmentShader:studio+`
      void main(){
        vec2 p=tex-.5;
        float radius=length(p);
        vec3 r=reflection();
        float angle=atan(p.y,p.x)+1.9*r.x-.96*r.y;
        float grooves=.93+.07*cos(radius*940.);
        vec3 hue=.58+.42*cos(vec3(0.,2.094,4.188)+angle*4.+radius*6.);
        float sweep=pow(abs(cos(angle)),12.)+.42*pow(abs(sin(angle)),25.);
        float strength=(.055+sweep*.38+light(r)*.084)*smoothstep(.105,.14,radius);
        gl_FragColor=vec4(mix(hue,vec3(1.),.18)*grooves,strength);
      }`
  });
}
function plastic(rim){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{rim:{value:rim}},vertexShader:vertex,
    fragmentShader:studio+`
      uniform float rim;
      void main(){
        vec3 r=reflection();
        float f=pow(1.-abs(normalize(N).z),3.);
        float hit=light(r);
        float line=band(r.y-.18*r.x,-.48,.11);
        vec3 col=mix(vec3(.18,.205,.23),vec3(.94,.98,1.),clamp(.58+.9*hit-.63*line+.34*r.y,0.,1.));
        float a=.045+f*.64+hit*.19+rim*(.21+.49*hit+.12*line);
        gl_FragColor=vec4(col,clamp(a,0.,.96));
      }`
  });
}
// Reflect the studio lights and split them into radial bands on the data side.
function silver(){
  return new T.ShaderMaterial({
    vertexShader:vertex,
    fragmentShader:studio+`
      void main(){
        vec2 p=tex-.5;
        float radius=length(p);
        vec3 r=reflection();
        float angle=atan(p.y,p.x)+r.x*1.65+r.y*.78;
        float ray=2.*angle+.38*sin(3.*angle)+radius*.54;
        vec3 hue=.5+.5*cos(vec3(0.,2.094,4.188)+ray*3.9+r.y*4.);
        vec3 metal=vec3(.62,.64,.67)+.2*cos(ray)+.12*sin(3.*ray)+.16*light(r);
        float shine=pow(abs(cos(ray+.2)),9.);
        vec3 color=mix(metal,metal*.57+hue*.66,shine*.85+.1);
        color+=.07*sin(36.*ray)*shine+.017*cos(radius*880.);
        if(radius<.194||radius>.48)color=metal*.83+.18*band(radius,.18,.001);
        gl_FragColor=vec4(color,1.);
      }`
  });
}
function printed(width,height,draw){
  const canvas=document.createElement('canvas');
  const scale=innerWidth<761?.625:1;
  canvas.width=width*scale;canvas.height=height*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  draw(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return new T.MeshBasicMaterial({map});
}
function label(image,i,project){
  return printed(768,768,c=>{
    const u=image.width/3,v=image.height/3;
    c.drawImage(image,i%3*u+2,Math.floor(i/3)*v+2,u-4,v-4,0,0,768,768);
    c.translate(384,384);
    c.fillStyle='#101116';c.strokeStyle='#11121be0';c.lineWidth=31;
    c.beginPath();c.arc(0,0,372,0,Math.PI*2);c.stroke();
    c.strokeStyle='#ffffffb0';c.lineWidth=1;
    for(const radius of [354,379,94,99]){
      c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
    }
    const text=('NV   /   PROJECT ARCHIVE      +      '+project.name+'      /      '+project.tools+
      '      +      COMPACT DISC      /      NV–0'+(i+1)+'      +      ').toUpperCase();
    c.font='bold 13px monospace';c.textAlign='center';c.fillStyle='#f9f7ee';
    for(const letter of text.repeat(2)){
      c.fillText(letter,0,-363);c.rotate(Math.PI/text.length);
    }
  });
}
function spine(i,p){
  return printed(128,1536,c=>{
    c.translate(128,0);c.rotate(Math.PI/2);
    c.fillStyle=p.color;c.fillRect(0,0,1536,128);
    c.fillStyle='#111318';c.font='bold 78px Arial';c.fillText(p.name,60,92,980);
    c.font='bold 55px monospace';c.fillText('NV–0'+(i+1),1260,82);
    for(let j=0;j<24;j++)c.fillRect(1100+j*5,16,j%3+1,96);
  });
}
function makeParts(){
  const segments=innerWidth<761?1:2;
  const box=(w,h,d,r=.32)=>new RoundedBoxGeometry(w,h,d,segments,r);
  const ring=(r,t)=>new T.TorusGeometry(r,t,8,96);
  function cylinder(r,h){
    return new T.CylinderGeometry(r,r,h,96).rotateX(Math.PI/2);
  }
  function pack(parts){
    const result=mergeGeometries(parts.map(([g,x,y,z])=>{
      const shape=g.index?g.toNonIndexed():g;
      return shape.translate(x,y,z);
    }));
    return result;
  }
  const rails=[],lid=[],clips=[],tray=[],rings=[],hub=[];
  for(const k of [-1,1]){
    rails.push([box(142,1.6,9),0,k*61.7,-.4],[box(140,.5,1),0,k*60.25,-3]);
    lid.push([box(126,1.4,4.4),63,k*60.5,-1.6],[box(125,.5,.6),63,k*59,0]);
    rails.push([box(1.45,121,9.4),k*70.2,0,0]);
    lid.push([box(1.6,119,3),63+k*62,0,-1]);
    clips.push([box(13,3,6,1),-54,k*60,1],[box(1.4,14,4),69,k*46,1]);
    tray.push([box(1.3,119,4),6+k*61.8,0,-1.4]);
    for(const j of [-1,1]){
      rings.push([ring(11.1,.55),6+k*45,j*45,-2.3],[ring(9.6,.28),6+k*45,j*45,-2.1]);
      clips.push([box(5.3,8,1.2),6+k*59,j*32,3]);
      lid.push([box(4,9,1),63+k*60,j*32,-1]);
    }
  }
  for(let j=0;j<16;j++){
    const angle=j*Math.PI/8;
    hub.push([box(1.8,4.4,2.6,.6).rotateZ(angle),-Math.sin(angle)*5.85,Math.cos(angle)*5.85,1]);
  }
  // The narrow ridges only need a few facets, even in the case viewer.
  for(let j=0;j<92;j++)tray.push([new T.BoxGeometry(11,.45,.58),-62.9,j*1.26-57,2.75]);
  return {
    rails:pack(rails),lid:pack(lid),clips:pack(clips),tray:pack(tray),rings:pack(rings),hub:pack(hub),
    panel:box(126,121,1,.45),base:box(139,122,1.2),strip:box(12,120,6),
    rear:box(139,121,.75),
    side:new T.PlaneGeometry(8.4,120),disc:new T.CylinderGeometry(60,60,1.2,96,1,true).rotateX(Math.PI/2),
    face:new T.RingGeometry(13.5,59.9,96),collar:new T.RingGeometry(8.2,13.6,64),
    well:ring(60.4,.8),edge:ring(59.7,.34),clearRing:ring(14,.62),inner:ring(8.6,.38),
    button:cylinder(4.3,1.6),center:cylinder(13.6,1.4),blank:new T.CircleGeometry(60,128),
    line:box(1,117,1),hinge:cylinder(1.6,10).rotateX(Math.PI/2)
  };
}
function makeCase(g,m,art,paper){
  const body=new T.Group(), hinge=new T.Group();
  function part(shape,material,x=0,y=0,z=0,parent=body){
    const mesh=new T.Mesh(shape,material);
    mesh.position.set(x,y,z);parent.add(mesh);
    return mesh;
  }
  part(g.base,m.charcoal,0,0,-3.65);
  part(g.strip,m.black,-63,0,-.4);
  part(g.side,paper,-70,0,0).rotation.y=-Math.PI/2;
  part(g.tray,m.satin);part(g.rings,m.satin);
  part(g.well,m.black,6,0,-1.6);
  const disc=new T.Group();
  disc.position.set(6,0,0);body.add(disc);
  part(g.disc,m.metal,0,0,-.76,disc);
  part(g.face,art,0,0,-.12,disc);
  part(g.face,m.foil,0,0,-.085,disc);
  part(g.face,m.silver,0,0,-1.39,disc).rotation.y=Math.PI;
  part(g.edge,m.chrome,0,0,-.6,disc);
  part(g.collar,m.collar,0,0,-.4,disc);
  part(g.clearRing,m.chrome,0,0,-.3,disc);
  part(g.inner,m.satin,0,0,-.3,disc);

  part(g.hub,m.satin,6);part(g.button,m.black,6,0,.6);
  part(g.blank,m.silver,6,0,-4.4).rotation.y=Math.PI;
  part(g.rear,m.glass,0,0,-5.85);
  part(g.center,m.black,6,0,-4.5);
  part(g.clearRing,m.chrome,6,0,-4.9);
  part(g.inner,m.satin,6,0,-5.15);
  part(g.rails,m.rim);part(g.clips,m.rim);
  part(g.line,m.chrome,-56,0,3.1);
  for(const k of [-1,1])part(g.hinge,m.chrome,-55.7,k*54,3.5);
  body.add(hinge);hinge.position.set(-55.7,0,4.4);
  part(g.lid,m.rim,0,0,0,hinge);
  part(g.panel,m.glass,63,0,0,hinge);
  return {body,hinge,disc};
}

export async function createCases(field,viewer,projects){
  const image=new Image();
  image.src='/site/project-discs.png';
  await image.decode();
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(innerWidth<761?1.4:2,window.devicePixelRatio*1.35));
  canvas.className='archive-gl';
  canvas.setAttribute('aria-hidden','true');
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,30000);
  camera.position.z=15000;
  const key=new T.DirectionalLight(0xfff8ec,2.4);
  key.position.set(-3,6,5);
  const bounce=new T.DirectionalLight(0xd5e6ff,2.1);
  bounce.position.set(4,-1,-3);
  scene.add(key,bounce,new T.HemisphereLight(0xffffff,0xb3bdc9,1.35));
  const g=makeParts();
  const finish=(color,shininess,specular)=>new T.MeshPhongMaterial({color,shininess,specular});
  const m={
    charcoal:finish(0x282a2b,32,0x575962),black:finish(0x111213,22,0x424343),
    satin:finish(0x373a3b,22,0xa7acb1),metal:finish(0xc0c2c4,40,0xffffff),
    collar:new T.MeshPhongMaterial({color:0xbcc9d5,side:T.DoubleSide,transparent:true,opacity:.72}),
    foil:foil(),chrome:finish(0xc9cdd1,14,0xffffff),silver:silver(),rim:plastic(1),glass:plastic(0)
  };
  const cases=projects.map((p,i)=>{
    const model=makeCase(g,m,label(image,i,p),spine(i,p));
    scene.add(model.body);
    return model;
  });
  let host,wide,high,failed=false;
  function use(target,w,h){
    if(failed)return false;
    if(host!==target){
      host=target;
      host.appendChild(canvas);
    }
    if(wide!==w||high!==h){
      wide=w;high=h;
      renderer.setSize(w,h,false);
      Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
      camera.updateProjectionMatrix();
    }
    return true;
  }
  const rad=T.MathUtils.degToRad;
  function stack(poses,w,h,unit){
    if(viewer.open||!use(field,w,h))return;
    cases.forEach(({body,hinge,disc},i)=>{
      const p=poses[i];
      body.visible=p.opacity>.015&&Math.abs(p.x)<w/2+unit*.8;
      if(!body.visible)return;
      disc.position.set(6,0,0);disc.rotation.set(0,0,0);disc.scale.setScalar(1);
      body.position.set(p.x,-p.y,-p.dist*unit*2);
      body.rotation.set(rad(-p.pitch),rad(p.yaw),rad(-p.roll),'ZXY');
      body.scale.setScalar(unit/142*p.zoom*Math.min(1,p.opacity*1.4));
      hinge.rotation.y=0;
    });
    renderer.render(scene,camera);
  }
  const ray=new T.Raycaster();
  function hitDisc(i,x,y){
    if(failed||!host)return false;
    const rect=host.getBoundingClientRect();
    ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},camera);
    // Include the hub in the touch target even though the disc has a real hole.
    const local=ray.ray.clone().applyMatrix4(cases[i].disc.matrixWorld.clone().invert());
    const point=local.intersectPlane(new T.Plane(new T.Vector3(0,0,1),.6),new T.Vector3());
    return !!point&&point.lengthSq()<=60*60;
  }
  function detail(i,yaw,pitch,t,w,h,unit,out,spinX,spinY){
    if(!use(viewer.querySelector('.case-inspect'),w,h))return;
    cases.forEach(({body})=>{body.visible=false});
    const {body,hinge,disc}=cases[i];
    body.visible=true;
    const factor=Math.min(unit/142,w/(155+120*t),h/154);
    const turn=new T.Euler(rad(-pitch),rad(yaw),0,'XYZ');
    body.rotation.copy(turn);
    body.scale.setScalar(factor);
    body.position.set(t*55*factor,0,0).applyEuler(turn);
    hinge.rotation.y=-t*2.83;
    // Clear the spindle first, then slide the empty case out of the way.
    const travel=T.MathUtils.smootherstep(out,.08,1);
    const start=new T.Vector3(6*factor,0,0).applyEuler(turn).add(body.position);
    const size=Math.min(unit*1.08,w*.78,h*.8);
    body.position.x-=travel*(w*.56+factor*210);
    const world=start.lerp(new T.Vector3(0,0,unit),travel);
    world.z+=Math.sin(Math.PI*out)*unit*.45;
    const inverse=body.quaternion.clone().invert();
    disc.position.copy(world.sub(body.position).applyQuaternion(inverse).divideScalar(factor));
    const free=new T.Quaternion().setFromEuler(new T.Euler(rad(-spinY),rad(spinX),0,'XYZ'));
    disc.quaternion.identity().slerp(inverse.multiply(free),travel);
    disc.scale.setScalar(1+travel*(size/(120*factor)-1));
    renderer.render(scene,camera);
  }
  canvas.addEventListener('webglcontextlost',()=>{failed=true;canvas.remove()});
  function dispose(){
    canvas.remove();
    const materials=new Set();
    scene.traverse(obj=>{if(obj.material)materials.add(obj.material)});
    materials.forEach(mat=>{mat.map?.dispose();mat.dispose()});
    Object.values(g).forEach(geometry=>geometry.dispose());
    renderer.dispose();
  }
  return {stack,detail,hitDisc,dispose};
}

