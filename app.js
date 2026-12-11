(() => {
  "use strict";

  const film = document.querySelector("#film");
  const heldFrame = document.querySelector("#held-frame");
  const cover = document.querySelector("#cover");
  const start = document.querySelector("#start");
  const status = document.querySelector("#status");
  const ending = document.querySelector("#ending");
  const endingImage = document.querySelector("#ending-image");
  const connection = navigator.connection;
  const network = connection?.effectiveType ?? "";
  const delayPreload = connection?.saveData || /2g$/.test(network);
  let light = Boolean(delayPreload || network === "3g" || (connection?.downlink > 0 && connection.downlink < 2.25));
  let attempt;
  let fallbackTimer;
  let frameRequest;
  let endingTimer;
  let finishing = false;
  const hasVideoFrameCallback = typeof film.requestVideoFrameCallback === "function";
  // Both video versions start showing dark frames at about 30.83 seconds.
  const endingTime = 30.52;

  function loadVideo() {
    const source = light ? "./assets/birthday-lite.mp4?v=4" : "./assets/birthday.mp4?v=4";
    if (film.getAttribute("src") !== source || film.error) film.src = source;
  }

  function cancelFallback() {
    window.clearTimeout(fallbackTimer);
    fallbackTimer = undefined;
  }

  function cancelFrame() {
    if (frameRequest === undefined) return;
    if (hasVideoFrameCallback) film.cancelVideoFrameCallback(frameRequest);
    else window.cancelAnimationFrame(frameRequest);
    frameRequest = undefined;
  }

  function showPlayback() {
    if (!attempt || frameRequest !== undefined || (cover.hidden && heldFrame.hidden)) return;
    const current = attempt;
    const reveal = (_, frame) => {
      frameRequest = undefined;
      if (attempt !== current || film.paused) return;
      const time = frame?.mediaTime ?? film.currentTime;
      if (film.seeking || time + 0.05 < current.from || film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        showPlayback();
        return;
      }
      cancelFallback();
      heldFrame.hidden = true;
      cover.hidden = true;
      start.hidden = true;
      status.textContent = "";
    };
    frameRequest = hasVideoFrameCallback
      ? film.requestVideoFrameCallback(reveal)
      : window.requestAnimationFrame(reveal);
  }

  function recover(current) {
    if (attempt !== current) return;
    cancelFallback();
    cancelFrame();
    if (!light) {
      const from = cover.hidden ? film.currentTime : 0;
      if (from > 0 && !film.error && film.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const context = heldFrame.getContext("2d");
        if (context) {
          context.drawImage(film, 0, 0, heldFrame.width, heldFrame.height);
          heldFrame.hidden = false;
        }
      }
      light = true;
      play(from);
      return;
    }
    attempt = undefined;
    film.pause();
    heldFrame.hidden = true;
    cover.hidden = false;
    start.hidden = false;
    start.disabled = false;
    status.textContent = "视频暂时无法播放。可以重新点击封面。";
  }

  function scheduleFallback() {
    if (!attempt || light || document.hidden || fallbackTimer !== undefined) return;
    const current = attempt;
    fallbackTimer = window.setTimeout(() => {
      fallbackTimer = undefined;
      if (document.hidden || attempt !== current) return;
      if (!cover.hidden || film.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) recover(current);
    }, 3400);
  }

  function play(from) {
    const current = { from };
    attempt = current;
    loadVideo();
    if (from > 0 || film.currentTime > 0) film.currentTime = from;
    scheduleFallback();
    film.play().catch(() => recover(current));
  }

  function holdEnding() {
    if (!ending.hidden) return;
    if (!endingImage.complete || !endingImage.naturalWidth) {
      if (film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || film.currentTime > 30.8) return;
      const context = heldFrame.getContext("2d");
      if (!context) return;
      context.drawImage(film, 0, 0, heldFrame.width, heldFrame.height);
      heldFrame.hidden = false;
      endingImage.hidden = true;
    }
    ending.hidden = false;
  }

  async function finishEnding() {
    if (finishing) return;
    finishing = true;
    window.clearTimeout(endingTimer);
    cancelFallback();
    cancelFrame();
    attempt = undefined;
    if (!film.paused) film.pause();
    if (ending.hidden || endingImage.hidden) {
      try {
        await endingImage.decode();
        endingImage.hidden = false;
        heldFrame.hidden = true;
      } catch {
        // Keep the captured cake frame if the still image could not be loaded.
      }
    }
    holdEnding();
    if (!ending.hidden) film.hidden = true;
    ending.dataset.ready = "true";
    ending.dispatchEvent(new Event("birthday:ending"));
  }

  start.addEventListener("click", () => {
    if (attempt) return;
    start.disabled = true;
    status.textContent = "正在打开生日惊喜。";
    play(0);
  });

  film.addEventListener("playing", () => {
    if (cover.hidden && heldFrame.hidden) cancelFallback();
    showPlayback();
  });
  film.addEventListener("waiting", scheduleFallback);
  film.addEventListener("error", () => { if (attempt) recover(attempt); });
  film.addEventListener("timeupdate", () => {
    if (film.seeking || film.currentTime < endingTime || finishing) return;
    holdEnding();
    if (ending.hidden || endingTimer !== undefined) return;
    // Some browsers suspend the video when the ending image covers it.
    endingTimer = window.setTimeout(finishEnding, 1000);
  });
  film.addEventListener("ended", finishEnding);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelFallback();
    else if (!cover.hidden || film.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) scheduleFallback();
  });

  if (!delayPreload) loadVideo();
})();
