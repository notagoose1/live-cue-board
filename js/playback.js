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
  undoGo = null;
  pauseTimecode();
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
      ? "“" + title + "” is not in the sounds folder yet. Re-link its file in Setup → Sounds (cogwheel) to copy it in."
      : "Could not play “" + title + "” — it has no playable source.";
    render();
    return;
  }
  var inst = instances.get(key);
  if (!inst || inst.src !== src) {
    if (inst) { inst.el.pause(); if (inst.fadeTimer) clearInterval(inst.fadeTimer); }
    var el = new Audio(src);
    el.preload = "auto";
    inst = { key: key, el: el, src: src, soundId: sound.id, cueId: cueId, title: title, level: level, fadeTimer: null };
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
        : (sound.sourceType === "file" || sound.sourceType === "project")
          ? "Could not play “" + title + "”. Check that sounds/" + soundFilePath(sound) + " is still in the app folder, or re-link it in Setup."
          : "Could not play “" + title + "”. The file may be damaged or in a format this browser can't play.";
      render();
    });
  }
  if (inst.fadeTimer) clearInterval(inst.fadeTimer);
  inst.fadeTimer = null;
  inst.key = key;
  inst.cueId = cueId;
  inst.soundId = sound.id;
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
    pendingAuto = { cueId: next.id, endsAt: Date.now() + cue.followWaitSec * 1000, totalSec: cue.followWaitSec };
    setTimeout(checkTimers, cue.followWaitSec * 1000 + 20);
    render();
  } else if (cue.followMode === "follow") {
    setStandby(next.id);
    if (cue.kind === "sound" && !cue.loop && instances.has("cue:" + cue.id)) {
      pendingFollow = pendingFollow.filter(function (p) { return p.instanceKey !== "cue:" + cue.id; });
      pendingFollow.push({ instanceKey: "cue:" + cue.id, nextCueId: next.id });
      render();
    } else if (cue.kind === "fade") {
      pendingAuto = { cueId: next.id, endsAt: Date.now() + cue.fadeSec * 1000, totalSec: cue.fadeSec };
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
    activeWait = { cueId: cue.id, endsAt: Date.now() + (cue.waitSec || 1) * 1000, totalSec: cue.waitSec || 1 };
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
  var timer = activeWait || pendingAuto;
  document.querySelectorAll("[data-countdown]").forEach(function (cd) {
    if (timer) cd.textContent = Math.max(0, (timer.endsAt - Date.now()) / 1000).toFixed(1) + "s";
  });
  document.querySelectorAll("[data-countdown-bar]").forEach(function (bar) {
    if (timer && timer.totalSec > 0) {
      bar.style.width = Math.min(100, Math.max(0,
        (timer.endsAt - Date.now()) / (timer.totalSec * 1000) * 100)) + "%";
    }
  });
  document.querySelectorAll("[data-timecode]").forEach(function (el) {
    el.textContent = fmtTimecode(timecodeMsAt());
  });
}, 100);

function go() {
  if (activeWait) {
    var waitCue = cues().find(function (c) { return c.id === activeWait.cueId; });
    if (waitCue) captureUndoGo(waitCue);
    startTimecode();
    completeWait();
    return;
  }
  var list = cues();
  var idx = list.findIndex(function (c) { return c.id === standbyId(); });
  if (list[idx]) {
    captureUndoGo(list[idx]);
    startTimecode();
    fireCue(list[idx], idx, 0);
  }
}
function toggleTile(sound) {
  var key = "sound:" + sound.id;
  if (instances.has(key)) { stopInstance(key); render(); }
  else playInstance(key, null, sound, sound.title, sound.volume, false);
}
function resetShow() {
  panicStop();
  timecode = { running: false, startedAt: null, accumulatedMs: 0 };
  var list = cues();
  setStandby(list.length ? list[0].id : null, false);
  render();
}

// ---------- timecode ----------
// Starts on the first GO. Reset TC zeroes just the clock, without
// touching standby or playing cues: a running clock keeps running
// from zero, a paused one stays paused at zero.
function timecodeMsAt(at) {
  var when = at == null ? Date.now() : at;
  return timecode.accumulatedMs +
    (timecode.running && timecode.startedAt != null
      ? Math.max(0, when - timecode.startedAt) : 0);
}
function startTimecode() {
  if (!timecode.running) {
    timecode = { running: true, startedAt: Date.now(), accumulatedMs: timecode.accumulatedMs };
  }
}
function pauseTimecode() {
  if (timecode.running && timecode.startedAt != null) {
    timecode = {
      running: false, startedAt: null,
      accumulatedMs: timecode.accumulatedMs + Math.max(0, Date.now() - timecode.startedAt),
    };
  }
}
function resetTimecode() {
  var now = Date.now();
  timecode = {
    running: timecode.running,
    startedAt: timecode.running ? now : null,
    accumulatedMs: 0,
  };
  render();
}

// ---------- undo GO (Enter) ----------
// Snapshot everything a GO is about to change, so an accidental
// GO can be reversed: standby, timers, playing cue sounds, and
// the timecode all go back to how they were before it fired.
function captureUndoGo(cue) {
  var s = show();
  if (!s) return;
  undoGo = {
    showId: s.id,
    cueId: cue.id,
    cueNumber: cue.number,
    cueTitle: cue.title,
    standbyId: standbyId(),
    finished: finished,
    activeWait: activeWait ? Object.assign({}, activeWait) : null,
    pendingAuto: pendingAuto ? Object.assign({}, pendingAuto) : null,
    pendingFollow: pendingFollow.slice(),
    instances: Array.from(instances.values())
      .filter(function (inst) { return inst.key.indexOf("cue:") === 0; })
      .map(function (inst) {
        return {
          key: inst.key, cueId: inst.cueId, soundId: inst.soundId,
          title: inst.title, level: inst.level, loop: inst.el.loop,
          currentTime: inst.el.currentTime, duration: inst.el.duration,
          paused: inst.el.paused,
        };
      }),
    timecode: Object.assign({}, timecode),
    capturedAt: Date.now(),
  };
}
function undoLastGo() {
  var snapshot = undoGo;
  var s = show();
  if (!snapshot || !s || snapshot.showId !== s.id) return;
  var elapsedMs = Math.max(0, Date.now() - snapshot.capturedAt);
  Array.from(instances.keys()).forEach(function (key) {
    if (key.indexOf("cue:") === 0) stopInstance(key);
  });
  activeWait = snapshot.activeWait
    ? Object.assign({}, snapshot.activeWait, { endsAt: snapshot.activeWait.endsAt + elapsedMs })
    : null;
  pendingAuto = snapshot.pendingAuto
    ? Object.assign({}, snapshot.pendingAuto, { endsAt: snapshot.pendingAuto.endsAt + elapsedMs })
    : null;
  pendingFollow = snapshot.pendingFollow.slice();
  if (activeWait) setTimeout(checkTimers, Math.max(0, activeWait.endsAt - Date.now()) + 20);
  if (pendingAuto) setTimeout(checkTimers, Math.max(0, pendingAuto.endsAt - Date.now()) + 20);
  timecode = Object.assign({}, snapshot.timecode);
  setStandby(snapshot.standbyId, snapshot.finished);
  snapshot.instances.forEach(function (saved) {
    var sound = soundById(saved.soundId);
    if (!sound) return;
    var startAt = saved.currentTime + (saved.paused ? 0 : elapsedMs / 1000);
    if (!saved.loop && isFinite(saved.duration) && saved.duration > 0 &&
        startAt >= saved.duration) return;
    if (saved.loop && isFinite(saved.duration) && saved.duration > 0) {
      startAt %= saved.duration;
    }
    playInstance(saved.key, saved.cueId, sound, saved.title, saved.level, saved.loop);
    var restored = instances.get(saved.key);
    if (restored) {
      try { restored.el.currentTime = startAt; } catch (e) {}
      if (saved.paused) restored.el.pause();
    }
  });
  undoGo = null;
  playError = null;
  render();
  showStatus("Undid GO. Standby is back on cue " + snapshot.cueNumber +
    " \u201c" + snapshot.cueTitle + "\u201d.");
}
// Manual standby jump: pending timers and the undo-GO snapshot no
// longer describe this position, so they are cleared.
function jumpStandby(id) {
  activeWait = null;
  pendingAuto = null;
  pendingFollow = [];
  undoGo = null;
  setStandby(id);
  render();
}
// Switching shows: timers, undo GO, and the clock start clean.
function clearShowRuntime() {
  activeWait = null;
  pendingAuto = null;
  pendingFollow = [];
  undoGo = null;
  finished = false;
  timecode = { running: false, startedAt: null, accumulatedMs: 0 };
}
