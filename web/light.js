// A faint star field, painted once per viewport. All visible content is local.
import {randomStream} from './sculptures.js';
export function skyTexture(width,height){
  const canvas=document.createElement('canvas');
  const w=canvas.width= Math.ceil(width), h=canvas.height=Math.ceil(height);
  const ctx=canvas.getContext('2d'), random=randomStream(45068);
  ctx.fillStyle='#020308';ctx.fillRect(0,0,w,h);
  function haze(x,y,s,c,v) {
    const g=ctx.createRadialGradient(x,y,0,x,y,s);
    g.addColorStop(0,'rgba('+c+','+v+')');
    g.addColorStop(.38,'rgba('+c+','+v*.45+')');g.addColorStop(1,'rgba('+c+',0)');
    ctx.fillStyle=g;ctx.fillRect(x-s,y-s,2*s,2*s);
  }
  ctx.globalCompositeOperation='lighter';
  haze(w*.39,h*.39,h*.55,'26,93,155',.116);
  haze(w*.63,h*.56,h*.48,'98,25,125',.104);
  for(let i=0;i<175;i++){
    let t=random(),x=t*w, y=h*(.67-.42*t+.08*Math.cos(10*t)+.17*(random()+random()-1));
    haze(x,y,h*(.014+random()*.125),t<.48?'33,104,148':'84,43,154',random()*.012);
  }
  const n=Math.round(w*h*.0016);
  for(let i=0;i<n;i++){
    const x=random()*w,y=random()*h, bright=random()**5, r=.27+random()*.52+bright*.47;
    const rgb=random()<.53?'160,190,255':random()<.58?'215,234,255':'221,165,255';
    ctx.fillStyle='rgba('+rgb+','+(.09+bright*.56)+')';
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    if(bright>.83)haze(x,y,6+r*2,rgb,.12);
    if(bright>.976){
      ctx.fillStyle='rgba('+rgb+',.22)';
      ctx.fillRect(x-.45,y-4,.9,8);ctx.fillRect(x-3,y-.45,6,.9);
    }
  }
  return canvas;
}

export const particlesVert=`
attribute vec3 destination, accents;
uniform float creature;
attribute vec4 seed;
uniform float t, morph, mixForm, pointPx, zoom, radius, aspect, lift;
uniform float pull, burst, holdOpen, effect, butterfly, heart, firework, orb, saturn;
uniform vec2 spin, pointer, origin;
uniform vec3 lowTone, highTone, midTone;
varying vec3 vColor;
varying float vSize;
mat2 turn(float a){ float c=cos(a),s=sin(a);return mat2(c,s,-s,c); }
void main(){
  float phase=seed.x*6.283185;
  float rate=.42+seed.w*.77;
  float m=smoothstep(.0,1.,clamp(morph*1.26-.26*seed.y,.0,1.));
  float transition=4.*m*(1.-m);
  vec3 p=mix(position,destination,m);
  vec3 randDir=vec3(cos(phase)*sqrt(1.-seed.z*seed.z),sin(phase)*sqrt(1.-seed.z*seed.z),seed.z);
  p+=randDir*transition*(.18+.59*seed.w);
  p.xy=turn(transition*(seed.w-.25)*1.6)*p.xy;
  float wing=.38*sin(t*3.55)+.075*sin(t*7.10);
  p.xz=turn(wing*sign(p.x)*butterfly)*p.xz;
  float beat=pow(max(0.,sin(t*4.3)),9.)+.4*pow(max(0.,sin(t*4.3-1.02)),15.);
  p*=1.+heart*beat*.073;
  p*=1.+.014*sin(t*.83);
  
  p*=1.+firework*.16*sin(t*2.35+length(p)*3.);
  // An undulating shell, gently turning under its orbital dust.
  float flow=sin(5.*p.x+t*1.1+2.*p.y)+cos(6.*p.y-t*.68+3.*p.z)+sin(8.*p.z+t*.5);
  p+=mix(.0075,.0026,creature)*vec3(sin(phase+t*rate),sin(t*rate*.78+seed.z*8.),cos(phase*2.+t*.61));
  p*=1.+.003*orb*flow;
  float shell=1.-smoothstep(1.007,1.051,length(p));
  p.xz=turn(orb*shell*t*.155)*p.xz;
  p.yz=turn(spin.y+.056*sin(.43*t))*p.yz;
  p.xz=turn(spin.x+.15*sin(.27*t))*p.xz;
  p.xy=turn(.035*sin(t*.4))*p.xy;
  vec3 rest=p;
  vec2 q=pointer;
  vec2 d=p.xy-q;
  float len=length(d);
  float ripple=effect*exp(-len*len*5.3);
  p.xy=q+turn(ripple*(1.15+.41*sin(t*3.)))*d*(1.+.68*ripple);
  p.z+=.28*ripple*sin(9.*len+t*3.);
  float energy=burst*(.16+seed.w*1.12)+holdOpen*(.09+.38*seed.w);
  vec3 away=normalize(p-vec3(origin,0.)+randDir*.24+vec3(.00001));
  p+=energy*away+.24*energy*randDir;
  p.xy=turn(.11*energy)*p.xy;
  float angle=mix(phase,
    floor(seed.x*3.)*2.094395+seed.y*3.9+.42*seed.w+.07*seed.z,
    step(.36,seed.w))+t*2.8;
  float ring=.188+.41*pow(seed.y,2.)+.013*sin(phase*13.);
  ring+=.145*seed.y*step(.89,seed.w);
  vec3 disk=vec3(cos(angle)*ring,sin(angle)*ring*.51+seed.z*.021,sin(angle)*ring);
  disk.xy=turn(.38)*disk.xy;
  p.xy=q+turn(pull*(.9+seed.w*1.2))*(p.xy-q);
  p=mix(p,vec3(q,0.)+disk,pull);
  float perspective=1./max(.58,1.-p.z*.105);
  vec2 xy=p.xy*zoom*perspective*radius;
  gl_Position=vec4(xy.x/aspect,xy.y+lift,0.,1.);
  float shade=clamp(.515+.42*rest.x-.335*rest.y+.099*flow+.13*(seed.x-.5),.0,1.);
  float art=creature*(1.-.3*transition);
  shade=mix(shade,clamp(accents.x+.024*flow+.027*sin(phase+t*1.6),0.,1.),art);
  shade=mix(shade,smoothstep(-.34,.38,disk.x+disk.y*.35),pull*pull);
  vec3 color=mix(lowTone,midTone,smoothstep(.08,.54,shade));
  color=mix(color,highTone,smoothstep(.49,.91,shade));
  color=mix(color,vec3(.93,.99,1.),.32*pow(seed.w,8.)+.12*ripple);
  color=mix(color,vec3(1.),accents.z*art);
  float twinkle=.83+.17*sin(t*1.7+phase*7.);
  float near=clamp(.76+.33*rest.z,.23,1.26);
  float power=(.32+.78*seed.y*seed.y)*near*twinkle;
  power*=mix(1.,accents.y,art);
  float limb=1.-smoothstep(.03,.29,abs(rest.z-.09));
  float sphereGlow=orb*(1.-transition)*(1.-pull);
  power*=mix(1.,.86+limb*1.04,sphereGlow);
  color=mix(color,vec3(.86,.98,1.),sphereGlow*limb*.115);
  float flare=pow(seed.x,18.);
  power*=mix(1.,.21,pull)*(1.+energy*.74+.45*transition);
  power*=1.-.53*saturn*smoothstep(.58,.85,-rest.z)*(1.-smoothstep(.52,.68,length(rest.xy)));
  vColor=color*power*(1.+.34*flare)*mixForm;
  vSize=pointPx*(.52+.82*seed.w+flare*.52)*perspective*pow(zoom,.42)*(1.+.35*burst);
  gl_PointSize=clamp(vSize*mix(1.,.88+accents.z*.23,art),1.5,23.);
}
`;
export const particlesFrag=`
varying vec3 vColor;
varying float vSize;
void main(){
  vec2 v=gl_PointCoord*2.-1.;
  float r2=dot(v,v);
  if(r2>1.) discard;
  float glow=exp(-r2*19.)*.98+.164*exp(-r2*4.8);
  gl_FragColor=vec4(vColor*glow,1.);
}
`;
export const screenVert=`varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`;
export const blurFrag=`
varying vec2 vUv;uniform sampler2D src; uniform vec2 dir;
void main(){
 vec3 r=texture2D(src,vUv).rgb*.227027;
 r+=(texture2D(src,vUv+dir*1.384615).rgb+texture2D(src,vUv-dir*1.384615).rgb)*.316216;
 r+=(texture2D(src,vUv+dir*3.230769).rgb+texture2D(src,vUv-dir*3.230769).rgb)*.070270;
 gl_FragColor=vec4(r,1.);
}`;
export const composeFrag=`
varying vec2 vUv;
uniform sampler2D dust, haze, cloud, sky;
uniform float glow, stars, t;
void main(){
 vec2 uv=vUv;
 vec3 core=texture2D(dust,uv).rgb;
 vec3 bloom=texture2D(haze,uv).rgb*.82+texture2D(cloud,uv).rgb;
 vec2 starUv=.992*uv+.004+.0025*vec2(cos(.073*t),sin(.081*t));
 vec3 background=texture2D(sky,starUv).rgb*stars;
 vec3 result=core*1.19+bloom*glow;
 // Compress the highlights, preserving the saturated glow around each point.
 result=1.-exp(-result*1.29);
 gl_FragColor=vec4(result+background,1.);
}`;
