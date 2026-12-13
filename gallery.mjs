const ending = document.getElementById("ending");
const cakeLight = document.getElementById("cake-light");
const camera = document.getElementById("gesture-input");
const finaleActions = document.getElementById("finale-actions");
const openAlbum = document.getElementById("open-album");
const viewer = document.getElementById("photo-viewer");
const image = document.getElementById("photo");
const caption = document.getElementById("photo-caption");
const position = document.getElementById("photo-position");
const previous = document.getElementById("previous-photo");
const next = document.getElementById("next-photo");
const retry = document.getElementById("retry-photo");
const stage = viewer.querySelector(".photo-stage");

let photos = [];
let index = 0;
let albumRequest;
let opening = false;
let cameraSession;
let cameraDenied = false;

function showCaption(message) {
  caption.textContent = message;
  caption.hidden = !message;
}

function syncNavigation() {
  previous.disabled = index === 0;
  next.disabled = index + 1 >= photos.length;
  position.textContent = photos.length ? `${index + 1} / ${photos.length}` : "";
}

function displayPhoto() {
  const photo = photos[index];
  syncNavigation();
  image.hidden = true;
  retry.hidden = true;
  viewer.classList.remove("has-photo");
  if (photo) {
    image.alt = photo.alt || `生日相册，第 ${index + 1} 张照片`;
    showCaption("正在载入照片…");
    image.src = photo.src;
  } else {
    image.removeAttribute("src");
    image.alt = "";
    showCaption("相册还没有照片。");
  }
}

image.addEventListener("load", () => {
  if (!viewer.open || !image.naturalWidth) return;
  image.hidden = false;
  viewer.classList.add("has-photo");
  showCaption("");
});

image.addEventListener("error", () => {
  if (!viewer.open || !image.hasAttribute("src")) return;
  image.hidden = true;
  showCaption("这张照片暂时无法显示。");
  retry.hidden = false;
});

async function loadAlbum() {
  albumRequest?.abort();
  const request = new AbortController();
  albumRequest = request;
  const timer = setTimeout(() => request.abort(), 15000);
  if (photos.length) {
    if (image.hidden) displayPhoto();
    else showCaption("");
  } else {
    position.textContent = "";
    previous.disabled = next.disabled = true;
    retry.hidden = image.hidden = true;
    showCaption("正在读取相册…");
  }
  try {
    const response = await fetch("/api/photos", {
      cache: "no-store", credentials: "omit", signal: request.signal,
    });
    if (!response.ok) throw new Error();
    const contents = await response.json();
    if (!Array.isArray(contents)) throw new Error();
    if (albumRequest !== request || !viewer.open) return;
    const lastSource = photos[index]?.src;
    photos = contents.filter((photo) => typeof photo?.src === "string" && photo.src.trim());
    index = Math.max(0, photos.findIndex((photo) => photo.src === lastSource));
    if (!image.hidden && lastSource && photos[index]?.src === lastSource) {
      syncNavigation();
    } else {
      displayPhoto();
    }
  } catch {
    if (albumRequest === request && viewer.open && !photos.length) {
      showCaption("暂时无法读取相册。");
      retry.hidden = false;
    }
  } finally {
    clearTimeout(timer);
    if (albumRequest === request) albumRequest = undefined;
  }
}

async function openPhotos(animateCake = false) {
  if (opening || viewer.open || document.hidden || ending.dataset.ready !== "true") return;
  opening = true;
  if (animateCake && !matchMedia("(prefers-reduced-motion: reduce)").matches && cakeLight.animate) {
    await cakeLight.animate([
      { opacity: 0, transform: "scale(0.94)" },
      { opacity: 1, transform: "scale(1.05)", offset: 0.55 },
      { opacity: 0, transform: "scale(1.12)" },
    ], { duration: 360, easing: "ease-out" }).finished.catch(() => {});
  }
  opening = false;
  if (document.hidden || viewer.open || ending.dataset.ready !== "true") return;
  viewer.showModal();
  loadAlbum();
}

function movePhoto(step) {
  const target = index + step;
  if (target < 0 || target >= photos.length) return;
  index = target;
  displayPhoto();
}

openAlbum.addEventListener("click", () => openPhotos());
document.getElementById("close-album").addEventListener("click", () => viewer.close());
previous.addEventListener("click", () => movePhoto(-1));
next.addEventListener("click", () => movePhoto(1));
retry.addEventListener("click", () => photos.length ? displayPhoto() : loadAlbum());
viewer.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  movePhoto(event.key === "ArrowLeft" ? -1 : 1);
});

let touchStart;
stage.addEventListener("touchstart", (event) => {
  touchStart = event.touches.length === 1 ? event.touches[0] : undefined;
}, { passive: true });
stage.addEventListener("touchcancel", () => { touchStart = undefined; });
stage.addEventListener("touchend", (event) => {
  const start = touchStart;
  touchStart = undefined;
  if (!start || event.touches.length || !event.changedTouches.length) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) movePhoto(dx < 0 ? 1 : -1);
}, { passive: true });

viewer.addEventListener("close", () => {
  albumRequest?.abort();
  albumRequest = undefined;
  touchStart = undefined;
  openAlbum.focus({ preventScroll: true });
});

function useGesture(action) {
  if (!viewer.open) {
    if (action === "palm") openPhotos(true);
  } else if (action === "pinch") viewer.close();
  else if (action === "left" || action === "right") movePhoto(action === "left" ? 1 : -1);
}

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
    const [{ trackHand }] = await Promise.all([import("./hand-gestures.mjs?v=2"), camera.play()]);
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
  startCamera();
}
if (ending.dataset.ready === "true") showFinaleActions();
ending.addEventListener("birthday:ending", showFinaleActions);
ending.addEventListener("birthday:replay", () => {
  stopCamera();
  finaleActions.hidden = true;
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) startCamera();
  else if (cameraSession?.stream) stopCamera();
});
window.addEventListener("pagehide", stopCamera);
window.addEventListener("pageshow", startCamera);
