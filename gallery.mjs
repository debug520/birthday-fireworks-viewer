const ending = document.getElementById("ending");
const cakeLight = document.getElementById("cake-light");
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
let opening = false;

function displayPhoto() {
  const photo = photos[index];
  image.hidden = !photo;
  viewer.classList.toggle("has-photo", Boolean(photo));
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
  if (opening || document.hidden) return;
  opening = true;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && cakeLight.animate) {
    const animation = cakeLight.animate([
      { opacity: 0, transform: "scale(0.94)" },
      { opacity: 1, transform: "scale(1.05)", offset: 0.55 },
      { opacity: 0, transform: "scale(1.12)" },
    ], { duration: 360, easing: "ease-out" });
    await animation.finished.catch(() => {});
  }
  opening = false;
  if (document.hidden) return;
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

viewer.addEventListener("close", () => {
  photoRequest++;
  viewer.classList.remove("has-photo");
});
if (ending.dataset.ready === "true") startCamera();
else ending.addEventListener("birthday:ending", startCamera, { once: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && cameraSession?.stream) stopCamera();
  else if (!document.hidden && ending.dataset.ready === "true") startCamera();
});
window.addEventListener("pagehide", stopCamera);
