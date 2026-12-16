const fingerJoints = [[6, 8], [10, 12], [14, 16], [18, 20]];
const visionFolder = new URL("./assets/hand/", import.meta.url);

export function createGestureReader() {
  let pose, since, sent, readyAt = 0, motion = [], lastGap, lastSeen;
  return (points, time, aspect = 1) => {
    if (!points || time - lastSeen > 280) {
      pose = lastGap = undefined;
      motion = [];
      if (!points) return;
    }
    lastSeen = time;
    const distance = (a,b) => Math.hypot((points[a].x-points[b].x)*aspect, points[a].y-points[b].y);
    const unit = Math.max(distance(0,9),distance(5,17),.025);
    const gap = distance(4,8)/unit;
    const reach = fingerJoints.map(([joint,tip]) => (distance(0,tip)-distance(0,joint))/unit);
    const open = reach.every(d => d > .13) && gap > .48;
    const fist = reach.every(d => d < .04) && distance(0,8) < 1.28*unit;
    const zoom = !fist && !open && (gap < .38 || (reach[0] > .06 && reach.slice(1).filter(d => d < .1).length >= 2) || (pose === "zoom" && gap < .6));
    const next = open ? "palm" : fist ? "fist" : zoom ? "zoom" : "idle";
    if (next !== pose) {
      pose = next;
      since = time;
      sent = false;
      motion = [];
      lastGap = gap;
    }
    if (pose === "zoom") {
      const delta = gap - lastGap;
      if (time-since >= 75 && Math.abs(delta) > .055) {
        lastGap = gap;
        return { zoom: delta };
      }
      return;
    }
    if (pose === "fist" && !sent && time-since >= 180) {
      sent = true;
      return "fist";
    }
    if (!open) return;
    const x = 1-(points[0].x+points[9].x)/2;
    const y = (points[0].y+points[9].y)/2;
    motion = motion.filter(p => time-p.time <= 570);
    const from = motion.find(p => time-p.time >= 145);
    motion.push({x,y,time});
    if (time < readyAt) return;
    if (from && Math.abs(x-from.x) > .18 && Math.abs(y-from.y) < .15) {
      readyAt = time+570;
      motion = [];
      sent = true;
      return x < from.x ? "left" : "right";
    }
    if (!sent && time-since >= 360) {
      sent = true;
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
