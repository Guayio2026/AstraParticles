import {$,toast} from './ui.js';

export function createWriting(stage, trail) {
  const {ink,state:s}=stage;
  const undo=$('undoInk'),clear=$('clearInk'),button=$('write');
  let cursor=null, locked=false, lastHand=0, interrupted=false;
  function sync(){
    undo.disabled=clear.disabled=!ink.count;
  }
  function lift(){
    if(s.penDown)ink.lift();
    s.penDown=false;interrupted=false;
  }
  function stop(){
    lift();cursor=null;lastHand=0;locked=false;
    trail.clearRect(0,0,innerWidth,innerHeight);
  }
  function toggle(){
    stop();s.writing=!s.writing;
    button.setAttribute('aria-pressed',s.writing);
    const label=s.writing?'退出写字':'粒子写字';
    button.querySelector('span').textContent=label;
    button.setAttribute('aria-label',label);button.title=label+'（W）';
    $('inkTools').hidden=!s.writing;
    sync();
  }
  function edit(all){
    if(!s.writing||!ink.count)return;
    locked=!!s.penDown;
    lift();
    if(all)ink.clear();else ink.undo();
    sync();
  }
  undo.onclick=()=>edit(false);
  clear.onclick=()=>edit(true);
  function sample(x,y,down,now,hand){
    if(!down){lift();locked=false}
    if(down&&!locked){
      s.px=x;s.py=y;
      const first=!ink.count;
      if(!ink.add(x,y)){
        lift();locked=true;
        toast('笔迹已满，可以保存画面后清空继续写');
      }else{
        s.penDown=true;
        if(first)sync();
      }
    }
    cursor={x,y,now,hand};
  }
  function fromHand(data,now){
    // Wait briefly for a nearby fingertip. Never draw predicted positions.
    if(data.recovering&&lastHand&&s.penDown&&now-lastHand<165&&!document.hidden&&!$('manual').open){
      interrupted=true;
      return;
    }
    const tip=data.landmarks?.length===1&&data.landmarks[0][8];
    if(!tip||$('manual').open||document.hidden){
      if(lastHand)stop();
      return;
    }
    // Track landmark 8 directly. The regular gesture filter also tracks palm
    // centers and would otherwise draw a spurious tail when opening the hand.
    let x=tip.x,y=tip.y;
    const dt=now-lastHand;
    const down=!!data.penDown&&data.gesture==='point';
    if(cursor?.hand&&lastHand){
      const distance=Math.hypot((x-cursor.x)*innerWidth,(y-cursor.y)*innerHeight);
      if(dt>260||distance>Math.max(innerWidth,innerHeight)*.22||
         (interrupted&&(dt>225||Math.hypot(x-cursor.x,y-cursor.y)>.075))){
        lift();
      }else if(s.penDown===down){
        const gain=1-Math.exp(-dt/(distance<9?90:distance<32?49:22));
        x=cursor.x+gain*(x-cursor.x);y=cursor.y+gain*(y-cursor.y);
      }
    }
    interrupted=false;lastHand=now;
    sample(x,y,down,now,true);
  }
  function pointer(x,y,down){
    if(lastHand)stop();
    sample(x,y,down,performance.now(),false);
  }
  function draw(now){
    if(!cursor)return;
    trail.clearRect(0,0,innerWidth,innerHeight);
    const age=now-cursor.now;
    if(cursor.hand&&age>280)lift();
    if(age>520){cursor=null;return}
    const x=cursor.x*innerWidth,y=cursor.y*innerHeight;
    const r=s.penDown?9:12;
    trail.save();
    trail.globalCompositeOperation='source-over';
    trail.globalAlpha=Math.min(1,(520-age)/200);
    trail.strokeStyle=s.penDown?'#fff':'#8efbf5';
    trail.fillStyle=s.penDown?'#fff':'#8efbf5';
    trail.shadowColor='#53e7ff';trail.shadowBlur=8;
    trail.lineWidth=1.5;
    trail.beginPath();trail.arc(x,y,r,0,Math.PI*2);trail.stroke();
    trail.beginPath();trail.arc(x,y,s.penDown?3.5:2.2,0,Math.PI*2);trail.fill();
    trail.restore();
  }
  return {toggle,stop,fromHand,pointer,draw,edit};
}
