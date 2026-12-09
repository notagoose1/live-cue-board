// Live Cue Board — playback engine (GO, cues, fades, stops).
// ---------- playback engine ----------
function removeInstance(key) {
  var inst = instances.get(key);
  if (inst && inst.fadeTimer) clearInterval(inst.fadeTimer);
  instances.delete(key);
}
function stopInstance(key) {
  var inst = instances.get(key);
  if (!inst) return;
  inst.el.pause();
  try { inst.el.currentTime = 0; } catch (e) {}
  removeInstance(key);
  pendingFollow = pendingFollow.filter(function (p) { return p.instanceKey !== key; });
}
function panicStop() {
  Array.from(instances.keys()).forEach(stopInstance);
  activeWait = null;
  pendingAuto = null;
  pendingFollow = [];
  render();
}
function fadeInstance(key, toLevel, seconds) {
  var inst = instances.get(key);
  if (!inst) return;
  if (inst.fadeTimer) clearInterval(inst.fadeTimer);
  var from = inst.level, started = Date.now();
  var durationMs = Math.max(50, seconds * 1000);
  inst.fadeTimer = setInterval(function () {
    var t = Math.min(1, (Date.now() - started) / durationMs);
    inst.level = from + (toLevel - from) * t;
    inst.el.volume = Math.min(1, inst.level * state.settings.masterVolume);
    if (t >= 1) {
      clearInterval(inst.fadeTimer);
      inst.fadeTimer = null;
      if (toLevel <= 0.001) { stopInstance(key); render(); }
    }
  }, 40);
}
function playInstance(key, cueId, sound, title, level, loop) {
  var src = soundSrc(sound);
  if (!src) {
    removeInstance(key);
    playError = sound.sourceType === "local"
      ? "“" + title + "” is stored on another device. Re-link its file in Setup → Sounds (cogwheel) on this device."
      : "Could not play “" + title + "” — it has no playable source.";
    render();
    return;
  }
  var inst = instances.get(key);
  if (!inst || inst.src !== src) {
    if (inst) { inst.el.pause(); if (inst.fadeTimer) clearInterval(inst.fadeTimer); }
    var el = new Audio(src);
    el.preload = "auto";
    inst = { el: el, src: src, soundId: sound.id, cueId: cueId, title: title, level: level, fadeTimer: null };
    instances.set(key, inst);
    el.addEventListener("ended", function () {
      removeInstance(key);
      var follow = pendingFollow.find(function (p) { return p.instanceKey === key; });
      if (follow) {
        pendingFollow = pendingFollow.filter(function (p) { return p.instanceKey !== key; });
        if (standbyId() === follow.nextCueId) {
          var list = cues();
          var idx = list.findIndex(function (c) { return c.id === follow.nextCueId; });
          if (list[idx]) fireCue(list[idx], idx, 0);
        }
      }
      render();
    });
    el.addEventListener("error", function () {
      if (!instances.has(key) || instances.get(key).el !== el) return;
      removeInstance(key);
      playError = sound.sourceType === "github"
        ? "Could not stream “" + title + "” from GitHub. Check the link and internet, or add the file from this device."
        : "Could not play “" + title + "”. The file may be damaged or in a format this browser can't play.";
      render();
    });
  }
  if (inst.fadeTimer) clearInterval(inst.fadeTimer);
  inst.fadeTimer = null;
  inst.title = title;
  inst.level = level;
  inst.el.loop = !!loop;
  inst.el.volume = Math.min(1, level * state.settings.masterVolume);
  try { inst.el.currentTime = 0; } catch (e) {}
  playError = null;
  inst.el.play().then(render).catch(function () {
    removeInstance(key);
    playError = "Could not play “" + title + "”. Tap its tile once, then try GO again.";
    render();
  });
  render();
}
function settleAfter(cue, index, depth) {
  var list = cues();
  var next = list[index + 1];
  if (!next) { setStandby(null, true); render(); return; }
  if (cue.followMode === "continue") {
    setStandby(next.id);
    fireCue(next, index + 1, depth + 1);
  } else if (cue.followMode === "wait") {
    setStandby(next.id);
    pendingAuto = { cueId: next.id, endsAt: Date.now() + cue.followWaitSec * 1000 };
    setTimeout(checkTimers, cue.followWaitSec * 1000 + 20);
    render();
  } else if (cue.followMode === "follow") {
    setStandby(next.id);
    if (cue.kind === "sound" && !cue.loop && instances.has("cue:" + cue.id)) {
      pendingFollow = pendingFollow.filter(function (p) { return p.instanceKey !== "cue:" + cue.id; });
      pendingFollow.push({ instanceKey: "cue:" + cue.id, nextCueId: next.id });
      render();
    } else if (cue.kind === "fade") {
      pendingAuto = { cueId: next.id, endsAt: Date.now() + cue.fadeSec * 1000 };
      setTimeout(checkTimers, cue.fadeSec * 1000 + 20);
      render();
    } else {
      fireCue(next, index + 1, depth + 1);
    }
  } else {
    setStandby(next.id);
    render();
  }
}
function fireCue(cue, index, depth) {
  if (depth > 200) return;
  if (pendingAuto && pendingAuto.cueId === cue.id) pendingAuto = null;
  pendingFollow = pendingFollow.filter(function (p) { return p.nextCueId !== cue.id; });
  if (cue.kind === "sound") {
    var sound = soundById(cue.soundId);
    if (!sound) {
      playError = "Cue " + cue.number + " “" + cue.title + "” has no sound attached. Fix it in Setup.";
      settleAfter(cue, index, depth);
      return;
    }
    playInstance("cue:" + cue.id, cue.id, sound, cue.title,
      cue.volume != null ? cue.volume : sound.volume, cue.loop);
    settleAfter(cue, index, depth);
  } else if (cue.kind === "wait") {
    setStandby(cue.id);
    activeWait = { cueId: cue.id, endsAt: Date.now() + (cue.waitSec || 1) * 1000 };
    setTimeout(checkTimers, (cue.waitSec || 1) * 1000 + 20);
    render();
  } else if (cue.kind === "manual") {
    settleAfter(cue, index, depth);
  } else if (cue.kind === "fade") {
    var key = cue.targetCueId ? "cue:" + cue.targetCueId : null;
    if (key && instances.has(key)) fadeInstance(key, cue.fadeToVolume, cue.fadeSec);
    else showStatus("Fade cue " + cue.number + ": its target is not playing, so nothing faded.");
    settleAfter(cue, index, depth);
  } else if (cue.kind === "stop") {
    if (cue.targetCueId) stopInstance("cue:" + cue.targetCueId);
    else Array.from(instances.keys()).forEach(stopInstance);
    settleAfter(cue, index, depth);
  } else if (cue.kind === "pause") {
    var pkey = cue.targetCueId ? "cue:" + cue.targetCueId : null;
    var inst = pkey ? instances.get(pkey) : null;
    if (inst) {
      if (inst.el.paused) inst.el.play().catch(function () {});
      else inst.el.pause();
    } else {
      showStatus("Pause cue " + cue.number + ": its target is not playing.");
    }
    settleAfter(cue, index, depth);
  }
}
function completeWait() {
  if (!activeWait) return;
  var list = cues();
  var idx = list.findIndex(function (c) { return c.id === activeWait.cueId; });
  activeWait = null;
  if (list[idx]) settleAfter(list[idx], idx, 0);
  else render();
}
function checkTimers() {
  var now = Date.now();
  if (activeWait && now >= activeWait.endsAt) completeWait();
  if (pendingAuto && now >= pendingAuto.endsAt) {
    var list = cues();
    var idx = list.findIndex(function (c) { return c.id === pendingAuto.cueId; });
    var cue = list[idx];
    pendingAuto = null;
    if (cue && standbyId() === cue.id) fireCue(cue, idx, 0);
    else render();
  }
}
setInterval(function () {
  checkTimers();
  // Progress bars + countdowns without a full re-render.
  document.querySelectorAll("[data-progress]").forEach(function (bar) {
    var inst = instances.get(bar.getAttribute("data-progress"));
    if (inst && isFinite(inst.el.duration) && inst.el.duration > 0) {
      bar.style.width = Math.min(100, inst.el.currentTime / inst.el.duration * 100) + "%";
    }
  });
  var cd = $("[data-countdown]");
  if (cd) {
    var ends = activeWait ? activeWait.endsAt : pendingAuto ? pendingAuto.endsAt : null;
    if (ends) cd.textContent = Math.max(0, (ends - Date.now()) / 1000).toFixed(1) + "s";
  }
}, 100);

function go() {
  if (activeWait) { completeWait(); return; }
  var list = cues();
  var idx = list.findIndex(function (c) { return c.id === standbyId(); });
  if (list[idx]) fireCue(list[idx], idx, 0);
}
function toggleTile(sound) {
  var key = "sound:" + sound.id;
  if (instances.has(key)) { stopInstance(key); render(); }
  else playInstance(key, null, sound, sound.title, sound.volume, false);
}
function resetShow() {
  panicStop();
  var list = cues();
  setStandby(list.length ? list[0].id : null, false);
  render();
}
