import {shapes,colors,paintMiniature} from './sculptures.js';
export const $=id=>document.getElementById(id);
const marks={
  pen:'<path d="m15 5 4 4M4 20l4.6-1.1L21 6.5a1.6 1.6 0 0 0 0-2.2L19.7 3a1.6 1.6 0 0 0-2.2 0L5.1 15.4 4 20Z"/><path d="M13 21h8"/>',
  undo:'<path d="m9 5-5 5 5 5M4 10h10.5a5 5 0 0 1 0 10H12"/>',
  erase:'<path d="M8 20 2.9 15a2 2 0 0 1 0-2.8l9.3-9.3a2 2 0 0 1 2.8 0l5.1 5.2a2 2 0 0 1 0 2.8L11 20H8Zm-2-11 8 8M11 20h11"/>',
  up:'<path d="m6 15 6-6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  minimize:'<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  capture:'<path d="M8 7l1.6-3h5l1.6 3H20q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2z"/><circle cx="12" cy="13" r="4"/>',
  sliders:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
  hand:'<path d="M6 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v9l1.25-2a1.6 1.6 0 0 1 2.65 1.8L18 20a5 5 0 0 1-4 2h-3q-4 0-6-4l-3-6a1.5 1.5 0 0 1 2.7-1.3L6 13Z" transform="translate(24 0) scale(-1 1)"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.25 9c.1-3.5 5.8-3.5 5.6 0 0 2.2-2.85 2.2-2.85 4.6M12 17h.01"/>',
  soundOff:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q5 6 0 12"/>',
  left:'<path d="m14.5 6-6 6 6 6"/>',right:'<path d="m9.5 6 6 6-6 6"/>',
  reset:'<path d="M4 4v6h6M4 10a8.4 8.4 0 1 1 .6 6"/>',
  mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  play:'<circle cx="12" cy="12" r="9.5"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke-width="1"/>',
  pause:'<circle cx="12" cy="12" r="9.5"/><path d="M10 9v6m4-6v6" stroke-width="2"/>',
};
export function icon(element,id){
  element.querySelector('svg')?.remove();
  element.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true">'+marks[id]+'</svg>');
}
document.querySelectorAll('[data-icon]').forEach(b=>icon(b,b.dataset.icon));
let timer;
export function toast(message,ms=2400){
  $('toast').textContent=message;$('toast').hidden=false;clearTimeout(timer);
  timer=setTimeout(()=>$('toast').hidden=true,ms);
}

export function setupUI(stage,select){
  const s=stage.state;
  const tiles=shapes.map(([id,name],i)=>{
    const b=document.createElement('button');b.className='form';b.dataset.id=id;
    b.title=name+'（'+(i<9?i+1:i===9?'0':'−')+'）';
    b.innerHTML='<canvas aria-hidden="true"></canvas><span>'+name+'</span>';
    b.onclick=()=>select(i);
    $('forms').appendChild(b);
    return b;
  });
  function syncShape(smooth=true) {
    tiles.forEach((el,i)=>el.setAttribute('aria-pressed',s.index===i));
    $('title').textContent=shapes[s.index][1];
    syncSwatches();
    const current=tiles[s.index];
    if($('forms').scrollWidth>$('forms').clientWidth)current.scrollIntoView({block:'nearest',inline:'center',behavior:smooth?'smooth':'instant'});
  }
  const swatches=colors.map(([name,...colors],i)=>{
    const b=document.createElement('button');b.className='swatch';b.setAttribute('aria-label',name);b.title=name;
    const c=document.createElement('canvas');c.width=c.height=70;
    const ctx=c.getContext('2d'),grad=ctx.createLinearGradient(4,4,66,66);
    colors.forEach((color,j)=>grad.addColorStop(j*.5,color));ctx.fillStyle=grad;ctx.fillRect(0,0,70,70);
    b.appendChild(c);b.onclick=()=>{stage.setColor(i);syncColor()};$('palettes').appendChild(b);
    return b;
  });
  function syncColor(){
    tiles.forEach((b,i)=>{
      const choice=stage.colorFor(i);
      if(b.dataset.palette===String(choice))return;
      b.dataset.palette=choice;
      paintMiniature(b.firstChild,stage.samples[i],choice,stage.rigs[i]?.traits);
    });
    syncSwatches();
  }
  function syncSwatches(){
    swatches.forEach((el,i)=>el.setAttribute('aria-pressed',s.palette===i));
    $('paletteName').textContent=colors[s.palette][0];
  }
  const fields=[];
  for(const [prop,label,min,max] of [
    ['zoom','造型大小',.55,1.75],['glow','辉光强度',0,2],['speed','流动速度',.1,2],
    ['power','爆发力度',.3,2],['autoRotate','自动旋转'],['stars','星空背景'],['showCam','展开摄像头预览']
  ]){
    const div=document.createElement('label');
    if(min===undefined){
      div.className='row';div.innerHTML=label+'<input type="checkbox">';
      $('options').appendChild(div);
    } else {
      div.className='field';div.innerHTML='<span class="row">'+label+'<output></output></span><input type="range" min="'+min+'" max="'+max+'" step="0.01">';
      $('sliders').appendChild(div);
    }
    const input=div.querySelector('input');
    input.setAttribute('aria-label',label);
    function update(){
      if(min===undefined)input.checked=s[prop];
      else {input.value=s[prop];div.querySelector('output').value=Math.round(s[prop]*100)+'%'}
    }
    input.oninput=()=>{s[prop]=min===undefined?input.checked:+input.value;update();
      if(prop==='showCam')window.dispatchEvent(new Event('previewchange'));
    };
    fields.push(update);
  }
  function syncSettings(){fields.forEach(fn=>fn())}
  $('reset').onclick=()=>{stage.reset();window.dispatchEvent(new Event('previewchange'));syncSettings();syncColor();toast('已恢复默认画面')};
  function panel(open){
    $('panel').hidden=!open;
    $('adjust').setAttribute('aria-expanded',open);
  }
  $('adjust').onclick=()=>panel($('panel').hidden);
  $('dismiss').onclick=()=>panel(false);
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#panel,#adjust')&&!$('panel').hidden)panel(false);
  });
  $('guide').onclick=()=>{panel(false);$('manual').showModal()};
  $('close').onclick=()=>$('manual').close();
  $('manual').addEventListener('click',e=>{if(e.target===$('manual')){
    const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)e.target.close();
  }});
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{toast('浏览器未允许全屏，可试试 F11')}
  };
  document.addEventListener('fullscreenchange',()=>{
    const active=!!document.fullscreenElement;
    icon($('full'),active?'minimize':'expand');
    $('full').title=(active?'退出全屏':'全屏')+'（F）';
    $('full').setAttribute('aria-label',active?'退出全屏':'全屏');
  });
  syncColor();syncShape(false);syncSettings();
  return {syncShape,syncSettings,panel};
}

export function setupSound(){
  let audio=null,on=false;
  function effect(kind){
    if(!on||!audio)return;
    const ctx=audio,g=ctx.createGain(),filter=ctx.createBiquadFilter(),noise=ctx.createBufferSource();
    const length=kind==='burst'?.74:.39;
    const sample=ctx.createBuffer(1,Math.floor(ctx.sampleRate*length),ctx.sampleRate),channel=sample.getChannelData(0);
    for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
    noise.buffer=sample;
    filter.type='bandpass';filter.Q.value=kind==='pull'?4:1.45;
    const t=ctx.currentTime;
    filter.frequency.setValueAtTime(kind==='burst'?2200:180,t);
    filter.frequency.exponentialRampToValueAtTime(kind==='burst'?80:kind==='pull'?950:2300,t+length);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(kind==='burst'?.32:.17,t+.05);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    noise.connect(filter).connect(g).connect(ctx.destination);noise.start();noise.onended=()=>g.disconnect();
  }
  $('sound').onclick=async()=>{
    try{
      audio??=new AudioContext();await audio.resume();on=!on;
      icon($('sound'),on?'sound':'soundOff');
      $('sound').title=on?'关闭音效':'开启音效';
      $('sound').setAttribute('aria-label',$('sound').title);$('sound').setAttribute('aria-pressed',on);
      effect('swap');
    }catch{toast('浏览器无法播放音效')}
  };
  return effect;
}
