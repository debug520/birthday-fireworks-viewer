const fingerJoints = [[6, 8], [10, 12], [14, 16], [18, 20]];
const visionFolder = new URL("./assets/hand/", import.meta.url);

export function createGestureReader() {
  let lastVisible = -Infinity;
  let palmSince;
  let palmSent = false;
  let pinchSince;
  let pinchSent = false;
  let readyAt = 0;
  let motion = [];

  return (points, time, aspect) => {
    if (!points) {
      if (time - lastVisible > 230) {
        palmSent = pinchSent = false;
        palmSince = pinchSince = undefined;
        motion = [];
      }
      return;
    }
    lastVisible = time;
    const distance = (a, b) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y);
    const hand = Math.max(distance(0, 9), distance(5, 17), 0.025);
    const gap = distance(4, 8) / hand;
    if (gap < 0.31) {
      pinchSince ??= time;
      if (!pinchSent && time - pinchSince >= 135 && time >= readyAt) {
        pinchSent = true;
        readyAt = time + 410;
        motion = [];
        return "pinch";
      }
    } else {
      if (gap > 0.43) pinchSent = false;
      pinchSince = undefined;
    }

    const open = gap > 0.5 && fingerJoints.every(([joint, tip]) => distance(0, tip) > distance(0, joint) + hand * 0.13);
    if (!open) {
      palmSince = undefined;
      palmSent = false;
      motion = [];
      return;
    }
    palmSince ??= time;

    const x = 1 - (points[0].x + points[9].x) / 2;
    const y = (points[0].y + points[9].y) / 2;
    motion = motion.filter((point) => time - point.time <= 580);
    const from = motion.find((point) => time - point.time >= 160);
    motion.push({ x, y, time });
    if (time < readyAt) return;
    if (from && Math.abs(x - from.x) > 0.19 && Math.abs(y - from.y) < 0.13) {
      readyAt = time + 610;
      motion = [];
      palmSince = time;
      return x < from.x ? "left" : "right";
    }
    if (!palmSent && time - palmSince >= 470) {
      palmSent = true;
      readyAt = time + 480;
      motion = [];
      return "palm";
    }
  };
}

export async function trackHand(video, { onAction, onError }) {
  const { FilesetResolver, HandLandmarker } = await import(new URL("vision_bundle.mjs", visionFolder));
  const files = await FilesetResolver.forVisionTasks(visionFolder.href.slice(0, -1) + "/wasm");
  const landmarker = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL("hand_landmarker.task", visionFolder).href },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
  });
  const readGesture = createGestureReader();
  let frameId;
  let stopped = false;
  let lastFrame = -Infinity;
  let lastMediaTime = -1;

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frameId);
    landmarker.close();
  }

  function detect(time) {
    if (stopped) return;
    try {
      if (time - lastFrame >= 78 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== lastMediaTime) {
        lastMediaTime = video.currentTime;
        lastFrame = time;
        const points = landmarker.detectForVideo(video, time).landmarks[0];
        const action = readGesture(points, time, video.videoWidth / video.videoHeight);
        if (action) onAction(action);
      }
    } catch {
      stop();
      onError();
      return;
    }
    if (!stopped) frameId = requestAnimationFrame(detect);
  }

  frameId = requestAnimationFrame(detect);
  return { stop };
}
