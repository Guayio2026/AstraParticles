import * as T from './vendor/three.module.js';
import {randomStream} from './sculptures.js';

// Strokes use screen coordinates so that morphing or rotating a sculpture
// doesn't pull individual letters apart. They share its palette and bloom.
const vertexShader = `
  uniform vec2 screen;
  uniform float clock, unit, pixelRatio;
  uniform vec3 lowTone, midTone, highTone;
  attribute vec4 scatter;
  varying vec3 light;
  void main(){
    float t=clock-position.z;
    float a=6.283185*scatter.x;
    float d=scatter.y;
    float spark=step(.76,d);
    float birth=1.-smoothstep(0.,.46,t);
    float beat=sin(clock*(1.+scatter.w)+6.28*scatter.z);
    float angle=a+birth*1.75+.12*beat;
    float spread=(.2+3.3*d+18.*pow(d,6.))*(1.+.12*beat);
    spread+=birth*birth*(4.+42.*scatter.w)*(.17+.83*d);
    vec2 offset=unit*spread*vec2(cos(angle),sin(angle));
    vec2 uv=position.xy+offset/screen;
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    float shade=clamp(.5+1.14*(position.x-.5)+.57*(position.y-.5)+.15*(scatter.w-.5)+.06*beat,0.,1.);
    vec3 tone=mix(lowTone,midTone,smoothstep(.04,.54,shade));
    tone=mix(tone,highTone,smoothstep(.47,.96,shade));
    float shine=pow(scatter.z,12.);
    tone=mix(tone,vec3(1.),.08+shine*.65+birth*.26);
    float wave=.80+.20*sin(t*2.8+a*2.);
    float energy=(.50+.51*scatter.w+shine*.73)*mix(1.,.74,spark);
    light=tone*wave*energy*(1.+.7*birth);
    gl_PointSize=clamp((3.35+3.3*scatter.z+4.*shine)*(1.-.27*spark)*unit*pixelRatio,1.7,26.);
  }
`;
const fragmentShader = `
  varying vec3 light;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    if(r>1.) discard;
    gl_FragColor=vec4(light*(1.24*exp(-r*14.)+.18*exp(-r*3.9)),1.);
  }
`;

export function createInk(scene, colors) {
  const capacity=98304, perSample=6;
  const geometry=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(capacity*3),3);
  position.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',position);
  const random=randomStream(19028), scatter=new Float32Array(capacity*4);
  for(let i=0;i<capacity;i++){
    scatter[i*4]=random();
    scatter[i*4+1]=(i%perSample+random())/perSample;
    scatter[i*4+2]=random();
    scatter[i*4+3]=random();
  }
  geometry.setAttribute('scatter',new T.BufferAttribute(scatter,4));
  geometry.setDrawRange(0,0);
  const uniforms={
    screen:{value:new T.Vector2()},clock:{value:0},unit:{value:1},pixelRatio:{value:1},
    lowTone:colors.lowTone,midTone:colors.midTone,highTone:colors.highTone
  };
  const points=new T.Points(geometry,new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,depthTest:false
  }));
  points.frustumCulled=false;
  points.visible=false;
  scene.add(points);

  const strokes=[];
  let count=0,dirty=capacity,last=null,mid=null,remainder=0;
  const unit=()=>Math.min(1.6,Math.max(.72,Math.min(innerWidth,innerHeight)/810));
  function stamp(x,y){
    if(count+perSample>capacity)return;
    dirty=Math.min(dirty,count);
    for(let i=0;i<perSample;i++)position.setXYZ(count++,x/innerWidth,y/innerHeight,uniforms.clock.value);
  }
  // Resample by distance so a slow finger and a fast mouse give the same density.
  function segment(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(!len)return;
    const step=1.65*unit();
    let offset=step-remainder;
    for(;offset<=len;offset+=step)stamp(a.x+dx*offset/len,a.y+dy*offset/len);
    remainder=len-offset+step;
  }
  function lift(){
    if(last)segment(mid,last);
    last=mid=null;remainder=0;
  }
  function add(x,y){
    if(count+perSample>capacity)return false;
    const p={x:x*innerWidth,y:y*innerHeight};
    if(!last){
      strokes.push(count);
      stamp(p.x,p.y);
      last=mid=p;
      return true;
    }
    const dist=Math.hypot(p.x-last.x,p.y-last.y);
    if(dist<1.1*unit())return true;
    // A local quadratic through successive midpoints softens camera jitter.
    const end={x:(p.x+last.x)*.5,y:(p.y+last.y)*.5};
    const n=Math.max(2,Math.ceil(dist/6));
    let prev=mid;
    for(let i=1;i<=n;i++){
      const t=i/n,s=1-t;
      const next={x:s*s*mid.x+2*s*t*last.x+t*t*end.x,y:s*s*mid.y+2*s*t*last.y+t*t*end.y};
      segment(prev,next);prev=next;
    }
    mid=end;last=p;
    return true;
  }
  function undo(){
    lift();
    count=strokes.pop()??0;
  }
  function clear(){lift();strokes.length=count=0}
  function update(show,dt,width){
    points.visible=show&&count>0;
    if(!points.visible)return;
    uniforms.clock.value+=dt;
    uniforms.screen.value.set(innerWidth,innerHeight);
    uniforms.unit.value=unit();
    uniforms.pixelRatio.value=width/innerWidth;
    if(dirty<count){
      position.clearUpdateRanges();
      position.addUpdateRange(3*dirty,3*(count-dirty));
      position.needsUpdate=true;
      dirty=capacity;
    }
    geometry.setDrawRange(0,count);
  }
  return {add,lift,undo,clear,update,get count(){return count}};
}
