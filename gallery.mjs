const film = document.getElementById("film");
const camera = document.getElementById("gesture-input");
const viewer = document.getElementById("photo-viewer");
const image = document.getElementById("photo");
const caption = document.getElementById("photo-caption");
let photos = [];
let index = 0;
let cameraSession;
let permissionRequested = false;
let permissionGranted = false;
let photoRequest = 0;

function displayPhoto() {
  const photo = photos[index];
  image.hidden = !photo;
  if (!photo) {
    image.removeAttribute("src");
    caption.textContent = "相册还没有照片。";
    return;
  }
  image.src = photo.src;
  image.alt = `照片 ${index + 1}`;
  caption.textContent = `${index + 1} / ${photos.length}`;
}

async function openPhotos() {
  const request = ++photoRequest;
  viewer.showModal();
  if (photos.length) displayPhoto();
  else caption.textContent = "正在打开相册…";
  try {
    const response = await fetch(new URL("./assets/photos.json", import.meta.url), { cache: "no-store" });
    if (!response.ok) throw new Error();
    const contents = await response.json();
    if (request !== photoRequest || !viewer.open) return;
    photos = contents;
    index = Math.max(0, Math.min(index, photos.length - 1));
    displayPhoto();
  } catch {
    if (request === photoRequest && viewer.open && !photos.length) {
      caption.textContent = "暂时无法读取相册。";
    }
  }
}

function useGesture(action) {
  if (!viewer.open) {
    if (action === "palm") openPhotos();
    return;
  }
  if (action === "pinch") {
    viewer.close();
    return;
  }
  if (action !== "left" && action !== "right") return;
  const next = index + (action === "left" ? 1 : -1);
  if (next < 0 || next >= photos.length) return;
  index = next;
  displayPhoto();
}

function stopCamera() {
  const current = cameraSession;
  cameraSession = undefined;
  current?.tracker?.stop();
  current?.stream?.getTracks().forEach((track) => track.stop());
  camera.srcObject = null;
}

async function startCamera() {
  if (cameraSession || document.hidden || !navigator.mediaDevices?.getUserMedia ||
      (permissionRequested && !permissionGranted)) return;
  const current = {};
  cameraSession = current;
  permissionRequested = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
      audio: false,
    });
    if (cameraSession !== current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    permissionGranted = true;
    current.stream = stream;
    if (document.hidden) {
      stopCamera();
      return;
    }
    camera.srcObject = stream;
    const [{ trackHand }] = await Promise.all([import("./hand-gestures.mjs?v=2"), camera.play()]);
    if (cameraSession !== current) return;
    const tracker = await trackHand(camera, {
      onAction: useGesture,
      onError: () => {
        permissionGranted = false;
        stopCamera();
      },
    });
    if (cameraSession !== current) tracker.stop();
    else current.tracker = tracker;
  } catch {
    if (cameraSession === current) {
      permissionGranted = false;
      stopCamera();
    }
  }
}

viewer.addEventListener("close", () => { photoRequest++; });
if (film.ended) startCamera();
else film.addEventListener("ended", startCamera, { once: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && cameraSession?.stream) stopCamera();
  else if (!document.hidden && film.ended) startCamera();
});
window.addEventListener("pagehide", stopCamera);
