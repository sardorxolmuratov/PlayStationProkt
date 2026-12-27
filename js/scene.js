const hero = document.querySelector('.hero');
const canvas = document.querySelector('#controller');
const spin = document.querySelector('#spin');
const poster = document.querySelector('#poster');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
let progress=0,render=()=>{};
function scrollScene(){
  const height=hero.offsetHeight-hero.firstElementChild.offsetHeight;
  progress=reduce.matches?0:clamp(-hero.getBoundingClientRect().top/(height+innerHeight*.69),0,1);
  hero.style.setProperty('--scroll',progress.toFixed(4));
  render();
}
window.addEventListener('scroll',scrollScene,{passive:true});
window.addEventListener('resize',scrollScene);
reduce.addEventListener('change',scrollScene);
scrollScene();

async function init() {
  const [T,{GLTFLoader}]=await Promise.all([import('./vendor/three.module.min.js'),import('./vendor/GLTFLoader.js')]);
  const ctx=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!ctx) return;
  const renderer=new T.WebGLRenderer({canvas,context:ctx,alpha:true,antialias:true});
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-4.585,4.585,3.668,-3.668,.1,32);
  camera.position.z=12;
  const {scene:pad}=await new GLTFLoader().loadAsync(new URL('../assets/dualsense.glb',import.meta.url).href);
  const colors='34363c bfc0c7 0c1015 292b36 e7e9f0 161920 454753 181b21 202129 96979a 151620 0366ff 2b2c33 373944 b6b9bf 16171c 181821 bcbec4 999ba1 262932'.split(' ');
  const model=new T.Group();model.add(pad);scene.add(model);
  pad.updateMatrixWorld(true);
  pad.traverse(o=>{
    if(!o.isMesh) return;
    const n=Number(o.material.name.slice(4));
    // Remove the original flat decals. The face symbols are separate meshes below.
    if(n===3||n===19){o.visible=false;return}
    const m=o.material;
    m.color.set('#'+colors[n]);
    m.metalness=n===7?.13:.045;
    m.roughness=({1:.56,4:.47,5:.44,7:.59,10:.35,15:.51,17:.27,18:.29})[n]??.43;
    if(n===11){m.emissive.set('#003bff');m.emissiveIntensity=1.05}
  });
  const mark=new T.MeshStandardMaterial({color:0x303643,roughness:.53});
  function stroke(points,loop){
    if(loop)points.push(points[0]);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],d=b.clone().sub(a);
      const line=new T.Mesh(new T.CylinderGeometry(.009,.009,d.length()+.007,8),mark);
      line.position.copy(a).lerp(b,.5);
      line.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
      model.add(line);
    }
  }
  for(const [id,num,r,off] of [[66,3,.103,Math.PI/2],[68,4,.096,Math.PI/4],[70,0,.087,0],[72,36,.078,0]]){
    const button=pad.getObjectByName('Object_'+id);
    if(!button)continue;
    const box=new T.Box3().setFromObject(button,true),center=box.getCenter(new T.Vector3());
    const point=(x,y)=>new T.Vector3(center.x+x,center.y+y,box.max.z+.002);
    if(num)stroke(Array.from({length:num},(_,i)=>{
      const a=off+Math.PI*2*i/num;
      return point(Math.cos(a)*r,Math.sin(a)*r);
    }),true);
    else for(const sign of [1,-1])stroke([point(-.063,sign*.063),point(.063,-sign*.063)]);
  }
  scene.add(new T.HemisphereLight(0xf7f8ff,0xd5d0c7,1.42));
  function light(x,y,z,color,power){
    const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);
  }
  light(-3,5,5,0xfff9ef,1.84);
  light(4,1,2,0xe2ebff,.68);
  light(0,4,-4,0xffffff,2.1);
  light(-4,0,-1,0xb7d4ff,.58);
  const product=canvas.parentElement;
  function resize(){
    const width=Math.max(1,product.offsetWidth);
    renderer.setPixelRatio(Math.min(2,devicePixelRatio*1.18));
    renderer.setSize(width*1.4,width*1.12,false);
    render();
  }
  let yaw=0,pitch=0,tx=0,ty=0,hx=0,hy=0,drag=null,raf=0,visible=true,previous=0;
  function draw(t){
    raf=0;
    if(!visible||document.hidden)return;
    const delta=Math.min(64,t-previous); previous=t;
    const ease=reduce.matches?1:1-Math.exp(-delta/(drag?40:130));
    yaw+=(tx+hx-yaw)*ease; pitch+=(ty+hy-pitch)*ease;
    const wave=reduce.matches?0:Math.sin(t*.00135);
    model.rotation.set(-.41+pitch+progress*.74,-.34+yaw+progress*5.7,.23+wave*.023-progress*.38,'YXZ');
    model.position.set(-.16,.16+wave*.05,0);
    renderer.render(scene,camera);
    if(!reduce.matches && Math.abs(yaw-tx-hx)+Math.abs(pitch-ty-hy)<.001 && !drag) {
      setTimeout(render,24);
    }else if(!reduce.matches || drag)render();
  }
  render=()=>{if(!raf && visible && !document.hidden)raf=requestAnimationFrame(draw)};
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;render()}).observe(product);
  document.addEventListener('visibilitychange',render);
  new ResizeObserver(resize).observe(product);
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,tx,ty};hx=hy=0;
    canvas.setPointerCapture(e.pointerId);render();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    tx=drag.tx+(e.clientX-drag.x)*.012;
    ty=clamp(drag.ty+(e.clientY-drag.y)*.008,-1.2,1.25);render();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;render()});
  hero.addEventListener('pointermove',e=>{
    if(drag||reduce.matches||e.pointerType!=='mouse')return;
    hx=(e.clientX/innerWidth-.5)*.29;hy=(e.clientY/innerHeight-.5)*.21;render();
  });
  hero.addEventListener('pointerleave',()=>{hx=hy=0;render()});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')tx=ty=0;
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')tx+=e.key==='ArrowLeft'?-.35:.35;
    else ty=clamp(ty+(e.key==='ArrowUp'?-.2:.2),-1.2,1.25);
    render();
  });
  spin.onclick=()=>{ty=0;tx=reduce.matches?tx+Math.PI/2:(Math.floor(tx/(Math.PI*2)+.5)+1)*Math.PI*2;render()};
  canvas.ondblclick=()=>{tx=ty=0;render()};
  const fallback=()=>{poster.hidden=false;spin.hidden=canvas.hidden=true};
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
  function show(){canvas.hidden=false;resize();draw(performance.now());poster.hidden=true;spin.hidden=false}
  canvas.addEventListener('webglcontextrestored',show);
  show();
}
init().catch(err=>{console.warn('3D model o‘rniga tasvir ko‘rsatilmoqda.',err);poster.hidden=false;canvas.hidden=spin.hidden=true});

