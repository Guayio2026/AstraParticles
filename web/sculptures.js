import { createForm } from './forms.js';

export const shapes = [
  ['orb','星核'], ['saturn','土星'], ['galaxy','银河'], ['heart','心跳'],
  ['butterfly','蝴蝶'], ['flower','花开'], ['dna','双螺旋'], ['knot','环结'], ['fireworks','烟花'],
  ['phoenix','凤凰'], ['dragon','巨龙']
];
// The same seeded sculpture supplies the full scene and the thumbnail.
export function randomStream(seed=7588) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed/4294967296;
  };
}
export function makeSculpture(id, count) {
  const rng=randomStream(157+shapes.findIndex(a=>a[0]===id)*4951);
  if(id!=='orb' && id!=='saturn') return createForm(id,count,rng);
  const p=new Float32Array(count*3), TAU=Math.PI*2;
  const noise=()=>rng()+rng()+rng()-1.5;
  for(let i=0;i<count;i++){
    let x,y,z;
    const a=rng()*TAU, u=rng();
    if(id==='saturn' && u<.52) {
      // Distinct rings with a narrow gap, dust and occasional satellites.
      let r = u<.12 ? .855+.057*noise() : u<.29 ? .988+.161*noise() :
        u<.39 ? 1.159+.047*noise() : u<.505 ? 1.255+.113*noise() : 1.43+.14*noise();
      const h= .018*noise() + .007*Math.sin(5*a+r*12);
      x=r*Math.cos(a); y=h+.325*r*Math.sin(a); z=.946*r*Math.sin(a)-h;
      [x,y]=[.921*x-.39*y,.39*x+.921*y];
    } else if(id==='orb' && u < .066) {
      // Delicate inclined dust filaments around the outer shell.
      const band=i%3, r=1.06+band*.045+.009*noise();
      const tilt=[.38,.42,-.54][band], inset=[.205,.225,.28][band];
      let xx=r*Math.cos(a), yy=r*inset*Math.sin(a)+.012*noise();
      x=xx*Math.cos(tilt)-yy*Math.sin(tilt);
      y=xx*Math.sin(tilt)+yy*Math.cos(tilt);
      z=r*Math.sin(a)*.97;
    } else {
      const orb=id==='orb';
      let v=2*rng()-1;
      let ang=a;
      if(orb && u<.26){
        const s=(i%13)/13*TAU;
        ang=s+v*2.6+.26*Math.sin(v*5+s*1.8)+noise()*.025;
      }
      let r=orb ? .948 : .647;
      r*=u>.83 ? Math.pow(rng(),.42) : 1+noise()*(orb ? .012 : .024);
      if(orb && u>.26 && u<.32) r+=rng()**2*.21;
      const disk=Math.sqrt(1-v*v);
      const wave=.012*Math.sin(ang*6+v*9)*Math.cos(v*5);
      r+=wave*(orb?.3:1);
      x=r*disk*Math.cos(ang); y=r*v; z=r*disk*Math.sin(ang);
      if(!orb) [x,y]=[.921*x-.39*y,.39*x+.921*y];
    }
    p.set([x,y,z],3*i);
  }
  return p;
}
export const colors=[
  ['极光','#36ffff','#7883ff','#ff39d4'],['深海','#3cffe1','#25b9f9','#3862ff'],
  ['余烬','#ffe38c','#ff7e37','#ed165b'],['春樱','#ffecd9','#ff8abc','#b37cff'],
  ['月白','#ffffff','#c8dbf2','#879cbe'],
  ['凤火','#ffe676','#ff641b','#ef124e'],['苍龙','#ffd36a','#21f3db','#4467ee']
];
export function paintMiniature(canvas,pts,index,traits) {
  canvas.width=176; canvas.height=124;
  const ctx=canvas.getContext('2d');
  let maxX=0,maxY=0;
  for(let i=0;i<pts.length;i+=3){maxX=Math.max(maxX,Math.abs(pts[i]));maxY=Math.max(maxY,Math.abs(pts[i+1]));}
  const scale=traits ? Math.min(82/maxX,58/maxY) : Math.min(73/maxX,52/maxY);
  const rgb=colors[index].slice(1).map(s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)));
  const ramp=Array.from({length:64},(_,i)=>{
    const j=i<32?0:1, t=(i%32)/31;
    return 'rgb('+rgb[j].map((v,k)=>Math.round(v*(1-t)+rgb[j+1][k]*t)).join(',')+')';
  });
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<pts.length;i+=27){
    const x=pts[i]*scale,y=pts[i+1]*scale;
    ctx.fillStyle=ramp[Math.max(0,Math.min(63,Math.floor(traits?traits[i]*64:32+.51*(x-y))))];
    ctx.globalAlpha=traits?Math.min(1,.7*traits[i+1]):.48+.16*pts[i+2];
    const s=i%5===0?2.35:1.48;
    ctx.fillRect(88+x,62-y,s,s);
  }
}
