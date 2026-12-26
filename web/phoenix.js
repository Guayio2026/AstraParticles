// 朱羽。沿三次贝塞尔曲线铺设羽轴、羽片和绒边，再将点绑定到分段翼骨及尾翎。
const { PI, sin, cos, sqrt, hypot, floor, abs } = Math;
const TAU = 2 * PI;
const cap = x => Math.min(1, Math.max(0, x));
const smooth = t => (t = cap(t), t * t * (3 - 2 * t));
const mix = (a, b, t) => a + t * (b - a);
const SPAN = 1.52, JOINTS = 248, TRAIL = 84;
const SWEEP = TAU / 3.4;

function bezier(a,b,c,d,t) {
  const s = 1 - t;
  return s*s*s*a + 3*s*t*(s*b + t*c) + t*t*t*d;
}

// 主飞羽的羽尖位置、基部宽度及卷曲量。
const flight = [
  [.84,.967,.042,.18], [1.055,.995,.055,.202], [1.255,.954,.064,.212],
  [1.401,.841,.071,.196], [1.468,.708,.075,.17], [1.481,.531,.074,.147],
  [1.448,.355,.077,.142], [1.374,.184,.074,.135], [1.268,.032,.073,.129],
  [1.129,-.088,.069,.125], [.986,-.183,.066,.123], [.854,-.258,.064,.116],
  [.72,-.304,.061,.10], [.594,-.317,.059,.10], [.479,-.296,.053,.09],
  [.374,-.258,.047,.078], [.282,-.203,.04,.079]
];

// 羽翎均从尾椎舒展，内层垂下，外层沿纤细弧线反卷。
// 每行给出横截面半宽、采样权重、侧向弯曲幅度和两段首尾相切的曲线。
const fans = [
  [.062,1.13,.09, .018,-.12, .079,-.38, .029,-.515, .079,-.64, .129,-.765, .177,-.85, .044,-1.015],
  [.053,1.14,.14, .034,-.12, .111,-.399,.279,-.454,.264,-.614, .249,-.774,.207,-.942,.473,-.993],
  [.046,1.27,.16, .038,-.15,.19,-.383,.385,-.386,.456,-.614, .527,-.842,.518,-.86,.773,-.895],
  [.028,.94,.12,  .074,-.16,.177,-.358,.528,-.381,.697,-.593, .866,-.805,1.029,-.751,1.021,-.594],
  [.012,.76,.13,  .068,-.12,.197,-.425,.519,-.463,.69,-.57, .861,-.677,1.054,-.677,1.205,-.484],
  [.01,.49,.23,  .11,-.08,.163,-.323,.433,-.366,.592,-.619, .751,-.872,.852,-.841,.92,-.897]
];

function wingPlumes() {
  const all = [];
  function add(x,y, a,b, c,d, e,f, width, weight, layer) {
    all.push({p:[x,y,a,b,c,d,e,f], width, weight, layer});
  }
  flight.forEach(([x,y,w,curl],i) => {
    const k = i/(flight.length-1);
    const a = .088 + .395*(1-k**1.55);
    const b = .125 + .168*(1-k**1.65);
    const dx = x-a, dy = y-b;
    add(a,b, a+dx*.34,b+dy*.49-.018, a+dx*.89,y-.31*dy-curl, x,y,
      w*.68,hypot(dx,dy)*(.75+4*w),0);
  });
  for (let j=0;j<2;j++) {
    const n = j ? 8 : 11;
    for (let i=0;i<n;i++) {
      const k = i/(n-1);
      const x = .079 + (j?.119:.209)*(1-k);
      const y = .13 + (j?.075:.123)*(1-k**2);
      const ex = (j?.396:.747) * (1-k**1.43) + .16;
      const ey = (j?.418:.60) - (j?.499:.745)*sin(k*PI*.52);
      const dx = ex-x,dy=ey-y;
      add(x,y, x+dx*.31,y+.1+.18*dy, x+dx*.71,ey-.036-.08*dy,
        ex,ey, (j?.028:.036)*(1-.25*k), hypot(dx,dy)*(j?.63:.87), j+1);
    }
  }
  // 迎风的翅膀前缘由明亮的长羽勾勒。
  add(.039,.163,.244,.35,.372,.163,.712,.675,.049,.82,3);
  add(.049,.136,.194,.327,.432,.222,.595,.553,.022,.414,3);
  add(.049,.115,.315,.288,.301,.228,.493,.425,.029,.445,3);
  return all;
}

function weighted(items, value) {
  let total = 0;
  const edges = items.map((v,i) => total += value(v,i));
  return random => {
    const x = total*random;
    let k = 0;
    while (k<edges.length-1 && x>edges[k]) k++;
    return k;
  };
}

export function createPhoenix(count, rng = Math.random) {
  const positions = new Float32Array(3*count);
  const traits = new Float32Array(3*count);
  const bones = new Uint16Array(count);
  const rest = new Float32Array(3*count);
  const fuzz = () => rng()+rng()+rng()-1.5;
  const sign = () => rng()<.5 ? -1 : 1;
  const plumage = wingPlumes();
  const pickFeather = weighted(plumage,p=>p.weight);
  const pickTail = weighted(fans,p=>p[1]);
  let at=0;
  function set(x,y,z,color,strength,white=0,bind=0) {
    const i=3*at;
    bones[at++] = bind;
    rest[i]=x; rest[i+1]=y; rest[i+2]=z;
    traits[i]=cap(color+.049*fuzz());
    traits[i+1]=Math.min(2, Math.max(0,strength*(.78+.44*rng())));
    traits[i+2]=cap(white);
  }
  function wing() {
    const f = plumage[pickFeather(rng())], a=f.p, layer=f.layer;
    const q=rng(), u=(layer===0?.203:.04)+(layer===0?.795:.958)*rng()**.88;
    const shaft=q<.223, vane=q<.59;
    const side=sign();
    const s = shaft ? .02*fuzz() : (vane ? .971+.036*fuzz() : rng());
    const t = cap(u - s*.054*sin(u*PI));
    const stroke = f.width * sin(PI*t)**.79 * (1.27-.65*t);
    const width = stroke * side*s;
    // 羽轴两侧的流线聚合到羽尖，羽片呈弧形截面。
    const vx=(a[2]-a[0])*(1-t)**2+2*t*(1-t)*(a[4]-a[2])+t*t*(a[6]-a[4]);
    const vy=(a[3]-a[1])*(1-t)**2+2*t*(1-t)*(a[5]-a[3])+t*t*(a[7]-a[5]);
    const inv = 1/Math.max(.0001,hypot(vx,vy));
    const x=bezier(a[0],a[2],a[4],a[6],t)-vy*inv*width;
    const y=bezier(a[1],a[3],a[5],a[7],t)+vx*inv*width;
    const z=(layer-1.6)*.041 + .061*sin(PI*t) - width*.38 + .025*(1-s*s) + .03*cos(7*y);
    const shade = (layer===0?.242:layer===1?.111:.036) + (.68-.124*layer)*t**.95;
    const pigment = shade - (shaft?.291:0) + (side*.087*s);
    const brightness = (.38+.76*smooth(t*1.49)) * (shaft?1.36:vane?.91:.66);
    const white = shaft ? .088 + .24*rng()**7 : .018;
    const w = rng()<.05 ? .022 : .0042;
    const sideX=sign(), px=Math.max(.016,x+w*fuzz());
    const bone=1+Math.min(JOINTS-1,floor(px*JOINTS/SPAN));
    set(sideX*px, y+w*fuzz(),z+.014*fuzz(),pigment,brightness,white,bone);
  }

  function tail() {
    const n=pickTail(rng()), line=fans[n], side=sign();
    const q=rng(), t=.012+.981*rng()**.76;
    const u=t<.5?t*2:t*2-1, k=t<.5?3:9;
    const a=line[k],b=line[k+1],c=line[k+2],d=line[k+3],e=line[k+4],f=line[k+5],g=line[k+6],h=line[k+7];
    const x=bezier(a,c,e,g,u), y=bezier(b,d,f,h,u);
    const dx=(c-a)*(1-u)**2+2*(e-c)*(1-u)*u+(g-e)*u*u;
    const dy=(d-b)*(1-u)**2+2*(f-d)*(1-u)*u+(h-f)*u*u;
    const v=sign()*(q<.21?.01:q<.58?1:rng());
    const amp=(.46+.72*sin(PI*t*2)**2)*sin(t*PI)**.64;
    const w=v*line[0]*amp / Math.max(.001,hypot(dx,dy));
    const z=.035-.12*t+line[2]*sin(TAU*t+n*1.2)+.013*fuzz();
    const color=.116+.70*t+.11*sin(3*PI*t+n)-.17*(q<.21);
    const bright=(q<.21?1.48:1.02)*(.76+.5*smooth(3*t));
    const bone=1+JOINTS+n*TRAIL+floor(t*TRAIL);
    set((x-w*dy)*side+.004*fuzz(),y+w*dx+.004*fuzz(),z,color,bright,q<.16?.11:0,bone);
  }

  function crest() {
    const which = floor(rng()*5), t=rng()**.92;
    const s=which*.25;
    const u=.011*sin(PI*t)*fuzz();
    const x=bezier(-.086, .098, .054+.176*s, .158+.259*s,t);
    const y=bezier(.51-.031*s,.538-.114*s,.875-.351*s,.858-.29*s,t);
    set(x+u,y+.009*fuzz(),.112+.086*sin(s*PI)*sin(t*5),.195+.54*t,1.05,t>.95?.28:.055);
  }

  function bird() {
    const form=rng(), a=TAU*rng(), t=rng();
    if (form<.18) return crest();
    if (form<.243) {
      // 弯折的上喙，较窄的下喙。
      const up=rng()<.67;
      const x=up?-.117-.153*t:-.119-.115*t;
      const y=up?.464+.024*(1-t)+.015*sin(PI*t)-.046*t**4:.455-.002*t;
      const v=sin(PI*t)**.64;
      set(x,y+v*(up?.019:.007)*fuzz(),.127+.022*v*fuzz(),.13+.18*t,.829,.132);
    } else if (form<.403) {
      const r=rng()<.213?.98:sqrt(rng());
      let x=-.061+.107*r*cos(a), y=.478+.069*r*sin(a)+.12*(x+.061);
      const pupil=hypot(x+.108,y-.497);
      if (pupil<.022) {
        if (t<.3) {set(-.109+.002*fuzz(),.501+.002*fuzz(),.191,.065,1.62,.8);return;}
        x=-.108+.025*cos(a);y=.499+.021*sin(a);
      }
      set(x,y,.116+.052*sqrt(1-r*r),.108+.29*(x+.17)/.20,.748,.072);
    } else if (form<.65) {
      const w=.111-.046*sin(PI*t)-.053*t;
      const x=bezier(0,.084,.004,-.046,t);
      const y=.142+.327*t;
      const z=.12+.049*cos(a);
      set(x+w*sin(a)+.004*fuzz(),y,z,.084+.272*t+.086*sin(14*t+a),.87,.051);
    } else {
      const band=floor(rng()*7);
      const u=rng()<.46?.05+.905*(band+rng()*.23)/7:t;
      const r=(.068+.058*sin(PI*u))*(1-.737*u**4);
      const y=.197-.397*u-.051*cos(a)**2;
      const x=r*sin(a);
      const z=.034+.145*cos(a)*sin(PI*(.12+.78*u));
      set(x,y,z,.082+.454*u+.161*abs(sin(a)),1.105,.069);
    }
  }
  for(let i=0;i<count;i++) {
    const kind=rng();
    if(kind<.661) wing();
    else if(kind<.884) tail();
    else bird();
  }

  const poses = new Float32Array(9*(JOINTS+1));
  const streams = new Float32Array(3*TRAIL*fans.length);
  // 肩、肘、腕和羽尖依次反转。沿翼展积分各处切向，在横截面叠加羽翼扭角。
  function articulate(p) {
    const step=SPAN/JOINTS;
    let ax=0, ay=.13, az=0;
    for(let j=1;j<=JOINTS;j++){
      const x=(j-.5)*step;
      const root=smooth((x-.053)/.155);
      const elbow=smooth((x-.26)/.23), wrist=smooth((x-.56)/.25), tip=smooth((x-.83)/.76);
      const theta=p+.35-.47*elbow-.52*wrist-.48*tip;
      const a=root*(.19+.049*elbow+.067*wrist+.04*tip)*(cos(theta)-1);
      const yaw=root*(.23+.16*elbow+.16*wrist)*(sin(theta+.3)-.15);
      const roll=root*(.22+.18*tip)*sin(theta+.49);
      const ca=cos(a),sa=sin(a),cb=cos(yaw),sb=sin(yaw),cr=cos(roll),sr=sin(roll);
      const dx=ca*cb*step*(1-.106*(1-cos(theta))*.5), dy=sa*step, dz=ca*sb*step;
      const i=j*9;
      poses[i]=ax+dx*.5; poses[i+1]=ay+dy*.5; poses[i+2]=az+dz*.5;
      poses[i+3]=-sa*cb*cr-sb*sr; poses[i+4]=ca*cr; poses[i+5]=-sa*sb*cr+cb*sr;
      poses[i+6]=sa*cb*sr-sb*cr; poses[i+7]=-ca*sr; poses[i+8]=sa*sb*sr+cb*cr;
      ax+=dx;ay+=dy;az+=dz;
    }
    for(let n=0;n<fans.length;n++) {
      for(let i=0;i<TRAIL;i++){
        const t=(i+.5)/TRAIL, k=(n*TRAIL+i)*3;
        const wave=p-3.08*t+.32*n;
        streams[k]=(.024+.023*t)*sin(wave+.43)*t;
        streams[k+1]=(.02+.015*sin(n))*t*sin(wave+1.2);
        streams[k+2]=.154*t*sin(wave-.6);
      }
    }
  }
  function update(t,out) {
    const p=t*SWEEP;
    articulate(p);
    const bob=.029*cos(p-.91), lean=.024*sin(p-.7);
    for(let k=0,i=0;k<count;k++,i+=3) {
      const id=bones[k], x=rest[i],y=rest[i+1],z=rest[i+2];
      if (id && id<=JOINTS){
        const idx=id*9, side=x<0?-1:1;
        const delta=abs(x)-(id-.5)*SPAN/JOINTS;
        out[i]=side*(poses[idx]+delta+poses[idx+3]*(y-.13)+poses[idx+6]*z);
        out[i+1]=bob+poses[idx+1]+poses[idx+4]*(y-.13)+poses[idx+7]*z;
        out[i+2]=poses[idx+2]+poses[idx+5]*(y-.13)+poses[idx+8]*z;
      } else if(id){
        const idx=(id-JOINTS-1)*3;
        out[i]=x+streams[idx]*(x<0?-1:1)+lean*y;
        out[i+1]=bob+y+streams[idx+1];
        out[i+2]=z+streams[idx+2];
      } else {
        out[i]=x+lean*y;
        out[i+1]=bob+y-lean*x;
        out[i+2]=z+lean*y;
      }
    }
  }
  update(.125,positions);
  return {positions,traits,update};
}
