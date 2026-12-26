import {createInk} from './ink.js';
import {createDragon} from './dragon.js';
import {createPhoenix} from './phoenix.js';
import * as T from './vendor/three.module.js';
import {skyTexture, particlesVert, particlesFrag, screenVert, blurFrag, composeFrag} from './light.js';
import {shapes, makeSculpture, randomStream, colors} from './sculptures.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(v,a));
const tint=c=>new T.Color(c).convertLinearToSRGB();
const wrap=o=>Object.fromEntries(Object.entries(o).map(([k,value])=>[k,{value}]));
export function buildStage(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x000000,1);
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const total=innerWidth<640?27000:46080;
  const makers={phoenix:createPhoenix,dragon:createDragon};
  const rigs=shapes.map(([id],i)=>makers[id]?.(total,randomStream(4201+i*13)));
  const samples=shapes.map(([id],i)=>rigs[i]?.positions??makeSculpture(id,total));
  // Each creature gets its own palette selection. The first nine share the original setting.
  const paint={base:0,phoenix:5,dragon:6};
  const group=i=>rigs[i]?shapes[i][0]:'base';
  const colorFor=i=>paint[group(i)];
  const seeds=new Float32Array(total*4), rng=randomStream(9223);
  for(let i=0;i<total;i++) seeds.set([rng(),rng(),rng()*2-1,rng()],i*4);
  const cloud=new T.BufferGeometry(), base=new T.BufferAttribute(samples[0].slice(),3);
  cloud.setAttribute('seed',new T.BufferAttribute(seeds,4));
  cloud.setAttribute('position',base);
  const next=new T.BufferAttribute(samples[0].slice(),3);
  next.setUsage(T.DynamicDrawUsage);
  cloud.setAttribute('destination',next);
  const traits=new T.BufferAttribute(new Float32Array(total*3),3);
  cloud.setAttribute('accents',traits);
  const zero=new T.Vector2();
  const u=wrap({t:0,morph:1,pointPx:5,radius:.625,lift:.085,aspect:1,zoom:1,spin:zero.clone(),
    pointer:zero.clone(),origin:zero.clone(),effect:0,holdOpen:0,pull:0,burst:0,mixForm:1,
    lowTone:new T.Color(),midTone:new T.Color(),highTone:new T.Color(),
    creature:0,orb:1,butterfly:0,firework:0,saturn:0,heart:0});
  const dust=new T.Points(cloud,new T.ShaderMaterial({uniforms:u,
    vertexShader:particlesVert,fragmentShader:particlesFrag,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,depthTest:false}));
  dust.frustumCulled=false;
  const scene=new T.Scene();scene.add(dust);
  const ink=createInk(scene,u);
  const postScene=new T.Scene(), screen=new T.Mesh(new T.PlaneGeometry(2,2));
  screen.frustumCulled=false;postScene.add(screen);
  const target=()=>new T.WebGLRenderTarget(4,4,{depthBuffer:false,stencilBuffer:false});
  const [light,temp,small,temp2,wide]=Array.from({length:5},target);
  const blur=new T.ShaderMaterial({vertexShader:screenVert,fragmentShader:blurFrag,depthTest:false,depthWrite:false,
    uniforms:wrap({src:null,dir:zero.clone()})});
  const output=new T.ShaderMaterial({vertexShader:screenVert,fragmentShader:composeFrag,depthTest:false,depthWrite:false,
    uniforms:wrap({dust:light.texture,haze:small.texture,cloud:wide.texture,sky:null,stars:1,t:0,glow:.8})});
  function soften(source,dest,x,y) {
    blur.uniforms.src.value=source.texture;
    blur.uniforms.dir.value.set(x/dest.width,y/dest.height);
    screen.material=blur;renderer.setRenderTarget(dest);renderer.render(postScene,camera);
  }
  const state={writing:false,showCam:false,index:0,palette:0,zoom:1,brightness:1,glow:.84,speed:1,stars:true,autoRotate:true,compact:false,
    power:1,ratio:1,frozen:false,gesture:'none',spread:.5,px:.5,py:.5,spinX:0,spinY:0};
  const defaultOptions={...state};
  let clock=0, localTime=0, impulse=10, oldIndex=0, sky=null,lastW=0,lastH=0;
  let brightness=1,liveZoom=1, drift=0,backdrop=1;
  const balance=[1,.85,.72,.88,.94,.9,1.04,1.02,1.04,1.12,1.06];
  // Fit each animated silhouette by its own vertical and horizontal extent.
  const sizes=[1.23,1.30,1.30,1.115,1.155,1.19,1.15,1.117,1.155,1.17,1.15];
  const widths=[.842,.545,.619,.697,.601,.725,.717,.70,.534,.569,.586];
  const offsets=[0,.025,.052,0,0,.02,0,-.028,0,0,.012];
  let lift=0;
  const fit=i=>Math.min(sizes[i],widths[i]*u.aspect.value/u.radius.value);
  const ptr=new T.Vector2(), palette=[];
  function setColor(i,instant=false){
    paint[group(state.index)]=state.palette=i;
    for(let c=0;c<3;c++) {
      palette[c]=tint(colors[i][c+1]);
      if(instant) u[['lowTone','midTone','highTone'][c]].value.copy(palette[c]);
    }
  }
  setColor(0,true);
  function resize(){
    const w=innerWidth,h=innerHeight;
    const ratio=Math.min(devicePixelRatio,1.75,Math.sqrt(3350000/(w*h)))*state.ratio;
    const W=Math.max(2,Math.round(w*ratio)), H=Math.max(2,Math.round(h*ratio));
    renderer.setSize(W,H,false);
    light.setSize(W,H);
    for(const rt of [temp,small]) rt.setSize(Math.ceil(W/3),Math.ceil(H/3));
    for(const rt of [temp2,wide]) rt.setSize(Math.ceil(W/9),Math.ceil(H/9));
    if(w!==lastW||h!==lastH){
      sky?.dispose();
      const scale=Math.min(1.5,1980/Math.max(w,h));
      sky=new T.CanvasTexture(skyTexture(w*scale,h*scale));
      output.uniforms.sky.value=sky;
      lastW=w;lastH=h;
    }
    u.aspect.value=w/h;
    const hidden=state.compact;
    const reservedTop=hidden?0:Math.min(58,.082*h);
    const reservedBottom=hidden?0:h<=590?70:w<=689?184:Math.min(172,.218*h);
    lift=(reservedBottom-reservedTop)/h;
    u.radius.value=Math.min(hidden ? .797 : .681,(1-(reservedTop+reservedBottom)/h)*.82);
  }
  resize();
  function reset(){
    const {index,compact,ratio,writing}=state;
    Object.assign(state,defaultOptions,{index,compact,ratio,writing});Object.assign(paint,{base:0,phoenix:5,dragon:6});
    setColor(colorFor(index));resize();
  }
  function change(index){
    if(index===state.index)return;
    const m=u.morph.value, src=base.array,dst=next.array;
    // Retarget from the current pose even if the previous morph hasn't ended.
    for(let i=0;i<total;i++){
      const k=clamp(m*1.26-.26*seeds[i*4+1],0,1), f=k*k*(3-2*k);
      for(let j=3*i;j<3*i+3;j++)src[j]+=(dst[j]-src[j])*f;
    }
    oldIndex=state.index;state.index=index;
    localTime=0;
    next.array.set(samples[index]);
    if(rigs[index]){
      traits.array.set(rigs[index].traits);
      traits.needsUpdate=true;
    }
    setColor(colorFor(index));
    base.needsUpdate=true;next.needsUpdate=true;u.morph.value=0;
    state.spinX=state.spinY=0;
  }
  function burst(){impulse=0;u.origin.value.copy(u.pointer.value);}
  function draw(dt){
    const s=state, gesture=s.gesture;
    const k=1-Math.exp(-8*dt), quick=1-Math.exp(-14*dt);
    const frozen=s.frozen || gesture==='pinch', move=frozen?0:dt;
    clock+=move*s.speed;
    const rig=rigs[s.index];
    if(rig){
      if(move>0){
        localTime+=move*s.speed;
        rig.update(localTime,next.array);
        next.needsUpdate=true;
      }
    }
    u.creature.value+=(Number(!!rig)-u.creature.value)*k;
    u.t.value=output.uniforms.t.value=clock;
    u.morph.value=Math.min(1,u.morph.value+dt*.84);
    for(const [id,prop] of [['orb','orb'],['heart','heart'],['butterfly','butterfly'],['saturn','saturn'],['fireworks','firework']]){
      const dest=Number(shapes[s.index][0]===id);
      u[prop].value+=(dest-u[prop].value)*k;
    }
    ['lowTone','midTone','highTone'].forEach((name,i)=>u[name].value.lerp(palette[i],k));
    drift+=(Number(s.autoRotate)-drift)*k;
    const autoX=(rig ? .054 : .14)*Math.sin(.26*clock)*drift;
    const autoY=.056*Math.sin(.43*clock)*drift;
    u.spin.value.x+=(s.spinX+autoX-.15*Math.sin(.27*clock)-u.spin.value.x)*quick;
    u.spin.value.y+=(s.spinY+autoY-.056*Math.sin(.43*clock)-u.spin.value.y)*quick;
    const dual=gesture==='two' ? .62+1.07*s.spread : 1;
    liveZoom+=(s.zoom*dual-liveZoom)*k;
    const f=u.morph.value;
    u.zoom.value=liveZoom*(fit(s.index)*f+fit(oldIndex)*(1-f));
    u.lift.value=lift-u.radius.value*(offsets[s.index]*f+offsets[oldIndex]*(1-f));
    const scale=u.radius.value*u.zoom.value;
    ptr.set((s.px*2-1)*u.aspect.value/scale, (1-2*s.py-u.lift.value)/scale);
    u.pointer.value.lerp(ptr,quick);
    const pull=gesture==='fist', open=gesture==='palm';
    if(!frozen) {
      u.pull.value+=(Number(pull)-u.pull.value)*(1-Math.exp(-dt*(pull?4.8:9.7)));
      u.holdOpen.value+=(Number(open)-u.holdOpen.value)*k;
      u.effect.value+=((gesture==='point'?1:0)-u.effect.value)*quick;
    }
    impulse+=move;
    u.burst.value=s.power*.97*Math.sin(Math.min(1,impulse/1.6)*Math.PI)**.86*Math.exp(-impulse*.5);
    const px=Math.min(light.height,light.width*.89);
    u.pointPx.value=clamp(px*.0073,2.,13.5);
    brightness+=(balance[s.index]-brightness)*k;
    u.mixForm.value=brightness*s.brightness*Math.sqrt(46080/total)*Math.min(1.01,Math.pow(px/410,.68));
    const dim=s.writing ? (ink.count ? .18 : .45) : 1;
    backdrop+=(dim-backdrop)*k;
    u.mixForm.value*=backdrop*Math.pow(u.zoom.value,.35);
    ink.update(s.writing,dt,light.width);
    renderer.setRenderTarget(light);renderer.render(scene,camera);
    output.uniforms.stars.value=Number(s.stars);
    output.uniforms.glow.value=s.glow;
    if(s.glow>0){
      soften(light,temp,1,0);soften(temp,small,0,1);
      soften(small,temp2,1.45,0);soften(temp2,wide,0,1.45);
    }
    screen.material=output;renderer.setRenderTarget(null);renderer.render(postScene,camera);
  }
  return {state,ink,draw,change,burst,setColor,resize,reset,samples,total,rigs,colorFor};
}
