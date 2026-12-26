// Camera names and IDs may be blank until access is granted. Only use a
// browser-chosen stream for discovery, never attach it before checking it.
const other = /手机|移动设备|跨设备|虚拟|红外|phone|android|mobile|cross.?device|virtual|continuity|droidcam|ivcam|iriun|epoccam|camo studio|\bobs\b|infrared|\bir\b|depth|xiaomi|redmi|huawei|honor|oppo|vivo|oneplus|galaxy|pixel|小米|红米|华为|荣耀|一加|三星/i;
function score(name) {
  if (!name || other.test(name)) return 0;
  if (/ASUS FHD webcam/i.test(name)) return 4;
  if (/integrated|internal|built.?in|facetime|内置|集成|内建/i.test(name)) return 3;
  if (/usb|uvc|logitech|罗技|web.?cam/i.test(name)) return 2;
  return /camera|摄像头|相机/i.test(name) ? 1 : 0;
}

export function createCameraPicker(select, onSwitch) {
  const media = navigator.mediaDevices;
  const key = 'astra.computerCamera';
  let manual = '', live = null, revision = 0;

  async function list() {
    const devices = await media.enumerateDevices();
    return devices.filter(d => d.kind === 'videoinput' && d.deviceId && d.label)
      .sort((a, b) => score(b.label) - score(a.label));
  }
  function choose(devices) {
    return devices.find(d => d.deviceId === manual) || devices.find(d => score(d.label));
  }
  function render(devices) {
    ++revision;
    const active = live?.readyState === 'live' && live.getSettings().deviceId;
    const target = active || choose(devices)?.deviceId;
    const options = devices.map(d => new Option(d.label, d.deviceId));
    if (!target || !devices.some(d => d.deviceId === target)) {
      const label = active ? live.label : devices.length ? '请选择摄像头' : '优先使用电脑摄像头';
      const placeholder = new Option(label, '');
      placeholder.disabled = true;
      options.unshift(placeholder);
    }
    select.replaceChildren(...options);
    select.value = target && devices.some(d => d.deviceId === target) ? target : '';
    select.disabled = !devices.length;
    select.title = select.selectedOptions[0]?.text || '切换摄像头';
  }
  async function refresh() {
    const tag = ++revision;
    try {
      const devices = await list();
      if (tag === revision) render(devices);
    } catch { /* A hidden or inactive tab may not list devices. Retry on start. */ }
  }
  select.addEventListener('change', () => {
    manual = select.value;
    select.title = select.selectedOptions[0].text;
    onSwitch();
  });
  media?.addEventListener('devicechange', refresh);
  refresh();

  async function open(session) {
    const check = () => {
      if (session.cancelled) throw new DOMException('摄像头已关闭', 'AbortError');
    };
    async function request(id, hint) {
      check();
      const video = { width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30, max: 30} };
      if (id) video.deviceId = {exact: id};
      else if (hint) video.deviceId = {ideal: hint};
      const stream = await media.getUserMedia({video, audio: false});
      if (session.cancelled) {
        stream.getTracks().forEach(t => t.stop());
        check();
      }
      session.stream = stream;
      return stream.getVideoTracks()[0];
    }
    let devices = await list();
    check();
    let track;
    if (!devices.length) {
      let hint, failure;
      try { hint = localStorage.getItem(key); } catch {}
      try { track = await request(null, hint); }
      catch (error) {
        if (error.name !== 'NotReadableError' && error.name !== 'AbortError') throw error;
        // Permission may have been granted even if the default phone failed.
        failure = error;
      }
      check();
      devices = await list();
      check();
      if (failure && !devices.length) throw failure;
    }
    render(devices);
    const target = choose(devices);
    if (!target) throw new DOMException('请手动选择摄像头', 'NoComputerCamera');
    if (track?.getSettings().deviceId !== target.deviceId) {
      session.stream?.getTracks().forEach(t => t.stop());
      track = await request(target.deviceId);
    }
    check();
    const id = track?.getSettings().deviceId;
    if (!track || (id && id !== target.deviceId)) {
      throw new DOMException('设备已更改', 'OverconstrainedError');
    }
    live = track;
    if (score(target.label) && !manual) {
      try { localStorage.setItem(key, target.deviceId); } catch {}
    }
    return session.stream;
  }
  return {open, refresh};
}
