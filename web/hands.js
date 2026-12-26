// The incoming camera frames are not mirrored. Mirror exactly once here so
// all exported points track the user's own left and right on the screen.
const clamp = n => Math.max(0, Math.min(1, n));
const dist = (a, b, aspect) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect);
const center = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const empty = gesture => ({ gesture, x: 0.5, y: 0.5, spread: 0, landmarks: [] });
const aborted = () => new DOMException('已取消手势识别', 'AbortError');

function pose(landmarks, aspect) {
  if (!landmarks.length) return empty('none');
  const distance = (a, b) => dist(a, b, aspect);
  const size = h => Math.max(0.025, (distance(h[5], h[17]) + distance(h[0], h[9])) * 0.5);
  const palm = h => center(center(h[5], h[17]), center(h[0], h[9]));
  const [a, b] = landmarks;
  if (b) {
    const left = palm(a), right = palm(b);
    const scale = (size(a) + size(b)) / 2;
    const thumbs = center(a[4], b[4]), index = center(a[8], b[8]);
    // An empty space between touching thumbs and touching index fingers.
    const heart = distance(a[8], b[8]) < scale * 0.72 &&
      distance(a[4], b[4]) < scale * 0.72 &&
      distance(index, thumbs) > scale * 0.44 &&
      distance(left, right) > scale * 0.9;
    return {
      gesture: heart ? 'heart' : 'two',
      ...center(left, right),
      spread: clamp((distance(left, right) - 0.12) / 0.60), landmarks
    };
  }

  const scale = size(a);
  const extended = tip => {
    const t = a[tip], p = a[tip - 2], m = a[tip - 3];
    // A straight finger extends out from the palm, also when the hand tilts.
    const outward = distance(a[0], t) > distance(a[0], p) + 0.09 * scale;
    const straight = distance(t, m) > 0.82 * (distance(t, p) + distance(p, m));
    return outward && straight;
  };
  const [index, middle, ring, little] = [8, 12, 16, 20].map(extended);
  const count = Number(index) + Number(middle) + Number(ring) + Number(little);
  let gesture = 'none';
  if (distance(a[4], a[8]) < 0.34 * scale && (middle || ring || little)) {
    gesture = 'pinch';
  } else if (!count) {
    gesture = 'fist';
  } else if (index && middle && !ring && !little && distance(a[8], a[12]) > 0.27 * scale) {
    gesture = 'peace';
  } else if (index && !middle && !ring && !little) {
    gesture = 'point';
  } else if (count >= 3) {
    gesture = 'palm';
  }
  const pos = gesture === 'point' ? a[8] : gesture === 'pinch' ? center(a[4], a[8]) : palm(a);
  return { gesture, x: pos.x, y: pos.y, spread: clamp(distance(a[4], a[20]) / (1.75 * scale)), landmarks };
}

// Hysteresis for discreet pose changes, low-latency adaptive filtering for motion.
function createFilter() {
  let candidate = 'none', stable = 'none', since = 0, last = 0, prev;
  return (raw, aspect, time) => {
    const hands = raw.filter(h => h.length === 21).map(h =>
      h.map(({x, y, z}) => ({ x: clamp(1 - x), y: clamp(y), z }))
    ).sort((a,b) => a[9].x - b[9].x);
    // Bridge one or two missed frames, but never report old landmarks as new ones.
    // The timeout is measured from the last actual detection, not the last retry.
    if (!hands.length && prev && time-last<155) {
      return {...prev,penDown:false,recovering:true,landmarks:[]};
    }
    if (!hands.length || (prev && time-last>320)) {
      prev=null;candidate=stable='none';since=time;
      if(!hands.length)return empty('none');
    }
    const frame = pose(hands, aspect);
    if (candidate !== frame.gesture) {
      candidate = frame.gesture;
      since = time;
    }
    const hold = { peace: 130, heart: 110, none: 105, point: 35 }[candidate] ?? 65;
    if (time - since >= hold) stable = candidate;
    // End the ink stroke immediately when the finger bends, before pose hysteresis.
    frame.penDown = stable === 'point' && candidate === 'point';
    frame.gesture = stable;
    if (prev && prev.landmarks.length === hands.length && hands.length) {
      const delta = Math.max(1, time - last);
      const tau = dist(prev, frame, aspect) > 0.09 ? 25 : 54;
      const mix = 1 - Math.exp(-delta / tau);
      for (const key of ['x','y','spread']) frame[key] = prev[key] + (frame[key] - prev[key]) * mix;
    }
    prev = frame;
    last = time;
    return frame;
  };
}

function workerBackend(session) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./vendor/vision/inference.js', import.meta.url));
    let pending;
    const timer = setTimeout(() => reject(new Error('模型启动超时')), 20000);
    function fail(error) {
      clearTimeout(timer);
      if (pending) pending.reject(error);
      else reject(error);
      pending = null;
    }
    session.dispose = () => {
      worker.terminate();
      fail(aborted());
    };
    worker.onerror = e => fail(new Error(e.message || '工作线程出错'));
    worker.onmessage = ({data}) => {
      if (data.type === 'error') return fail(new Error(data.reason));
      if (data.type === 'ready') {
        clearTimeout(timer);
        resolve(async (video, time) => {
          const image = await createImageBitmap(video);
          if (session.cancelled) {
            image.close();
            throw aborted();
          }
          return new Promise((resolve, reject) => {
            pending = {resolve, reject};
            try {
              worker.postMessage({image, time}, [image]);
            } catch (error) {
              image.close();
              fail(error);
            }
          });
        });
      } else if (data.type === 'frame') {
        pending?.resolve(data.landmarks);
        pending = null;
      }
    };
  });
}

async function setup(session) {
  if (window.Worker && window.OffscreenCanvas && window.createImageBitmap) {
    try {
      return await workerBackend(session);
    } catch (error) {
      session.dispose?.();
      if (session.cancelled) throw aborted();
      console.warn('已切换到兼容模式', error);
    }
  }
  session.compat = true;
  const {createDetector} = await import('./vendor/vision/recovery.js');
  const detector = await createDetector();
  if (session.cancelled) {
    detector.close();
    throw aborted();
  }
  session.dispose = () => detector.close();
  return detector.detect;
}

export function createTracker(video, onFrame, openCamera) {
  let active = null;

  function stop() {
    const session = active;
    if (!session) return;
    active = null;
    session.cancelled = true;
    cancelAnimationFrame(session.raf);
    session.stream?.getTracks().forEach(track => track.stop());
    if (video.srcObject === session.stream) {
      video.pause();
      video.srcObject = null;
    }
    session.dispose?.();
  }

  async function begin(session) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new DOMException('请在本机启动器打开的 Chrome 或 Edge 中使用摄像头', 'NotSupportedError');
      }
      const stream = await openCamera(session);
      if (session.cancelled) throw aborted();
      const [track] = stream.getVideoTracks();
      if (!track || track.readyState === 'ended') throw new DOMException('无视频输入', 'NotFoundError');

      const lost = () => {
        if (session.cancelled) return;
        stop();
        onFrame(empty('lost'));
      };
      track.addEventListener('ended', lost, {once: true});
      stream.addEventListener('inactive', lost, {once: true});
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      const [detect] = await Promise.all([setup(session), video.play()]);
      if (session.cancelled) throw aborted();

      const filter = createFilter();
      let lastVideoTime = -1, lastRun = -Infinity, failures = 0;
      // Never queue images: drop stale frames if inference takes longer than a frame.
      const tick = async time => {
        if (session.cancelled) return;
        if (track.readyState === 'ended' || !stream.active) return lost();
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime &&
            time - lastRun >= (session.compat ? 60 : 29)) {
          lastRun = time;
          lastVideoTime = video.currentTime;
          try {
            const result = await detect(video, time);
            if (session.cancelled) return;
            failures = 0;
            onFrame(filter(result, video.videoWidth / video.videoHeight || 1, time));
          } catch (error) {
            if (session.cancelled) return;
            if (++failures >= 3) {
              console.warn('手势识别无法继续', error);
              return lost();
            }
          }
        }
        if (!session.cancelled) session.raf = requestAnimationFrame(tick);
      };
      session.raf = requestAnimationFrame(tick);
    } catch (error) {
      if (active === session) stop();
      throw error;
    }
  }

  function start() {
    if (active) return active.ready;
    const session = active = {cancelled: false};
    session.ready = begin(session);
    return session.ready;
  }

  return {start, stop};
}
