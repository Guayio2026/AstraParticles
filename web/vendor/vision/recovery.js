import {loadModel} from './load.js';

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

function makeSurface(w,h){
  const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d',{willReadFrequently:true,alpha:false});
}

// Estimate the useful luminance range, ignoring isolated black and white pixels.
// Only the detector input changes. The preview stays unfiltered.
function enhance(ctx,w,h,full=false){
  const image=ctx.getImageData(0,0,w,h),p=image.data;
  const bins=new Uint32Array(256);
  let n=0;
  for(let i=0;i<p.length;i+=4*17){
    bins[(p[i]*3+p[i+1]*6+p[i+2]) / 10 | 0]++;
    n++;
  }
  function percentile(q){
    let sum=0;
    for(let i=0;i<256;i++)if((sum+=bins[i])>=n*q)return i;
    return 255;
  }
  const lo=percentile(.015),hi=percentile(.993);
  if(hi-lo<4)return false;
  if(hi>179&&hi-lo>130)return !full;
  const lut=new Uint8ClampedArray(256);
  const base=Math.max(0,lo-2),gain=clamp(226/(hi-base),1,12);
  for(let i=0;i<256;i++)lut[i]=7+246*Math.pow(clamp((i-base)*gain/255,0,1),.9);
  // In a dim frame, contrast expansion also magnifies sensor noise. Apply
  // a short spatial average before the tone curve, leaving the edges intact.
  if(hi-lo<76){
    const src=p.slice(),stride=w*4;
    for(let y=stride;y<stride*(h-1);y+=stride){
      for(let x=y+4;x<y+stride-4;x+=4)for(let i=x;i<x+3;i++){
        const t=i-stride,b=i+stride;
        const sum=src[t-4]+src[t]+src[t+4]+src[i-4]+src[i]+src[i+4]+src[b-4]+src[b]+src[b+4];
        p[i]=lut[(sum+4)/9|0];
      }
    }
  }else for(let i=0;i<p.length;i+=4){
    p[i]=lut[p[i]];p[i+1]=lut[p[i+1]];p[i+2]=lut[p[i+2]];
  }
  ctx.putImageData(image,0,0);
  return true;
}

function bounds(hand,w,h){
  let left=w,right=0,top=h,bottom=0;
  for(const p of hand){
    left=Math.min(left,p.x*w);right=Math.max(right,p.x*w);
    top=Math.min(top,p.y*h);bottom=Math.max(bottom,p.y*h);
  }
  return {x:(left+right)/2,y:(top+bottom)/2,size:Math.max(right-left,bottom-top)};
}
function near(a,b,w,h){
  const p=bounds(a,w,h),q=bounds(b,w,h);
  return Math.hypot(p.x-q.x,p.y-q.y)<.46*Math.max(p.size,q.size);
}
function cropAt(target,w,h){
  const size=clamp(target.size*1.72,Math.min(w,h)*.44,Math.min(w,h));
  return {x:clamp(target.x-size/2,0,w-size),y:clamp(target.y-size/2,0,h-size),width:size,height:size};
}

// Frame differences provide a color-independent search hint for small hands.
// They never trigger gestures on their own.
function inspect(ctx,source,previous,w,h){
  ctx.drawImage(source,0,0,48,36);
  const p=ctx.getImageData(0,0,48,36).data;
  let sx=0,sy=0,sum=0,lightest=0,darkest=255;
  const bins=new Uint16Array(256);
  for(let j=0;j<48*36;j++){
    const value=(p[4*j]+2*p[4*j+1]+p[4*j+2])>>2;
    const delta=Math.max(0,Math.abs(value-previous[j])-9);
    previous[j]=value;bins[value]++;
    lightest=Math.max(value,lightest);darkest=Math.min(value,darkest);
    sum+=delta;sx+=(j%48+.5)*delta;sy+=((j/48|0)+.5)*delta;
  }
  const moving=sum>350&&sum<48*36*30?
    {x:sx/sum*w/48,y:sy/sum*h/36,size:Math.min(w,h)*.38}:null;
  let low=0,high=255,count=0;
  while(low<255&&(count+=bins[low])<9)low++;
  count=0;
  while(high>0&&(count+=bins[high])<9)high--;
  // A small, well-exposed hand against a solid wall may occupy less than
  // one percentile. Avoid throwing away that detail by rescaling the view.
  const dim=high<120||(lightest-darkest<90&&high-low<75);
  return {moving,dim,flat:high-low<4};
}

export async function createDetector(){
  const primary=await loadModel('VIDEO');
  // Keep crop coordinates out of the full-frame video tracker's history.
  let still=null,ctx=null,motion=null,disabled=false,closed=false;
  const previous=new Uint8Array(48*36);
  let prior=[],seen=-Infinity,lastTry=-Infinity,lastFull=-Infinity;
  let scan=0,follow=false,adjusted=null,checked=-Infinity,info={};
  function view(source,w,h,time){
    if(time-checked>=180){
      checked=time;
      motion??=makeSurface(48,36);
      info=inspect(motion,source,previous,w,h);
    }
    if(!info.dim||info.flat)return source;
    const width=Math.min(480,w),height=Math.round(h*width/w);
    if(!adjusted||adjusted.canvas.width!==width||adjusted.canvas.height!==height){
      adjusted=makeSurface(width,height);
    }
    adjusted.drawImage(source,0,0,width,height);
    return enhance(adjusted,width,height,true)?adjusted.canvas:source;
  }
  async function retry(source,w,h,focus){
    const moving=info.moving;
    const step=scan++%5;
    let box;
    if(focus)box=cropAt(focus,w,h);
    else if(step===3)box={x:0,y:0,width:w,height:h};
    else{
      const center={x:w*[.5,.22,.78,.5,.5][step],y:h*.5,size:Math.min(w,h)*(step===4 ? .27 : .42)};
      box=cropAt(moving||center,w,h);
    }
    const scale=Math.min(1,480/Math.max(box.width,box.height));
    const width=Math.round(box.width*scale),height=Math.round(box.height*scale);
    ctx??=makeSurface(width,height);
    if(ctx.canvas.width!==width)ctx.canvas.width=width;
    if(ctx.canvas.height!==height)ctx.canvas.height=height;
    ctx.drawImage(source,box.x,box.y,box.width,box.height,0,0,width,height);
    if(!enhance(ctx,width,height))return [];
    if(!still){
      still=await loadModel('IMAGE');
      if(closed){still.close();return []}
    }
    const result=still.detect(ctx.canvas).landmarks;
    return result.map(hand=>hand.map(p=>({
      x:(box.x+p.x*box.width)/w, y:(box.y+p.y*box.height)/h, z:p.z*box.width/w
    }))).filter(hand=>hand.length===21&&hand[9].x>=0&&hand[9].x<=1&&hand[9].y>=0&&hand[9].y<=1);
  }

  async function detect(source,time){
    const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
    let input=source;
    if(!disabled){
      try{input=view(source,w,h,time)}
      catch(error){disabled=true;follow=false;console.warn('已关闭画面增强',error)}
    }
    const recent=time-seen<340;
    // When a small hand is already localized, spend most frames on the crop.
    // Periodically check the full view as well so a second hand can join.
    const cropFirst=follow&&!info.flat&&recent&&time-lastFull<170;
    let hands=[];
    if(!cropFirst){
      hands=primary.detectForVideo(input,time).landmarks;
      lastFull=time;
    }
    const missing=recent&&hands.length<prior.length
      ?prior.find(p=>!hands.some(q=>near(p,q,w,h))):null;
    if(!disabled&&!info.flat&&(!hands.length||missing)&&(recent||time-lastTry>=190)){
      lastTry=time;
      const focus=missing?bounds(missing,w,h):null;
      try{
        const found=await retry(source,w,h,focus);
        if(closed)return [];
        for(const hand of found){
          if(hands.length>=2)break;
          if(!hands.some(p=>near(p,hand,w,h)))hands.push(hand);
        }
        follow=hands.length===1&&found.length===1;
      }catch(error){
        disabled=true;follow=false;
        console.warn('已恢复使用全画面手势识别',error);
      }
      if(cropFirst&&!hands.length){
        hands=primary.detectForVideo(source,time).landmarks;
        lastFull=time;follow=false;
      }
    }else follow=false;
    // Fast motion can produce two almost identical predictions for one hand.
    // Require both proximity and matching individual landmark positions.
    if(hands.length===2&&near(hands[0],hands[1],w,h)){
      const [a,b]=hands;
      const span=Math.max(bounds(a,w,h).size,bounds(b,w,h).size);
      const error=a.reduce((n,p,i)=>n+Math.hypot((p.x-b[i].x)*w,(p.y-b[i].y)*h),0);
      if(error<.25*span*a.length)hands=[a];
    }
    if(hands.length){
      seen=time;prior=hands;scan=0;
    }else if(!recent)prior=[];
    return hands;
  }
  return {detect,close(){closed=true;primary.close();still?.close()}};
}
