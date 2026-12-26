import {$, icon} from './ui.js';

// Landmarks have been mirrored in hands.js. Only the raw video needs CSS mirroring.
const bones=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
export const gestures={
  none:['等待手势','把手放入画面'],pinch:['捏合','时间定格'],palm:['张开手掌','粒子爆发'],
  point:['伸出食指','指尖引力'],peace:['V 手势','切换造型'],heart:['双手比心','切换爱心'],
  two:['双手','缩放造型'],fist:['握拳','引力漩涡']
};

export function createPreview(state,ui) {
  const box=$('preview'), body=$('camBody'), video=$('video'), feed=$('feed'), msg=$('camMsg');
  const modeLabel=$('camState'), result=$('tracking'), action=$('camAction');
  const canvas=$('skeleton'), ctx=canvas.getContext('2d');
  const toggle=$('camToggle'), size=$('camSize'), start=$('camStart');
  let mode='off', hands=[], gesture='none', large=false, streaming=false, recovering=false;
  const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  function draw(){
    const w=canvas.width,h=canvas.height, unit=Math.max(w/640,h/480);
    ctx.clearRect(0,0,w,h);
    ctx.lineJoin=ctx.lineCap='round';
    for(const [i,hand] of hands.entries()){
      const ink=i?'#ffc772':'#64ffed';
      ctx.beginPath();
      for(const chain of bones){
        const v=hand[chain[0]];
        ctx.moveTo(v.x*w,v.y*h);
        for(let j=1;j<chain.length;j++)ctx.lineTo(hand[chain[j]].x*w,hand[chain[j]].y*h);
      }
      ctx.lineWidth=8*unit;ctx.strokeStyle='#04092091';ctx.stroke();
      ctx.lineWidth=3.8*unit;ctx.strokeStyle=ink;ctx.stroke();
      for(let k=0;k<hand.length;k++){
        const {x,y}=hand[k];
        ctx.beginPath();ctx.arc(x*w,y*h,(k>0&&k%4===0?7.6:5)*unit,0,Math.PI*2);
        ctx.strokeStyle='#10192b';ctx.lineWidth=2.4*unit;ctx.stroke();
        ctx.fillStyle=k%4===0?ink:'#fff';ctx.fill();
      }
    }
  }
  function renderStatus(){
    const n=hands.length;
    if(recovering){
      box.classList.remove('detected');
      text(modeLabel,'正在重新定位');text(result,'跟踪中断');text(action,'保持手部入镜');
      return;
    }
    const detected=gesture!=='none'&&n;
    const [label,note]=state.writing
      ? (n ? (state.penDown?['正在书写','张掌抬笔']:['已抬笔','伸食指写字']):['等待手势','伸食指写字'])
      : detected?gestures[gesture]:n?['已看到手','请做出手势']:gestures.none;
    text(modeLabel,state.showCam?(n?'检测到 '+n+' 只手':'摄像头已开启'):(state.writing&&n?label:detected?label+' · '+note:n?'已看到手':'等待手势'));
    text(result,label); text(action,note);
    if(box.dataset.gesture!==gesture)box.dataset.gesture=gesture;
    box.classList.toggle('detected',n>0);
  }
  function layout(){
    const on=mode==='on', loading=mode==='loading';
    box.dataset.state=mode;
    box.classList.toggle('big',large&&on&&state.showCam);
    box.classList.toggle('folded',on&&!state.showCam);
    size.hidden=!on||!state.showCam;
    toggle.hidden=!on;
    start.hidden=on||loading;
    start.textContent=mode==='error'?'重试':'开启识别';
    body.hidden=!state.showCam||!(on||loading&&streaming);
    msg.hidden=mode!=='error'&&(!loading||streaming);
    size.setAttribute('aria-pressed',large);
    toggle.setAttribute('aria-expanded',state.showCam);
    size.title=large?'还原预览':'放大预览';size.setAttribute('aria-label',size.title);
    toggle.title=state.showCam?'收起预览，继续识别':'展开预览';toggle.setAttribute('aria-label',toggle.title);
    icon(toggle,state.showCam?'up':'down');icon(size,large?'minimize':'expand');
    if(on){
      renderStatus();
      if(state.showCam)draw();
    }else{
      box.dataset.gesture='none';
      box.classList.remove('detected');
      text(modeLabel,loading?(streaming?'正在加载手势模型':'等待摄像头授权'):mode==='error'?'摄像头暂不可用':'摄像头未开启');
      text(result,loading?'正在准备识别':'等待手势');text(action,loading?'本地处理':'把手放入画面');
    }
  }
  function fit(){
    if(!video.srcObject||!video.videoWidth||!video.videoHeight)return;
    const ratio=video.videoWidth/video.videoHeight;
    canvas.width=640;canvas.height=Math.round(640/ratio);
    box.style.setProperty('--feedRatio',String(ratio));
    streaming=true;layout();
  }
  // Keep the next-shape button below the preview on short screens.
  function placeArrows(){
    if(mode==='on'&&state.showCam&&!large){
      $('chrome').style.setProperty('--previewBottom',box.getBoundingClientRect().bottom+'px');
    }
  }
  new ResizeObserver(placeArrows).observe(box);
  window.addEventListener('resize',placeArrows);
  video.addEventListener('loadedmetadata',fit);
  video.addEventListener('resize',fit);
  size.onclick=()=>{large=!large;layout()};
  toggle.onclick=()=>{state.showCam=!state.showCam;ui.syncSettings();layout()};
  window.addEventListener('previewchange',layout);
  function setMode(value,reason=''){
    mode=value;
    if(value!=='on'){
      hands=[];gesture='none';large=false;streaming=false;recovering=false;draw();
    }
    if(value==='off'||value==='error'){state.showCam=false;ui.syncSettings()}
    text(msg,value==='error'?reason:'请在浏览器中允许访问摄像头。画面只在本机处理。');
    layout();
  }
  function frame(data){
    recovering=!!data?.recovering;
    hands=data?.landmarks??[];gesture=data?.gesture??'none';
    if(mode!=='on')return;
    renderStatus();if(state.showCam&&!state.compact)draw();
  }
  return {setMode,frame};
}
