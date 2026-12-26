// 本地坐标：相机位于 +Z，Y 轴向上。各造型使用同一个随机源，便于重现。
const { sin, cos, PI, pow, sqrt, abs, hypot } = Math;
const TAU = PI * 2;
const noise = rand => rand() + rand() + rand() - 1.5;

// 按弧长重新采样，避免凹口、尖端和长短不同的曲段堆积过多粒子。
function byLength(curve, segments = 480) {
  const lengths = [0], points = [curve(0)];
  for (let i = 1; i <= segments; i++) {
    const [x, y] = curve(i / segments);
    const prev = points[i - 1];
    lengths.push(lengths[i - 1] + hypot(x - prev[0], y - prev[1]));
    points.push([x, y]);
  }
  return t => {
    let lo = 0, hi = segments;
    const dist = Math.max(0, Math.min(t, 1)) * lengths[segments];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < dist) lo = mid;
      else hi = mid;
    }
    const u = (dist - lengths[lo]) / (lengths[hi] - lengths[lo] || 1);
    const a = points[lo], b = points[hi];
    return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
  };
}

const heartEdge = byLength(t => {
  const a = t * TAU;
  return [1.135 * sin(a) ** 3, (13*cos(a) - 5*cos(2*a) - 2*cos(3*a) - cos(4*a) + 2.55) * .07];
});

function heart(rand) {
  const t = rand(), kind = rand();
  const [x, y] = heartEdge(t);
  let z = 2 * rand() - 1;
  if (kind < .13) z *= .22;
  if (kind > .83 && abs(z) < .93) z = Math.round(z * 9) / 9 + .018 * noise(rand);
  const r = sqrt(Math.max(0, 1 - z*z)) * (kind < .065 ? .65 + .34*rand() : 1);
  const v = y * r + .1 * (1-r);
  return [x * r + .009*noise(rand), v + .009*noise(rand),
          z * (.42 + .11*v + .065*abs(x)) + .024*noise(rand)];
}

function flower(rand) {
  const pick = rand();
  let x, y, z;
  if (pick < .053) {
    // 黄金角花蕊
    const k = Math.floor(rand() * 345), a = k * 2.39996323;
    const r = .122 * sqrt(k / 345);
    x = r*cos(a); y = r*sin(a);
    z = .13 + .059 * (1 - r*r/.015) + rand()*.026;
  } else {
    const layer = pick < .218 ? 2 : pick < .55 ? 1 : 0;
    const count = 8, petal = Math.floor(rand() * count);
    const u = .02 + .98*rand()**.78;
    const line = rand(), sign = rand() < .5 ? -1 : 1;
    const v = sign * (line < .36 ? 1 : line < .43 ? .68 : rand());
    const arc = sin(PI*u);
    const a = TAU * petal/count + layer*PI/8 + .22*u;
    const len = 1 - .263 * layer;
    const radial = .06 + len*(.96*u + .055*arc);
    const side = len * (.255 + .008*layer)*pow(arc, .81)*v;
    x = cos(a)*radial - sin(a)*side;
    y = sin(a)*radial + cos(a)*side;
    z = .09 + layer*.082 + .18*arc + (layer*.16-.14)*u
      + (.115*v*v + .04*v)*arc + .013*cos(17*v)*arc;
  }
  return [1.165*x + noise(rand)*.012, y - .31*z + .016 + noise(rand)*.01,
          .31*y + z - .26 + noise(rand)*.016];
}

function dna(rand) {
  // 斜置的双股螺旋与成对的碱基横档
  const rung = rand() < .31;
  const t = rung ? Math.floor(rand() * 31)/30 : rand();
  const a = TAU * 2.33 * (t - .5);
  const u = rung ? 2*rand()-1 : (rand() < .5 ? 1 : -1);
  const tube = rung ? .014 : .044;
  const b = rand()*TAU;
  const h = (t - .5)*2.61 + tube*sin(b);
  const radius = .302*u + tube*cos(b);
  const x = cos(a)*radius;
  const z = sin(a)*radius;
  return [.76*h + .65*x + .013*noise(rand), .65*h - .76*x + .013*noise(rand),
          z + .014*noise(rand)];
}

function knot(rand) {
  const t = TAU*rand();
  const x = sin(t) + 2*sin(2*t), y = 2*cos(2*t)-cos(t), z = sin(3*t);
  // 以曲线切向建立正交截面，细丝沿管壁扭绕。
  const dx = cos(t) + 4*cos(2*t), dy = -4*sin(2*t) + sin(t), dz = 3*cos(3*t);
  const len = hypot(dx, dy), norm = hypot(len, dz);
  const b = 5*t + TAU*(rand() < .42 ? Math.floor(rand()*13)/13 : rand());
  const radius = .127 + .017*noise(rand);
  const a = radius*cos(b), c = radius*sin(b);
  const d = c*dz/norm;
  return [.375*x + (-a*dy - d*dx)/len, .375*(y-.45) + (a*dx-d*dy)/len,
          .39*z + c*len/norm];
}

// 翅面由翅根向外缘展开，缘线按三次贝塞尔曲线拼合。
function wingCurve(start, segments) {
  return byLength(t => {
    const k = Math.min(segments.length-1, Math.floor(t*segments.length));
    const u = t*segments.length-k, v = 1-u;
    const a = k ? segments[k-1].slice(-2) : start;
    const b = segments[k];
    return [0,1].map(i => a[i]*v**3 + 3*b[i]*u*v*v + 3*b[i+2]*u*u*v + b[i+4]*u**3);
  });
}
const upperWing = wingCurve([.07,.11], [
  [.33,.46, .75,.87, 1.22,.91],
  [1.42,.95, 1.26,.63, 1.19,.46],
  [1.15,.39, 1.16,.31, 1.10,.23],
  [1.07,.19, 1.08,.11, .98,.045],
  [.80,-.12, .32,-.02, .07,.055]
]);
const lowerWing = wingCurve([.06,.025], [
  [.47,.04, .88,.08, .92,-.18],
  [.97,-.31, .86,-.37, .84,-.45],
  [.81,-.57, .71,-.50, .72,-.65],
  [.74,-.85, .81,-.98, .75,-.95],
  [.67,-.93, .63,-.69, .53,-.69],
  [.48,-.68, .41,-.75, .32,-.67],
  [.22,-.57, .14,-.27, .06,.025]
]);

function butterfly(rand) {
  const s = rand() < .5 ? -1 : 1, pick = rand();
  if (pick < .018) {
    const t = rand() < .10 ? 1 : rand();
    return [s*(.025+.29*t**1.75)+.009*noise(rand), .24+.46*t-.045*t*t+.01*noise(rand), .09+.05*t];
  }
  if (pick < .085) {
    const t = 2*rand()-1, a = TAU*rand();
    const r = sqrt(1-t*t)*(.032 + .02*t + .015*cos(8*t)**2);
    return [r*cos(a), .435*t-.125, .04+r*sin(a)];
  }
  const upper = pick > .433;
  const edge = upper ? upperWing : lowerWing;
  const type = rand();
  let t = rand(), r = sqrt(rand());
  if (type < .225) r = 1 - .012*rand();
  else if (type < .32) r = .875 + .03*cos(t*TAU*12);
  else if (type < .52) t = .265 + .0375*Math.floor(rand()*14);
  else if (type < .64) {
    // 翅脉之间的斑纹
    const a = rand()*TAU, spot = Math.floor(rand()*9);
    t = .353 + .0375*spot + .009*cos(a);
    r = .78 + .049*sin(a) - .044*cos(.7*spot);
  }
  const [ex,ey] = edge(t);
  const dx = ex-.045, dy = ey-.025;
  const x = .045 + r*dx;
  const y = .025 + dy*r + .095*sin(r*PI)*dx*(upper?1:-1);
  const z = (.26*x*x-.13) + .053*sin(t*TAU*6)*r**2 + .13*sin(PI*r);
  return [s*x+.011*noise(rand), y+.011*noise(rand), z+.012*noise(rand)];
}

function makeFireworks(rand) {
  // 每束烟花共享发射方向、速度及飞行时间，拖尾沿重力抛物线分布。
  const bursts = [
    [-.22,.24,.08,.865,168], [.84,-.12,-.15,.56,86],
    [-.99,-.284,.17,.45,70], [.81,.605,-.17,.31,49]
  ].map(([cx,cy,cz,radius,n]) => {
    const rays = Array.from({length:n}, (_,i) => {
      const a = i*2.39996323 + .09*noise(rand), z = 2*(i+.5)/n-1;
      const d = sqrt(1-z*z);
      const speed = radius*(.74+.30*rand());
      return [speed*d*cos(a), speed*d*sin(a), speed*z, (.17+rand()*.2)*radius];
    });
    return {cx,cy,cz,radius,rays};
  });
  return rng => {
    const pick = rng();
    const {cx,cy,cz,radius,rays} = bursts[pick < .49 ? 0 : pick < .72 ? 1 : pick < .9 ? 2 : 3];
    const [vx,vy,vz,g] = rays[Math.floor(rng()*rays.length)];
    const t = rng() < .13 ? .995 + .014*noise(rng) : .05 + .95*sqrt(rng());
    const wobble = .008 + .016*radius*t;
    return [.932*(cx+vx*t) + wobble*noise(rng), 1.067*(cy+vy*t-g*t*t) + wobble*noise(rng), cz+vz*t+wobble*noise(rng)];
  };
}

function galaxy(rand) {
  const k = rand();
  let r, angle, thickness;
  if (k < .155) {
    r = .242*rand()**1.15;
    angle = TAU*rand();
    thickness = .158*(1-.55*r/.242);
  } else {
    r = .035 + 1.345 * rand()**.75 * (.82 + .18*rand());
    const arm = Math.floor(4*rand());
    const dust = k > .855;
    const branch = rand() < .18 ? .255 + .17*r : 0;
    angle = PI*.5*arm - 3.14*Math.log(r+.136) + branch
          + (dust ? TAU*rand() : (.55-.27*r)*noise(rand));
    thickness = (dust ? .22 : .072)*(1-.43*r);
  }
  const x = r*cos(angle), y = r*sin(angle);
  const h = noise(rand)*thickness;
  const v = .603*y - .78*h;
  return [.963*x-.269*v, .269*x+.963*v, .762*y+.603*h];
}

const generators = { heart, flower, dna, knot, butterfly, galaxy };

export function createForm(id, count, rng = Math.random) {
  const sample = id === 'fireworks' ? makeFireworks(rng) : generators[id];
  if (typeof sample !== 'function') throw new RangeError('未知粒子造型 ' + id);
  const xyz = new Float32Array(3*count);
  for (let i = 0; i < xyz.length; i += 3) {
    const p = sample(rng);
    xyz[i] = p[0];
    xyz[i+1] = p[1];
    xyz[i+2] = p[2];
  }
  return xyz;
}
