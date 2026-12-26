// A coiled eastern dragon. The spine, skull, jaw, antlers, paws, fins and
// ribbons live in separate local coordinate frames. No image data is used.
const {sin,cos,PI,sqrt}=Math, TAU=PI*2;
const clip=x=>Math.max(0,Math.min(1,x));
const cm=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*b-a-3*c+d)));
function sample(path,u,k){
  const q=clip(u)*(path.length-1), i=Math.min(path.length-2,Math.floor(q));
  return cm(path[i?i-1:0][k],path[i][k],path[i+1][k],path[Math.min(path.length-1,i+2)][k],q-i);
}

export function createDragon(count,rng){
  const N=500, HEAD=N+1, JAW=N+2, FORE=N+3, HIND=N+4, FAR=N+5, REAR=N+6, TIP=N+7;
  const positions=new Float32Array(count*3),traits=new Float32Array(count*3);
  const local=new Float32Array(count*3), bones=new Uint16Array(count);
  const driftA=new Float32Array(count),driftB=new Float32Array(count);
  const M=new Float32Array((TIP+1)*12);
  const noise=()=>rng()+rng()+rng()-1.5;
  const parts=[];
  let total=0,idx=0;
  function part(weight,emit){parts.push([weight,emit]);total+=weight}
  function pt(b,x,y,z,shade,power=.8,highlight=0,flex=0,phase=0){
    const j=idx*3;
    local[j]=x;local[j+1]=y;local[j+2]=z;
    bones[idx]=b;
    driftA[idx]=flex*cos(phase);driftB[idx]=flex*sin(phase);
    const gain=b<=N ? (b<N*.08 ? .72 : b>N*.83 ? .82 : 1.37) :
      b===HEAD||b===JAW ? .74 : b===TIP||b===FAR ? .81 : 1;
    traits[j]=clip(shade);traits[j+1]=power*gain;traits[j+2]=highlight;
  }
  // A hollow tapered stroke, with an optional wave travelling away from its root.
  function brush(b,weight,path,r1,r2,shade,gain=1,shine=0,flex=0){
    part(weight,()=>{
      const u=rng(), a=TAU*rng(), r=(r1+(r2-r1)*u)*(.48+.52*rng());
      const x=sample(path,u,0), y=sample(path,u,1),z=sample(path,u,2);
      const dx=sample(path,u+.002,0)-x,dy=sample(path,u+.002,1)-y;
      const f=r*cos(a)/(sqrt(dx*dx+dy*dy)+1e-8);
      pt(b,x-dy*f,y+dx*f,z+r*sin(a),shade+.04*noise(),gain,shine,flex*u*u,-5.4*u+7*path[0][1]);
    });
  }
  // Spine parameter runs from skull to the fan of tail feathers.
  const radius=u=>(.117+.033*sin(PI*Math.min(1,u*1.23)))*(1-.89*u**1.72);
  const seg=u=>Math.round(clip(u)*N);
  function body(u,a,w,c,l,jitter=0){
    const r=radius(u)*w;
    pt(seg(u),.014*(rng()-.5),r*cos(a)+noise()*jitter,.96*r*sin(a)+noise()*jitter,c,l);
  }
  part(8100,()=>{
    const u=.024+.974*rng()**1.15,a=TAU*rng();
    body(u,a,.79+.21*rng(),.73+.22*cos(a)+noise()*.055,.56,.004);
  });
  // Overlapping scallops and articulated belly plates.
  part(7950,()=>{
    const col=(rng()*8)|0,row=(rng()*54)|0,v=rng();
    const a=(col+v+(row%2)*.5)*TAU/8;
    const u=(row+1+.73*sin(v*PI))/55;
    body(u,a,.985-.082*Math.cos(v*TAU),.51+.18*cos(a)+.09*noise(),.96,.0026);
  });
  part(3300,()=>{
    const row=(rng()*53)|0,side=rng()<.5?-1:1,v=rng();
    const u=(row+1.3+.43*v)/55;
    body(u,PI+.91*v*side,1.023,.014+v*.16,1.12,.003);
  });
  part(1150,()=>{
    const u=rng(),a=(rng()<.5?1:-1)*(.95+.145*sin(57*u));
    body(u,a,1.03,.34,.87,.0028);
  });
  // Dorsal spines with a thin warm leading edge and darker sail.
  part(4650,()=>{
    const row=(rng()*32)|0,v=rng(),base=(row+.9)/33;
    const wedge=rng()<.46 ? .003*rng() : .021*rng();
    const u=base+v*v*.026+wedge*(1-v);
    const r=radius(base),w=(.83+.5*sin(PI*base))*(.79+.21*sin(5.2*row));
    const h=r*(.82+v*w);
    pt(seg(u),.016*(rng()-.5),h+.005*noise(),r*.14*(1-v)*noise()+.018*sin(row)*v,v>.67 ? .035 : .31,.97);
  });
  // High forehead, cheek plates, muzzle and rolling upper lip.
  const upper=[[-.478,-.077,-.056,.022],[-.458,-.115,.018,.077],[-.406,-.093,.034,.095],
    [-.345,-.104,-.005,.087],[-.278,-.112,.008,.079],[-.215,-.122,.081,.088],
    [-.164,-.094,.157,.122],[-.08,-.123,.172,.132],[.02,-.119,.145,.139],[.105,-.079,.086,.08]];
  part(2800,()=>{
    let x,y,z,u,v;
    do{
      u=rng();v=rng();x=sample(upper,u,0);y=sample(upper,u,1)*(1-v)+sample(upper,u,2)*v;
    }while(((x+.137)/.078)**2+((y-.04-(x+.137)*.32)/.044)**2<1);
    z=sample(upper,u,3)*sqrt(4*v*(1-v))*(rng()<.72?1:-1)*(.77+rng()*.23);
    pt(HEAD,x,y,z,.64+.22*noise(),.53)
  });
  brush(HEAD,520,upper.map(p=>[p[0],p[2],.031]),.011,.021,.22,.97);
  brush(HEAD,535,[[-.471,-.089,.035],[-.399,-.083,.072],[-.277,-.096,.068],[-.177,-.072,.091],[-.102,-.059,.105]],.013,.009,.11,1.1);
  brush(HEAD,152,[[-.437,-.015,.075],[-.4,.012,.073],[-.39,-.024,.08]],.007,.008,.13,.89);
  brush(HEAD,460,[[-.21,.05,.109],[-.146,.097,.118],[-.073,.125,.113],[.076,.278,.113]],.01,.019,.035,1.22,.14,.025);
  brush(HEAD,245,[[-.207,.032,.09],[-.129,-.008,.125],[-.043,.04,.111],[.031,.123,.121]],.008,.003,.3,.86);
  brush(HEAD,390,[[-.187,-.047,.119],[-.092,-.069,.137],[.042,-.03,.184],[.13,.092,.184]],.008,.016,.37,.95);
  // Almond-shaped, bright eye with a small dark pupil.
  part(170,()=>{
    const a=rng()*TAU, r=.35+.65*rng(), x=.037*cos(a)*r;
    pt(HEAD,-.137+x,.041+x*.32+.016*sin(a)*r,.142+.003*noise(),.018,1.18,.05);
  });
  // Jaw opens around its rear hinge. Teeth grow into the open space.
  brush(JAW,760,[[-.088,-.065,.013],[-.166,-.134,.012],[-.285,-.211,.009],[-.385,-.237,.004],[-.4,-.224,0]],.053,.013,.59,.75);
  brush(JAW,380,[[-.088,-.069,.057],[-.184,-.147,.059],[-.29,-.191,.055],[-.384,-.22,.03]],.009,.006,.11,1.09);
  for(let n=0;n<7;n++){
    const x=-.433+n*.032,l=n===0 ? .068 : .023+rng()*.019;
    brush(HEAD,n?47:88,[[x,-.091,.064],[x+.003,-.091-l*.56,.065],[x+.02,-.091-l,.067]],n ? .008 : .014,.001,.06,1.18,.33);
    if(n<5) brush(JAW,43,[[x+.062,-.225+.015*n,.046],[x+.078,-.195+.014*n,.048]],.009,.001,.095,.98,.28);
  }
  // Branching antlers, ears and a sharply swept crest.
  for(const s of [-1,1]){
    const z=.076*s,k=s===1?0:-.108, h=s===1?0:.035;
    brush(HEAD,410,[[-.044+k,.129,z],[-.008+k,.246,z*1.4],[.143+k,.285+h,z*1.7],[.229+k,.383+h,z*1.87],[.322+k,.436+h,z*2.1]],.022,.002,.015,.98,.07);
    brush(HEAD,120,[[.013+k,.252,z*1.4],[.019+k,.336+h,z*1.5],[.076+k,.406+h,z*1.68]],.013,.001,.022,1.13);
    brush(HEAD,96,[[.201+k,.353+h,z*1.8],[.27+k,.343+h,z*1.85],[.349+k,.385+h,z*1.93]],.012,.001,.022,1.14);
    brush(HEAD,86,[[.115+k,.287+h,z*1.7],[.147+k,.36+h,z*1.73],[.13+k,.402+h,z*1.79]],.011,.001,.022,1.14);
    brush(HEAD,194,[[-.034,.045,z*1.5],[.075,.143,z*2.15],[.19,.179,z*2.25]],.014,.004,.069,.95);
    brush(HEAD,158,[[.009,.044,z*1.6],[.122,.101,z*2.14],[.19,.179,z*2.25]],.015,.003,.41,.92);
  }
  for(let n=0;n<19;n++){
    const a=n/18,w=.31+.18*rng(), h=.31-.65*a, z=.051+.09*sin(a*8);
    brush(HEAD,138,[[-.034,.136-.235*a,z],[w*.31,h*.65,z+.04],[w*.66,h*.81,z-.022],[w,h+.094*sin(9*a),z+.06]],.026,.002,n%4===0 ? .13 : .35+.32*rng(),.76,0,.034+.015*rng());
  }
  for(let n=0;n<8;n++){
    const a=n/7;
    brush(JAW,95,[[-.366+.199*a,-.235+.087*a,.009],[-.325+.23*a,-.299+.104*a,.059],[-.141+.226*a,-.313+.072*a,.066],[-.117+.265*a,-.433+.175*a,.027]],.018,.001,.27+.27*rng(),.93,.02,.047);
  }
  // Two independently streaming catfish-like whiskers.
  brush(HEAD,790,[[-.414,-.071,.085],[-.546,-.003,.116],[-.694,.032,.18],[-.804,-.068,.102],[-.786,-.23,.136],[-.66,-.334,.118],[-.605,-.513,.164],[-.72,-.594,.11],[-.806,-.542,.061]],.007,.002,.06,1.18,.14,.092);
  brush(HEAD,490,[[-.412,-.058,-.065],[-.54,.009,-.049],[-.623,.115,-.049],[-.606,.212,.013],[-.524,.244,.04],[-.496,.178,.09]],.006,.001,.18,1.03,.04,.049);
  // Two forelegs hang from the upper loop. The hind leg sweeps outward.
  function paw(b,arm,wrist,angle,scale,weight){
    const [x,y,z]=wrist;
    brush(b,870*weight,arm,.078*scale,.034*scale,.55,.84);
    for(let j=0;j<4;j++){
      const t=j/3,base=arm[1];
      brush(b,74*weight,[base,[base[0]+.054,base[1]+.04*t,base[2]+.027],[base[0]+.135-.049*t,base[1]+.105*t-.047,base[2]+.073]],.013,.001,.23,.79,.04,.015);
    }
    brush(b,167*weight,arm.map(q=>[q[0]+.013,q[1]+.014,q[2]+.03]),.008,.005,.24,1.04);
    for(let j=0;j<4;j++){
      const a=angle+(j-1.5)*.58,v=.118*scale*(j===1||j===2?1.18:.86);
      const sx=cos(a),sy=sin(a),ex=x+v*sx,ey=y+v*sy;
      brush(b,108*weight,[[x,y,z],[x+.48*v*sx,y+.58*v*sy+.017,z+.029],[ex,ey,z+.018]],.022*scale,.009,.41,.98);
      brush(b,65*weight,[[ex,ey,z+.018],[ex+sx*.037,ey+sy*.031,z+.014],[ex+sx*.043+.011,ey+sy*.038-.028,z-.004]],.01,.001,.035,1.1,.33);
    }
  }
  paw(FORE,[[0,0,0],[.212,-.14,.147],[.097,-.218,.192],[.012,-.256,.237]],[.012,-.256,.237],-2.46,.94,1.09);
  paw(HIND,[[0,0,0],[-.204,-.027,.136],[-.2,-.196,.163],[-.347,-.271,.2]],[-.347,-.271,.2],-2.4,1.12,1.13);
  paw(FAR,[[0,0,0],[.087,-.18,-.156],[.109,-.207,-.096],[.013,-.238,-.083]],[.013,-.238,-.083],-2.21,.72,.64);
  paw(REAR,[[0,0,0],[.055,-.123,-.056],[.155,-.12,-.086],[.247,-.157,-.064]],[.247,-.157,-.064],-.47,.82,.8);
  for(let n=0;n<15;n++){
    const k=n/14-.5, length=.454-.49*Math.abs(k)+.073*cos(1.88*n);
    const off=k*.35, shade=n%4===0 ? .06 : .36+.23*sin(n);
    brush(TIP,178,[[-.076,k*.033,0],[.037,k*.11,-.01],[length*.52,off*.76-.036,.056*cos(n)],[length*.85,off+.035,.063*sin(n)],[length,off*.6+.023,.036*sin(n)]],.018,.002,shade,.91,.04,.057);
  }
  // Render uniform density at any particle budget.
  let cumulative=0;
  for(const [weight,emit] of parts){
    cumulative+=weight;
    const stop=Math.min(count,Math.round(count*cumulative/total));
    for(;idx<stop;idx++)emit();
  }

  // A travelling wave passes over the neck, rear loop and tail. Every
  // cross section uses an orthonormal frame derived from its 3D tangent.
  const line=[
    [-.479,.397,.27],[-.173,.527,.21],[.147,.611,.068],[.449,.562,-.143],
    [.651,.372,-.293],[.555,.131,-.278],[.221,-.017,-.21],[-.103,-.107,-.024],
    [-.422,-.146,.134],[-.564,-.353,.294],[-.396,-.593,.274],[-.064,-.697,.121],
    [.284,-.675,-.042],[.686,-.496,-.237],[.904,-.258,-.227],[1.04,.036,-.092],[1.094,.252,.077]
  ];
  const path=line.map(p=>p.slice());
  const curve=new Float32Array((N+1)*3);
  function anchor(b,x,y,z,az,turn,roll=0){
    const i=b*12,c=cos(az),s=sin(az),j=cos(turn),k=sin(turn),v=cos(roll),w=sin(roll);
    M[i]=x;M[i+1]=y;M[i+2]=z;
    M[i+3]=j*c; M[i+4]=j*s; M[i+5]=k;
    M[i+6]=-s*v-c*k*w; M[i+7]=c*v-s*k*w; M[i+8]=w*j;
    M[i+9]=s*w-c*k*v; M[i+10]=-c*w-s*k*v; M[i+11]=v*j;
  }
  function update(t,out){
    const speed=t*1.12;
    // Radius and angle rise in quadrature, so the head describes an orbit
    // while successive sections tighten, roll and unwind behind it.
    const coil=.98*speed-.86;
    const sway=.162*sin(coil);
    const swing=.21*cos(coil);
    for(let i=0;i<line.length;i++){
      const u=i/16,a=speed-TAU*1.64*u;
      const squeeze=.901+.124*cos(coil-2.68*u);
      const x=line[i][0]*squeeze+.095*sin(a)+.032*sin(a*1.6)+.038*sin(a*.53);
      const y=line[i][1]*(.965-.075*cos(coil-2.68*u))+.081*cos(1.23*a)+.033*sin(a*.71);
      const z=line[i][2]+.275*sin(a+.77)+.083*cos(1.4*a);
      const tilt=sway-.049*cos(coil-5.4*u);
      const x1=x*cos(swing)-z*sin(swing);
      const fan=Math.max(0,u-.73);
      path[i][0]=x1*cos(tilt)-y*sin(tilt)+fan*fan*.85*(1-cos(coil-2.68*u));
      path[i][1]=x1*sin(tilt)+y*cos(tilt);
      path[i][2]=z*cos(swing)+x*sin(swing);
    }
    for(let i=0;i<=N;i++) {
      const u=i/N;
      for(let j=0;j<3;j++)curve[i*3+j]=sample(path,u,j);
    }
    for(let i=0;i<=N;i++){
      const j=3*i, l=Math.max(0,j-3),r=Math.min(3*N,j+3);
      const dx=curve[r]-curve[l],dy=curve[r+1]-curve[l+1],dz=curve[r+2]-curve[l+2];
      const angle=Math.atan2(dy,dx), tilt=Math.atan2(dz,Math.sqrt(dx*dx+dy*dy));
      const roll=.44*sin(speed-14*i/N)+.24*cos(speed*.7+10*i/N);
      anchor(i,curve[j],curve[j+1],curve[j+2],angle,tilt,roll);
    }
    const [x,y,z]=path[0],az=.046+.107*sin(speed*.86)+sway*.41,yaw=-.139+.115*cos(speed*.63);
    anchor(HEAD,x,y,z,az,yaw,-.047*sin(speed*.87));
    anchor(JAW,x,y,z,az+.063*sin(2.27*speed),yaw);
    anchor(FORE,...path[1],.151*sin(speed*1.34),.22*sin(speed));
    anchor(HIND,...path[9],.204*cos(speed*1.2),.18*cos(1.7*speed));
    anchor(FAR,...path[2],.127*sin(speed*1.27),.34*sin(speed*.97));
    anchor(REAR,...path[12],-.05+.18*sin(speed*1.32),.19*cos(speed*1.71));
    anchor(TIP,...path[16],1.43+.216*sin(speed*1.24)+sway,.286*cos(1.63*speed));
    const f=sin(2.7*t),g=cos(2.7*t);
    for(let i=0,j=0;i<count;i++,j+=3){
      const m=bones[i]*12;
      const a=local[j],b=local[j+1]+f*driftA[i]+g*driftB[i],c=local[j+2]+g*driftA[i]-f*driftB[i];
      out[j]=.949*(M[m]+a*M[m+3]+b*M[m+6]+c*M[m+9]);
      const y=M[m+1]+a*M[m+4]+b*M[m+7]+c*M[m+10];
      out[j+1]=y-.26*Math.min(0,y+.68)+.015;
      out[j+2]=M[m+2]+a*M[m+5]+b*M[m+8]+c*M[m+11];
    }
  }
  update(1.08,positions);
  return { positions,traits,update };
}
