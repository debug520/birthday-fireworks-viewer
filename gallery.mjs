const ending = document.getElementById("ending");
const camera = document.getElementById("gesture-input");
const finaleActions = document.getElementById("finale-actions");
const inlay = ending.querySelector(".cake-inlay");
let cameraSession;
let cameraDenied = false;
let photos = [];
let index = -1;
let generation = 0;
let pending, fade, refresh;
let touch, visible;
let scale = 1;

function keepVisible() {
  clearTimeout(fade);
  fade = setTimeout(() => {
    const img = visible;
    visible = undefined;
    img?.classList.remove("lit");
    setTimeout(() => img?.remove(), 600);
  }, 4500);
}

function clearPhoto() {
  visible = undefined;
  generation++;
  clearTimeout(fade);
  inlay.querySelectorAll("img").forEach(img => {
    img.classList.remove("lit");
    setTimeout(() => img.remove(), 600);
  });
}

async function loadPhotos() {
  if (pending) return pending;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  pending = fetch("/api/photos", {cache:"no-store", credentials:"omit", signal:controller.signal})
    .then(response => response.ok ? response.json() : null)
    .then(items => {
      if (!Array.isArray(items)) return;
      const current = photos[index];
      photos = items.map(item => item?.src).filter(src => /^\/photos\/[a-f0-9]{64}\.jpg$/.test(src));
      index = photos.indexOf(current);
    })
    .catch(() => {}) // Keep the cake running during network interruptions.
    .finally(() => { clearTimeout(timer); pending = null; });
  return pending;
}

async function useGesture(action) {
  if (ending.dataset.ready !== "true") return;
  if (action === "fist") return clearPhoto();
  if (typeof action?.zoom === "number") {
    if (!visible) return;
    scale = Math.max(.65, Math.min(2.2, scale + action.zoom));
    visible.style.scale = String(scale);
    keepVisible();
    return;
  }
  if (action === "palm" && visible) return keepVisible();
  if (!["left","right","palm"].includes(action)) return;
  const ticket = ++generation;
  if (!photos.length) await loadPhotos();
  if (ticket !== generation || !photos.length) return;
  const n = photos.length;
  if (action === "palm") index = Math.max(0,index);
  else index = ((index < 0 && action === "right" ? 0 : index) + (action === "left" ? 1 : -1) + n) % n;
  const img = new Image();
  img.alt = "";
  img.src = photos[index];
  try { await img.decode(); } catch { return; }
  if (ticket !== generation) return;
  clearPhoto();
  if (img.naturalWidth < img.naturalHeight) img.classList.add("portrait");
  img.draggable = false;
  inlay.append(img);
  img.getBoundingClientRect();
  img.classList.add("lit");
  visible = img;
  scale = 1;
  keepVisible();
}

ending.addEventListener("pointerdown", e => {
  touch = {x:e.clientX, y:e.clientY, id:e.pointerId};
});
ending.addEventListener("pointercancel", () => { touch = null; });
ending.addEventListener("pointerup", e => {
  if (touch?.id !== e.pointerId) return;
  const dx = e.clientX - touch.x;
  if (Math.abs(dx) > Math.max(28, Math.abs(e.clientY - touch.y))) useGesture(dx < 0 ? "left" : "right");
  touch = null;
});
document.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") useGesture("left");
  if (e.key === "ArrowRight") useGesture("right");
});

function stopCamera() {
  const current = cameraSession;
  cameraSession = undefined;
  current?.tracker?.stop();
  current?.stream?.getTracks().forEach((track) => track.stop());
  camera.srcObject = null;
}

async function startCamera() {
  if (cameraSession || cameraDenied || document.hidden || ending.dataset.ready !== "true" ||
      !navigator.mediaDevices?.getUserMedia) return;
  const current = {};
  cameraSession = current;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
      audio: false,
    });
    if (cameraSession !== current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    current.stream = stream;
    if (document.hidden) {
      stopCamera();
      return;
    }
    for (const track of stream.getVideoTracks()) {
      track.addEventListener("ended", () => {
        if (cameraSession === current) stopCamera();
      }, { once: true });
    }
    camera.srcObject = stream;
    const [{ trackHand }] = await Promise.all([import("./hand-gestures.mjs?v=3"), camera.play()]);
    if (cameraSession !== current) return;
    const tracker = await trackHand(camera, {
      onAction: (action) => { if (cameraSession === current) useGesture(action); },
      onError: () => { if (cameraSession === current) stopCamera(); },
    });
    if (cameraSession !== current) {
      tracker.stop();
      return;
    }
    current.tracker = tracker;
  } catch (error) {
    if (cameraSession === current) {
      cameraDenied = error.name === "NotAllowedError";
      stopCamera();
    }
  }
}

function showFinaleActions() {
  finaleActions.hidden = false;
  loadPhotos();
  refresh = setInterval(() => { if (!document.hidden) loadPhotos(); }, 60000);
  startCamera();
}
if (ending.dataset.ready === "true") showFinaleActions();
ending.addEventListener("birthday:ending", showFinaleActions);
ending.addEventListener("birthday:replay", () => {
  stopCamera();
  clearInterval(refresh);
  clearPhoto();
  index = -1;
  finaleActions.hidden = true;
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) startCamera();
  else if (cameraSession?.stream) stopCamera();
});
window.addEventListener("pagehide", stopCamera);
window.addEventListener("pageshow", startCamera);
