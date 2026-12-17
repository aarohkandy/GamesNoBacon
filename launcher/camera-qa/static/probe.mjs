import { FilesetResolver, PoseLandmarker } from '/tasks-vision/vision_bundle.mjs';

const video = document.querySelector('#camera');
const status = document.querySelector('#status');
const state = {
  ready: false,
  error: null,
  samples: 0,
  poses: 0,
  maxPoses: 0,
  found: false,
  lostAfterFound: false,
  primary: null,
  poseHistory: []
};
window.__CAMERA_QA__ = state;

function area(landmarks) {
  const visible = landmarks.filter(point => (point.visibility ?? 1) > 0.35);
  if (!visible.length) return 0;
  const xs = visible.map(point => point.x);
  const ys = visible.map(point => point.y);
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}

function choosePrimary(poses) {
  return poses.map((landmarks, index) => {
    const hips = [landmarks[23], landmarks[24]].filter(Boolean);
    const x = hips.length ? hips.reduce((sum, point) => sum + point.x, 0) / hips.length : 0.5;
    const centerDistance = Math.abs(x - 0.5);
    return { index, x, centerDistance, area: area(landmarks) };
  }).sort((a, b) => (b.area - a.area) || (a.centerDistance - b.centerDistance))[0] ?? null;
}

try {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
  video.srcObject = stream;
  await video.play();
  const vision = await FilesetResolver.forVisionTasks('/tasks-vision/wasm');
  const detector = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: '/vision/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 2,
    minPoseDetectionConfidence: 0.2,
    minPosePresenceConfidence: 0.2,
    minTrackingConfidence: 0.35
  });
  state.ready = true;
  status.textContent = 'detecting';
  let lastTime = -1;
  let zeroRun = 0;
  function frame() {
    if (video.currentTime !== lastTime) {
      lastTime = video.currentTime;
      const result = detector.detectForVideo(video, performance.now());
      const poses = result.landmarks ?? [];
      state.samples += 1;
      state.poses = poses.length;
      state.maxPoses = Math.max(state.maxPoses, poses.length);
      state.primary = choosePrimary(poses);
      state.poseHistory.push(poses.length);
      if (state.poseHistory.length > 180) state.poseHistory.shift();
      if (poses.length) {
        state.found = true;
        zeroRun = 0;
      } else if (state.found) {
        zeroRun += 1;
        if (zeroRun >= 3) state.lostAfterFound = true;
      }
      status.textContent = `${poses.length} pose${poses.length === 1 ? '' : 's'}`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  state.error = String(error?.message || error);
  status.textContent = state.error;
}

