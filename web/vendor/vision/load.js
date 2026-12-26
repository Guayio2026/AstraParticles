// Shared by the dedicated worker and the fallback for older browsers.
// Every path is deliberately local, including both SIMD/WASM variants.
import { FilesetResolver, HandLandmarker } from './vision_bundle.js';

export async function loadModel(runningMode='VIDEO') {
  const assets = await FilesetResolver.forVisionTasks(new URL('./wasm', import.meta.url).href);
  const modelAssetPath = new URL('./hand_landmarker.task', import.meta.url).href;
  return HandLandmarker.createFromOptions(assets, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode,
    numHands: 2,
    minHandDetectionConfidence: runningMode==='VIDEO'?0.44:0.38,
    minHandPresenceConfidence: 0.46,
    minTrackingConfidence: 0.42,
  });
}
