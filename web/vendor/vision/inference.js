// Classic worker: the bundled MediaPipe loader internally calls importScripts().
const fail = error => self.postMessage({ type: 'error', reason: String(error) });

(async function run() {
  const { createDetector } = await import('./recovery.js');
  const model = await createDetector();
  self.onmessage = async ({ data: { image, time } }) => {
    try {
      const landmarks = await model.detect(image, time);
      self.postMessage({ type: 'frame', landmarks });
    } catch (error) {
      fail(error);
    } finally {
      image.close();
    }
  };
  self.postMessage({ type: 'ready' });
})().catch(fail);
