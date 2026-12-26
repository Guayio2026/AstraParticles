import {createWriting} from './writing.js';
import {buildStage} from './stage.js';
import {shapes,colors} from './sculptures.js';
import {createPreview,gestures} from './preview.js';
import {createCameraPicker} from './cameras.js';
import {createTracker} from './hands.js';
import {$,toast,icon,setupUI,setupSound} from './ui.js';

const canvas=$('stage'),stage=buildStage(canvas),s=stage.state;

const playEffect=setupSound();
const ui=setupUI(stage,select);
const camPreview=createPreview(s,ui);
const max=shapes.length, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
let autoplay=false,nextSlide=0;
let cameraMode='off', cameraToken=0, latest=null, lastSeen=0, cameraGesture='none',lastSwitch=-1000;
let drag=0,hover=0,prevX=0,prevY=0;
const touch=matchMedia('(pointer: coarse)').matches;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(reduceMotion){s.autoRotate=false;s.speed=.4;ui.syncSettings()}
const trail=$('trail').getContext('2d');
let traces=[];
const writer=createWriting(stage,trail);
$('write').onclick=()=>{
  drag=hover=0;traces.length=0;writer.toggle();
  s.gesture='none';
  camPreview.frame(latest);hint();
  $('toast').hidden=true;
};
function hint(){
  const on=cameraMode==='on';
  if(s.writing){
    icon($('activity'),'pen');
    $('hintText').textContent=on?'只伸食指写字 · 张掌抬笔':touch?'拖动写字 · 松开抬笔':'拖动写字 · 开启手势可隔空写字';
    return;
  }
  icon($('activity'),on||touch?'hand':'mouse');
  $('hintText').textContent=on ? (cameraGesture==='none'?'握拳聚拢，张掌爆发，V 手势换造型':gestures[cameraGesture].join(' · ')) :
    cameraMode==='starting'?'请允许摄像头权限，正在加载本地模型…':touch?'长按聚拢，松开爆发':'按住聚拢，松开爆发  ·  滚轮缩放';
}
function select(i){
  const index=(i+max)%max;
  if(index!==s.index){stage.change(index);playEffect('swap');ui.syncShape()}
  nextSlide=performance.now()+9500;
}
function setPlay(on){
  autoplay=on;nextSlide=performance.now()+9500;
  $('play').setAttribute('aria-pressed',on);
  $('play').querySelector('span').textContent=on?'停止轮播':'自动轮播';
  $('play').title=on?'停止轮播（A）':'自动轮播（A）';
  icon($('play'),on?'pause':'play');
}
$('play').onclick=()=>setPlay(!autoplay);
$('prev').onclick=()=>select(s.index-1);
$('next').onclick=()=>select(s.index+1);
function explode(){stage.burst();playEffect('burst')}
function cameraUI(mode,reason){
  cameraMode=mode;
  const on=mode==='on';
  $('camera').querySelector('span').textContent=on?'关闭摄像头':mode==='starting'?'取消开启':'开启手势';
  $('camera').setAttribute('aria-pressed',on);
  $('camera').title=on?'停止识别并关闭摄像头':'摄像头画面仅在本机处理';
  camPreview.setMode(mode==='starting'?'loading':mode,reason);
  hint();
}
function stopCamera(reason){
  if(s.writing&&!drag)writer.stop();
  cameraToken++;tracker.stop();
  latest=null;cameraGesture='none';s.gesture='none';
  cameraUI(reason?'error':'off',reason);
}
const picker=createCameraPicker($('camDevice'),()=>{
  if(cameraMode==='on'||cameraMode==='starting'){
    stopCamera();
    startCamera();
  }else if(cameraMode==='error'){
    cameraUI('off');
  }
});
const tracker=createTracker($('video'),data=>{
  if(data.gesture==='lost'){stopCamera('请检查连接并重试。');toast('摄像头已断开，已切回鼠标控制。',4000);return}
  const now=performance.now();
  latest=data;lastSeen=now;
  const g=data.gesture;
  if(s.writing){
    if(!drag)writer.fromHand(data,now);
    cameraGesture=g;camPreview.frame(data);return;
  }
  camPreview.frame(data);
  if(g!==cameraGesture){
    if(g==='palm')explode();
    if(g==='fist')playEffect('pull');
    if(g==='peace'&&now-lastSwitch>1050){select(s.index+1);lastSwitch=now}
    if(g==='heart')select(shapes.findIndex(a=>a[0]==='heart'));
    cameraGesture=g;hint();
  }
},picker.open);
$('camStart').onclick=$('camera').onclick=()=>{
  if(cameraMode==='on'||cameraMode==='starting')stopCamera();
  else startCamera();
};
async function startCamera(){
  const token=++cameraToken;
  cameraUI('starting');
  try{
    await tracker.start();
    if(cameraToken!==token)return;
    cameraUI('on');toast(s.writing?'只伸食指写字，张开手掌抬笔':'已开启本地手势识别，试试握拳再张开手掌',1850);
  }catch(err){
    if(cameraToken!==token)return;
    const reason={
      NoComputerCamera:'未找到可用的电脑摄像头。请检查连接，或在上方列表中手动选择。',
      OverconstrainedError:'所选摄像头已不可用，请重新选择设备。',
      AbortError:'无法连接摄像头，请检查设备后重试。',
      NotAllowedError:'未获得摄像头权限，可在地址栏的网站设置中允许后重试。',NotFoundError:'未检测到摄像头，请检查设备连接。',NotReadableError:'摄像头可能正被其他程序占用，请关闭占用程序后重试。',NotSupportedError:'请从 Astra.exe 启动后使用 Chrome 或 Edge。'};
    const message=reason[err.name]||'手势模型加载失败，请检查项目文件后重试。';
    stopCamera(message);picker.refresh();
    toast(message+' 仍可用鼠标体验。',4100);
    console.warn('Camera',err.name,err.message);
  }
}
window.addEventListener('pagehide',()=>stopCamera());
function pointer(e){
  s.px=clamp(e.clientX/innerWidth,0,1);s.py=clamp(e.clientY/innerHeight,0,1);
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);drag=e.button===2?2:1;
  prevX=e.clientX;prevY=e.clientY;pointer(e);hover=0;
  if(s.writing){writer.stop();if(drag===1)writer.pointer(s.px,s.py,true)}
  else if(drag===1)playEffect('pull');
});
canvas.addEventListener('pointermove',e=>{
  if(!e.isPrimary)return;
  if(drag===2){
    s.spinX+=(e.clientX-prevX)*.009;s.spinY+=(e.clientY-prevY)*.009;
    prevX=e.clientX;prevY=e.clientY;
  }else {
    if(s.writing){
      if(drag===1){pointer(e);writer.pointer(s.px,s.py,true)}
      return;
    }
    if(!drag&&cameraGesture!=='none')return;
    pointer(e);hover=performance.now()+425;
  }
});
canvas.addEventListener('pointerup',e=>{
  if(!e.isPrimary)return;
  if(drag===1){
    pointer(e);
    if(s.writing){writer.pointer(s.px,s.py,true);writer.pointer(s.px,s.py,false)}
    else explode();
  }
  drag=0;hover=0;
});
function cancelInput(){drag=hover=0;if(s.writing)writer.stop()}
canvas.addEventListener('pointercancel',cancelInput);
window.addEventListener('blur',cancelInput);
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  s.zoom=clamp(s.zoom*Math.exp(-e.deltaY*.0011),.55,1.75);ui.syncSettings();
},{passive:false});
canvas.addEventListener('dblclick',()=>{if(s.writing)return;s.spinX=s.spinY=0;s.zoom=1;ui.syncSettings();toast('已复位视角',1300)});
function compact(on){
  s.compact=on;$('chrome').setAttribute('aria-hidden',on);$('chrome').inert=on;
  ui.panel(false);stage.resize();if(on)toast('按 H 或 Esc 恢复界面',1800);
}
$('snapshot').onclick=()=>{
  stage.draw(0);
  canvas.toBlob(blob=>{
    if(!blob){toast('保存失败，请重试');return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='Astra-'+shapes[s.index][1]+'-'+Date.now()+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    toast('已生成 PNG，画面不含摄像头和界面',2500);
  },'image/png');
};
document.addEventListener('keydown',e=>{
  if($('manual').open||e.repeat)return;
  if(e.key==='Escape'){ui.panel(false);if(s.compact)compact(false);return}
  if(e.target.matches('input, select'))return;
  if(s.writing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();writer.edit(false);return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===' '&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
  if(/^\d$/.test(e.key)&&+e.key>0){select(+e.key-1);return}
  switch(e.key.toLowerCase()){
    case '0':select(shapes.findIndex(([id])=>id==='phoenix'));break;
    case '-':case '−':select(shapes.findIndex(([id])=>id==='dragon'));break;
    case 'arrowleft':select(s.index-1);break;
    case 'arrowright':select(s.index+1);break;
    case 'w':$('write').click();break;
    case 'delete':if(!s.writing)return;writer.edit(true);break;
    case 'a':setPlay(!autoplay);break;
    case ' ':explode();break;
    case 'h':compact(!s.compact);break;
    case 'f':$('full').click();break;
    case 'p':$('snapshot').click();break;
    case '?':$('guide').click();break;
    default:return;
  }
  e.preventDefault();
});
function drawTail(now){
  if(!traces.length&&s.gesture!=='point')return;
  trail.clearRect(0,0,innerWidth,innerHeight);
  if(s.gesture==='point')traces.push({x:s.px*innerWidth,y:s.py*innerHeight,born:now});
  while(traces.length&&now-traces[0].born>390)traces.shift();
  trail.globalCompositeOperation='lighter';
  for(let i=0;i<traces.length;i++){
    const p=traces[i],f=1-(now-p.born)/390;
    trail.globalAlpha=f*.74;trail.strokeStyle=colors[s.palette][f>.6?1:3];trail.lineWidth=1.9*f;
    if(i>0&&Math.hypot(traces[i-1].x-p.x,traces[i-1].y-p.y)<150){
      trail.beginPath();trail.moveTo(traces[i-1].x,traces[i-1].y);trail.lineTo(p.x,p.y);trail.stroke();
    }
    trail.fillStyle=trail.strokeStyle;trail.beginPath();
    trail.arc(p.x+Math.sin(p.born)*18*(1-f),p.y+Math.cos(p.born)*16*(1-f),f*2,0,6.29);trail.fill();
  }
}
function resize(){stage.resize();trail.canvas.width=innerWidth;trail.canvas.height=innerHeight;ui.syncShape(false)}
let resizeTimer;
window.addEventListener('resize',()=>{cancelInput();clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,95)});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopCamera();$('error').hidden=false});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
let then=0,samples=0,began=0;
function frame(now){
  const dt=then?Math.min(.11,(now-then)*.001):.016;then=now;
  if(autoplay&&now>=nextSlide&&!$('manual').open&&s.gesture!=='pinch')select(s.index+1);
  if(cameraMode==='on'&&latest&&now-lastSeen>1050){
    latest=null;cameraGesture='none';if(s.writing&&!drag)writer.stop();camPreview.frame(null);hint();
  }
  if(s.writing)s.gesture=s.penDown?'point':'none';
  else if(drag) s.gesture=drag===1?'fist':'none';
  else if(latest&&cameraGesture!=='none'&&now-lastSeen<850){
    s.gesture=cameraGesture;s.px=latest.x;s.py=latest.y;s.spread=latest.spread;
  }else s.gesture=hover>now?'point':'none';
  stage.draw(dt);
  if(s.writing)writer.draw(now);else drawTail(now);
  if(!document.hidden&&s.ratio>.63){
    if(!began)began=now;
    samples++;
    if(now-began>3700){
      const fps=samples*1000/(now-began);
      if(fps<23){s.ratio=Math.max(.62,s.ratio*.79);stage.resize()}
      samples=began=0;
    }
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{cancelInput();samples=began=then=0});
// Direct local links can show a chosen form without starting the camera.
function openShape(){
  const requested=location.hash.slice(1).toLowerCase();
  const index=shapes.findIndex(([id])=>id===requested);
  if(index>=0)select(index);
}
window.addEventListener('hashchange',openShape);
resize();cameraUI('off');openShape();requestAnimationFrame(frame);
