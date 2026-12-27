import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function surface(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}
function printCard(image){
  const ctx=surface(1620,780);
  ctx.scale(3,3);
  ctx.fillStyle='#fbfcff';ctx.fillRect(0,0,540,260);
  // Fine interlaced security printing beneath the ink.
  ctx.strokeStyle='rgba(42,112,186,.12)';
  ctx.lineWidth=.8;
  for(let row=0;row<30;row++){
    ctx.beginPath();
    for(let x=0;x<=540;x+=2)
      ctx.lineTo(x,132+row*4+29*Math.sin(x*.019+row*.11));
    ctx.stroke();
  }
  const ink='#102136', blue='#124da8';
  ctx.fillStyle=blue;ctx.fillRect(0,0,13,260);
  ctx.fillStyle='#ccddf3';ctx.fillRect(13,0,527,53);
  ctx.font='bold 17px Arial';ctx.fillStyle=ink;
  ctx.fillText('PixalAi',32,34);
  ctx.fillStyle=blue;ctx.fillText('CREATOR',432,34);
  ctx.save();
  ctx.beginPath();ctx.roundRect(32,71,120,136,8);ctx.clip();
  ctx.fillStyle='#9bb5d5';ctx.fillRect(32,71,120,136);
  ctx.drawImage(image,10,60,164,164);
  ctx.restore();
  ctx.fillStyle=ink;ctx.font='bold 38px Arial';
  ctx.fillText('Navindu Vishvanath',171,119,351);
  ctx.fillStyle=blue;ctx.font='bold 23px Arial';
  ctx.fillText('Computer Science',172,155);
  ctx.fillStyle='#374b65';ctx.font='21px Arial';ctx.fillText('Sri Lanka',172,187);
  const foil=ctx.createLinearGradient(460,145,506,194);
  ['#7599af','#e3faff','#8bdaca','#fbe4bf','#b4b4db','#658baa'].forEach((color,i)=>foil.addColorStop(i/5,color));
  ctx.fillStyle=foil;ctx.beginPath();ctx.roundRect(458,143,53,56,9);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.72)';
  for(let i=0;i<10;i++){
    ctx.beginPath();ctx.ellipse(484,171,20,10,i*Math.PI/10,0,Math.PI*2);ctx.stroke();
  }
  ctx.fillStyle=ink;ctx.fillRect(0,217,540,43);
  ctx.fillStyle='white';ctx.font='bold 15px monospace';
  ctx.fillText('N V    /    P O R T F O L I O',32,246);
  ctx.fillRect(327,221,198,35);
  ctx.fillStyle=ink;
  for(let x=336;x<514;x+=5)ctx.fillRect(x,225,x%7<3?3:1.5,27);
  // Recessed edges of the insert and the clip's contact shadow.
  ctx.shadowColor='rgba(8,22,44,.55)';ctx.shadowBlur=27;
  ctx.lineWidth=6;ctx.strokeStyle=ink;ctx.strokeRect(-3,-3,546,266);
  ctx.shadowOffsetX=10;ctx.shadowOffsetY=9;ctx.fillRect(258,-36,24,50);
  const tex=new T.CanvasTexture(ctx.canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}

function webbing(){
  const c=surface(128,256);
  const height=surface(128,256);
  const tau=2*Math.PI;
  for(let y=0;y<256;y++)for(let x=0;x<128;x++){
    const edge=Math.min(x,127-x);
    // Herringbone weave, doubled selvedge and a fine running stitch.
    const grain=Math.sin(tau*(y/16+edge/44));
    const thread=Math.cos(tau*x/5)*Math.cos(tau*y/8);
    const stitch=edge>=10&&edge<15&&y%32<21;
    const fiber=1+.13*grain+.08*thread+.05*Math.sin(3*x)+.08*(Math.random()-.5);
    const shade=edge<4?.44:edge<9?1.14:stitch?1.32:edge<17?.72:1;
    const v=fiber*shade;
    c.fillStyle='rgb('+[27,111,235].map(a=>Math.round(a*v)).join(',')+')';
    c.fillRect(x,y,1,1);
    const h=Math.round(110+43*grain+34*thread+(stitch?62:0));
    height.fillStyle='rgb('+h+','+h+','+h+')';
    height.fillRect(x,y,1,1);
  }
  const map=new T.CanvasTexture(c.canvas), bumpMap=new T.CanvasTexture(height.canvas);
  for(const texture of [map,bumpMap]){
    texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=8;
  }
  map.colorSpace=T.SRGBColorSpace;
  return {map,bumpMap};
}

// Scene units match the illustration. The camera looks down -Z, so invert screen Y.
export function createPass(canvas,image,cardScale){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(0,1024,-70,-1480,1,3000);
  camera.position.z=1800;
  const overscan=1.3;
  canvas.style.objectFit='fill';
  canvas.style.transformOrigin='left center';
  const studio=new RoomEnvironment();
  const generator=new T.PMREMGenerator(renderer);
  const env=generator.fromScene(studio,.025);
  studio.dispose();generator.dispose();
  scene.environment=env.texture; scene.environmentIntensity=.38;
  const sun=new T.DirectionalLight(0xfffaf3,1.1);
  sun.position.set(-3,5,6);scene.add(sun);
  const fill=new T.DirectionalLight(0xcbdfff,.36);
  fill.position.set(5,-1,2);scene.add(fill);
  const metal=new T.MeshStandardMaterial({color:0xe2e7f1,metalness:.98,roughness:.2});
  const steel=new T.MeshStandardMaterial({color:0x394252,metalness:.86,roughness:.3});
  const edge=new T.MeshPhysicalMaterial({color:0x495568,metalness:.35,roughness:.21,clearcoat:1});
  const frame=new T.MeshPhysicalMaterial({color:0x152134,metalness:.22,roughness:.32,clearcoat:.82});
  const {map,bumpMap}=webbing();
  const cloth=new T.MeshPhysicalMaterial({map,bumpMap,bumpScale:.22,side:T.DoubleSide,
    roughness:.62,sheen:.56,sheenColor:0x88bbff,sheenRoughness:.56});
  const print=printCard(image);
  const laminate=new T.MeshPhysicalMaterial({map:print,roughness:.76,clearcoat:.43,clearcoatRoughness:.22,envMapIntensity:.28});
  // A broad softbox reflected in the sleeve, sliding with the card's orientation.
  const gloss=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        vec3 normalView=normalMatrix*normal;
        coord=uv+normalView.xy*vec2(1.55,.92);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      void main(){
        float d=coord.x-.32*coord.y;
        float shine=.19*(1.-smoothstep(.0,.23,abs(d-.23)))
                    +.09*(1.-smoothstep(.0,.036,abs(d-.49)));
        gl_FragColor=vec4(.94,.98,1.,shine);
      }`
  });
  function mesh(parent,geometry,material,x,y,z){
    const obj=new T.Mesh(geometry,material);
    obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function box(parent,m,x,y,z,w,h,d,r){
    return mesh(parent,new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z);
  }
  const holder=new T.Group();scene.add(holder);holder.scale.setScalar(cardScale);
  // A real punched slot through the top of the rigid sleeve.
  function outline(w,h,r){
    const x=w/2,y=h/2;
    const s=new T.Shape();
    s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);
    s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);
    s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);
    s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);
    return s;
  }
  const shape=outline(570,302,22);
  const slot=outline(84,20,10);
  shape.holes.push(new T.Path(slot.getPoints().map(p=>p.add(new T.Vector2(0,126)))));
  mesh(holder,new T.ExtrudeGeometry(shape,{depth:8,bevelThickness:3,bevelSize:3,bevelSegments:5}),edge,0,-171,-6);
  const rim=outline(278*2,272,18);
  rim.holes.push(new T.Path(outline(544,260,14).getPoints()));
  mesh(holder,new T.ExtrudeGeometry(rim,{depth:5,bevelSize:1.8,bevelThickness:2,bevelSegments:4}),metal,0,-183,5);
  box(holder,frame,0,-183,4,562,274,9,4);
  const face=new T.ShapeGeometry(outline(544,260,14));
  const uv=face.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/544+.5,uv.getY(i)/260+.5);
  mesh(holder,face,laminate,0,-183,9);
  mesh(holder,face,gloss,0,-183,9.4);
  // Spring clip, hinge and separate ring at the two fabric ends.
  box(holder,steel,0,-39,12,29,59,9,4);
  box(holder,metal,0,-43,19,24,52,7,3);
  for(let i=0;i<4;i++)box(holder,steel,0,-50-i*4,23,17,1.5,1,.5);
  mesh(holder,new T.TorusGeometry(7,1.8,8,24),steel,0,-30,23);
  mesh(holder,new T.SphereGeometry(6),metal,0,-30,23).scale.z=.65;
  mesh(holder,new T.CylinderGeometry(4,4,33,16),metal,0,-44,23).rotation.z=Math.PI/2;
  const swivel=new T.Group();scene.add(swivel);
  mesh(swivel,new T.TorusGeometry(15,4,12,44),metal,0,-14,12);
  box(swivel,steel,0,4,5,18,14,10,3);
  box(swivel,metal,0,11,8,51,17,14,4);
  box(swivel,steel,0,12,15,42,2,1,.4);
  const mobile=matchMedia('(pointer:coarse), (max-width:760px)').matches;
  const rows=mobile?42:84,cols=mobile?8:16;
  const contact=new T.MeshBasicMaterial({color:0x07112c,side:T.DoubleSide,transparent:true,opacity:.14,depthWrite:false});
  const strips=[0,1].map(()=>{
    const geo=new T.PlaneGeometry(1,1,cols,rows);
    const band=mesh(scene,geo,cloth,0,0,0);
    band.frustumCulled=false;
    const shadow=mesh(scene,geo,contact,4,-5,-45);
    shadow.frustumCulled=false;
    return geo;
  });
  function ribbon(line,side,lift,breeze){
    const geo=strips[side], pos=geo.attributes.position;
    const dir=side?1:-1;
    const start=side?[[665,667],[679,696]]:[[365,667],[351,696]];
    const points=start.map(([x,y])=>new T.Vector3(x,-y,0));
    line.forEach((p,i)=>{
      const t=i/10;
      const z=lift*t+13*Math.sin(Math.PI*t)+side*5*t;
      points.push(new T.Vector3(p.x+dir*8*t**7+5*Math.sin(t*Math.PI)*Math.sin(t*5-breeze*1.6+side),-p.y+11*t**6,z));
    });
    const path=new T.CatmullRomCurve3(points);
    let length=0,previous;
    for(let row=0;row<=rows;row++){
      const t=row/rows, p=path.getPoint(t), a=path.getTangent(t);
      if(previous)length+=p.distanceTo(previous);
      previous=p;
      // Keep the weave at a constant pitch even as the strap is pulled.
      const twist=dir*(.14*Math.sin(9*t-breeze*2+side)*Math.sin(Math.PI*t)+.52*Math.sin(t*6.8)+.21*Math.sin(t*13+side)+.78*(1-t)**10+.34*t**5);
      const width=12*Math.min(1,.14+11*t)*(1-.15*t**14);
      const across=new T.Vector3(-a.y,a.x,0).normalize().applyAxisAngle(a,twist);
      const normal=new T.Vector3().crossVectors(a,across);
      for(let col=0;col<=cols;col++){
        const u=col*2/cols-1, j=row*(cols+1)+col;
        // Rounded bound edges, gently crowned tape and gathering at the clasp.
        const crown=1.4*(1-u*u)-1.35*u**12+.45*Math.cos(4*u*Math.PI)*t**8;
        const point=p.clone().addScaledVector(across,width*u).addScaledVector(normal,crown);
        pos.setXYZ(j,point.x,point.y,point.z);
        geo.attributes.uv.setY(j,1-length/56);
      }
    }
    geo.attributes.uv.needsUpdate=true;
    pos.needsUpdate=true;geo.computeVertexNormals();
  }
  // Project the sleeve toward the viewer around its clasp. Keep the cloth
  // in illustration coordinates and the middle of the insert at its true size.
  const sleeve=new Set();
  holder.traverse(obj=>{if(obj.isMesh)sleeve.add(obj.geometry)});
  const originals=[...sleeve].map(geometry=>{
    const pos=geometry.attributes.position;
    return {pos,base:pos.array.slice()};
  });
  const palePaper=new T.Color(0xf0f6ff),litEdge=new T.Color(0x98abc2);
  let lastLean=-1;
  function restLighting(lean){
    if(lastLean!==lean){
      lastLean=lean;
      for(const {pos,base} of originals){
        for(let i=0;i<pos.count;i++){
          const depth=-base[i*3+1]/325;
          pos.setX(i,base[i*3]*(1+lean*.105*(depth-.5)));
        }
        pos.needsUpdate=true;
      }
    }
    const night=!!canvas.closest('.night');
    // A cool rim light and softer paper in low ambient light.
    laminate.color.set(night?0xc5d6ec:0xffffff).lerp(palePaper,night?lean*.72:0);
    laminate.clearcoat=.4-lean*.23;
    laminate.roughness=.72-lean*.14;
    edge.color.set(night?0x586b88:0x414e61).lerp(litEdge,lean*.38);
    edge.emissive.set(night?0x152038:0x000000);
    frame.emissive.set(night?0x0a1323:0x000000);
    metal.envMapIntensity=night?1.3:1;
  }
  let lastLayout='';
  return {
    render(bands,hook,angle,tilt,lift,pitch,rect,breeze=0){
      if(!rect.width)return;
      const width=document.documentElement.clientWidth;
      const layout=[width,rect.width,rect.left,devicePixelRatio].join('/');
      if(layout!==lastLayout){
        // Draw the whole viewport, retaining the original portrait coordinate system.
        const ratio=1024/rect.width;
        camera.left=-rect.left*ratio;
        camera.right=camera.left+width*ratio;
        camera.top=-70+705*(overscan-1);
        camera.bottom=-1480-705*(overscan-1);
        camera.updateProjectionMatrix();
        canvas.style.transform='translateX('+(-rect.left)+'px) scale('+width/rect.width+','+overscan+')';
        const density=Math.min(4096/width,mobile?Math.min(1.5,devicePixelRatio):Math.max(2,devicePixelRatio));
        renderer.setSize(Math.round(width*density),Math.round(rect.height*overscan*density),false);
        lastLayout=layout;
      }
      bands.forEach((line,i)=>ribbon(line,i,lift,breeze));
      holder.position.set(hook.x,-hook.y,lift+2);
      const lean=T.MathUtils.smoothstep(pitch,.16,1.02);
      restLighting(lean);
      holder.rotation.set(-pitch,tilt-.035-.045*lean,-angle-.018*lean,'ZXY');
      swivel.position.set(hook.x,-hook.y,lift+6);
      swivel.rotation.z=-angle*.38;
      renderer.render(scene,camera);
    },
    dispose(){
      scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
      map.dispose();bumpMap.dispose();print.dispose();env.dispose();renderer.dispose();
    }
  };
}



