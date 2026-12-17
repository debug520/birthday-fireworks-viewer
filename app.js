(() => {
  "use strict";

  const film = document.querySelector("#film");
  const heldFrame = document.querySelector("#held-frame");
  const cover = document.querySelector("#invitation");
  const start = document.querySelector("#start");
  const resume = document.querySelector("#resume");
  const replay = document.querySelector("#replay");
  const status = document.querySelector("#status");
  const ending = document.querySelector("#ending");

  const connection = navigator.connection;
  const network = connection?.effectiveType ?? "";
  const delayPreload = connection?.saveData || /2g$/.test(network);
  let light = Boolean(delayPreload || network === "3g" || (connection?.downlink > 0 && connection.downlink < 2.25));
  let attempt;
  let fallbackTimer;
  let frameRequest;
  let enteringLoop = false;
  let finishing = false;
  const hasVideoFrameCallback = typeof film.requestVideoFrameCallback === "function";
  // Both video versions start showing dark frames at about 30.83 seconds.
  const endingTime = 30.32;

  // Draw the decorative sky once at display size. Video playback needs no animation loop.
  function paintSky() {
    if (cover.hidden) return;
    const sky = document.querySelector("#sparks");
    const context = sky.getContext("2d");
    if (!context) return;
    const w = sky.clientWidth;
    const h = sky.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    sky.width = Math.round(w * ratio);
    sky.height = Math.round(h * ratio);
    context.scale(ratio, ratio);
    let seed = 24;
    function random() {
      seed = seed * 16807 % 2147483647;
      return seed / 2147483647;
    }
    function dot(x, y, radius, alpha) {
      context.globalAlpha = alpha;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
    function burst(x, y, size, intensity) {
      const glow = context.createRadialGradient(x, y, 0, x, y, size);
      glow.addColorStop(0, "#ffca8070");
      glow.addColorStop(.13, "#ffab5433");
      glow.addColorStop(1, "#e0794900");
      context.fillStyle = glow;
      dot(x, y, size, intensity);
      for (let ray = 0; ray < 110; ray++) {
        const angle = (ray + random()) * Math.PI * 2 / 110;
        const length = size * (.34 + .66 * random());
        const dx = Math.cos(angle) * length;
        const dy = Math.sin(angle) * length;
        const strength = intensity * (.18 + .82 * random());
        context.fillStyle = ray % 3 ? "#ffd593" : "#fff1db";
        for (let t = random() * .4; t < 1; t += .012 + random() * .03) {
          const fall = size * .18 * t * t;
          dot(x + dx * t, y + dy * t + fall, .28 + .62 * random(), strength * t);
        }
        dot(x + dx, y + dy + size * .18, .55 + .78 * random(), strength);
      }
    }
    context.fillStyle = "#ffe6c1";
    const stars = Math.min(520, w * h / 2200);
    for (let i = 0; i < stars; i++) {
      dot(w * random(), h * random(), .3 + 1.1 * random(), .2 + .66 * random());
    }
    if (w < h) {
      const size = Math.min(w * .32, h * .16);
      burst(.18 * w, .16 * h, size, .92);
      burst(.88 * w, .81 * h, size * .82, .72);
      burst(.85 * w, .1 * h, size * .47, .64);
    } else {
      const size = Math.min(w * .17, h * .27);
      burst(.15 * w, .28 * h, size, .88);
      burst(.87 * w, .51 * h, size * .86, .78);
      burst(.78 * w, .14 * h, size * .46, .62);
      burst(.24 * w, .81 * h, size * .53, .54);
    }
  }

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
      resume.hidden = true;
      start.hidden = true;
      status.textContent = "";
    };
    frameRequest = hasVideoFrameCallback
      ? film.requestVideoFrameCallback(reveal)
      : window.requestAnimationFrame(reveal);
  }

  function captureFrame() {
    if (film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    const context = heldFrame.getContext("2d");
    if (!context) return false;
    try {
      context.drawImage(film, 0, 0, heldFrame.width, heldFrame.height);
      heldFrame.hidden = false;
      return true;
    } catch {
      // Some mobile browsers discard the decoded frame during a source change.
      return false;
    }
  }

  function recover(current) {
    if (attempt !== current) return;
    cancelFallback();
    cancelFrame();
    resume.hidden = true;
    if (!light) {
      const from = cover.hidden ? film.currentTime : 0;
      if (from > 0 && !film.error) captureFrame();
      light = true;
      status.textContent = "正在切换到流畅画质…";
      play(from);
      return;
    }
    attempt = undefined;
    film.pause();
    film.removeAttribute("src");
    film.load();
    heldFrame.hidden = true;
    cover.hidden = false;
    paintSky();
    start.hidden = false;
    start.disabled = false;
    start.querySelector("span").textContent = "重新播放";
    status.textContent = "视频暂时无法播放，请重试。";
  }

  function scheduleFallback() {
    if (!attempt || document.hidden || fallbackTimer !== undefined) return;
    const current = attempt;
    const startTime = film.currentTime;
    fallbackTimer = window.setTimeout(() => {
      fallbackTimer = undefined;
      if (document.hidden || attempt !== current) return;
      if (!cover.hidden || !heldFrame.hidden || film.currentTime <= startTime + 0.05 ||
          film.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) recover(current);
    }, light ? 18000 : 3400);
  }

  function play(from) {
    const current = { from };
    attempt = current;
    loadVideo();
    if (from > 0 || film.currentTime > 0) film.currentTime = from;
    scheduleFallback();
    film.play().catch(error => {
      if (attempt !== current) return;
      if (error.name === "NotAllowedError" || (error.name === "AbortError" && film.paused)) {
        offerResume();
      } else {
        recover(current);
      }
    });
  }

  function offerResume() {
    if (!attempt || finishing || film.ended || !film.paused || !ending.hidden) return;
    cancelFallback();
    cancelFrame();
    status.textContent = "";
    if (cover.hidden) {
      resume.hidden = false;
    } else {
      start.disabled = false;
      start.querySelector("span").textContent = "继续播放";
    }
  }

  // Keep one decoded frame visible until the next clip is actually playing.
  const loops = [...ending.querySelectorAll(".cake-loop")];
  const loopStart = 22.96;
  const blendStart = 29.48;
  let active = 0, loopFrame;

  function prepareLoop() {
    for (const v of loops) {
      if (v.dataset.source === film.currentSrc) continue;
      v.dataset.source = film.currentSrc;
      v.muted = true;
      v.src = film.currentSrc + "#t=" + loopStart;
      v.preload = "auto";
      v.onloadedmetadata = () => { v.currentTime = loopStart; };
    }
  }
  function runLoop() {
    if (!finishing || document.hidden) return;
    const v = loops[active], next = loops[1-active];
    const play = clip => {
      if (clip.paused && clip.readyState >= 2 && !clip.seeking)
        clip.play().catch(() => {});
    };
    if (v.currentTime < 30.42) play(v);
    else if (!v.paused) v.pause();
    if (v.currentTime >= loopStart && !v.seeking && v.readyState >= 2) {
      if (enteringLoop) {
        const progress = Math.min(1, Math.max(0, (v.currentTime - loopStart) / .86));
        ending.style.opacity = String(progress * progress * (3 - 2 * progress));
        if (progress >= 1) {
          enteringLoop = false;
          film.hidden = true;
          ending.style.removeProperty("opacity");
        }
      }
      v.style.opacity = "1";
      if (v.currentTime >= blendStart) {
        next.style.zIndex = "1";
        play(next);
        if (!next.seeking && next.readyState >= 2 && next.currentTime >= loopStart) {
          const mix = Math.min(1, (next.currentTime - loopStart) / .86);
          next.style.opacity = String(mix * mix * (3 - 2 * mix));
          if (mix >= 1) {
            v.pause();
            v.style.opacity = "0";
            v.currentTime = loopStart;
            next.style.zIndex = "";
            active = 1-active;
          }
        }
      }
    }
    loopFrame = requestAnimationFrame(runLoop);
  }
  function stopLoop() {
    cancelAnimationFrame(loopFrame);
    for (const v of loops) v.pause();
  }
  ending.addEventListener("pointerdown", () => {
    if (finishing && loops[active].paused && loops[active].currentTime < 30.42) loops[active].play().catch(() => {});
  });

  function finishEnding() {
    if (finishing) return;
    finishing = true;
    cancelFallback();
    cancelFrame();
    attempt = undefined;
    if (!film.paused) film.pause();
    // Keep the original cake under the loop until the incoming frames are visible.
    enteringLoop = !film.ended && film.currentTime < 30.8 && film.readyState >= 2;
    ending.style.opacity = enteringLoop ? "0" : "1";
    ending.dataset.ready = "true";
    ending.hidden = false;
    cover.hidden = true;
    heldFrame.hidden = true;
    film.hidden = !enteringLoop;
    resume.hidden = true;
    start.hidden = true;
    status.textContent = "";
    prepareLoop();
    runLoop();
    ending.dispatchEvent(new Event("birthday:ending"));
  }



  function begin() {
    if (attempt && !film.paused) return;
    start.disabled = true;
    resume.hidden = true;
    status.textContent = "正在打开生日惊喜…";
    play(attempt ? film.currentTime : 0);
  }

  start.addEventListener("click", begin);
  cover.addEventListener("click", event => {
    if (!event.target.closest("button") && !start.disabled) begin();
  });
  resume.addEventListener("click", begin);
  replay.addEventListener("click", () => {
    if (!finishing) return;
    stopLoop();
    for (const v of loops) {
      v.style.opacity = "0";
      v.style.zIndex = "";
      if (v.readyState) v.currentTime = loopStart;
    }
    active = 0;
    finishing = false;
    delete ending.dataset.ready;
    ending.dispatchEvent(new Event("birthday:replay"));
    ending.hidden = true;
    film.hidden = false;
    heldFrame.hidden = true;
    cover.hidden = true;
    begin();
  });

  film.addEventListener("playing", () => {
    resume.hidden = true;
    if (cover.hidden && heldFrame.hidden) {
      cancelFallback();
      status.textContent = "";
    }
    showPlayback();
  });
  film.addEventListener("pause", offerResume);
  film.addEventListener("waiting", scheduleFallback);
  film.addEventListener("stalled", scheduleFallback);
  film.addEventListener("error", () => { if (attempt && film.error) recover(attempt); });
  film.addEventListener("timeupdate", () => {
    if (!finishing && film.currentTime > 23 && film.currentSrc) prepareLoop();
    if (film.seeking || film.currentTime < endingTime || finishing) return;
    finishEnding();
  });
  film.addEventListener("ended", finishEnding);
  document.addEventListener("visibilitychange", () => {
    if (finishing) {
      stopLoop();
      if (!document.hidden) runLoop();
      return;
    }
    if (document.hidden) cancelFallback();
    else if (film.paused) offerResume();
    else if (!cover.hidden || !heldFrame.hidden || film.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) scheduleFallback();
  });

  const screenBox = film.parentElement;
  const portrait = matchMedia("(max-width:640px) and (orientation:portrait)");
  const skyCopy = document.createElement("canvas");
  skyCopy.className = "sky-copy";
  skyCopy.setAttribute("aria-hidden","true");
  function paintBackdrop() {
    paintSky();
    if (!portrait.matches) return;
    const sky = document.querySelector("#sparks");
    skyCopy.width = sky.width;
    skyCopy.height = sky.height;
    skyCopy.getContext("2d").drawImage(sky,0,0);
    screenBox.prepend(skyCopy);
  }
  film.addEventListener("timeupdate", () => {
    screenBox.toggleAttribute("data-cake", film.currentTime >= 10.65);
    screenBox.toggleAttribute('data-shift', film.currentTime >= 19.35);
  });
  replay.addEventListener("click", () => {screenBox.removeAttribute("data-cake");screenBox.removeAttribute("data-shift");});
  paintBackdrop();
  window.addEventListener("resize", paintBackdrop);
  if (!delayPreload) loadVideo();
})();


