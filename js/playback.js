// Live Cue Board — playback engine (GO, cues, fades, stops).
// ---------- playback engine ----------
function clearCrossfadeTimer(inst) {
  if (inst && inst.crossfadeTimer) clearTimeout(inst.crossfadeTimer);
  if (inst) inst.crossfadeTimer = null;
}
function cancelFade(inst) {
  if (!inst) return;
  if (inst.fadeTimer) clearInterval(inst.fadeTimer);
  if (inst.fadeDoneTimer) clearTimeout(inst.fadeDoneTimer);
  inst.fadeTimer = null;
  inst.fadeDoneTimer = null;
  inst.fadingTo = null;
}
function applyInstanceVolume(inst) {
  if (!inst) return;
  inst.level = Math.min(1, Math.max(0, inst.level));
  inst.el.volume = Math.min(1,
    inst.level * state.settings.masterVolume);
}
function removeInstance(key) {
  var inst = instances.get(key);
  cancelFade(inst);
  if (inst && inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
  clearCrossfadeTimer(inst);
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
function panicStop(logIt) {
  var wasActive = instances.size > 0 || activeWait || pendingAuto ||
    pendingFollow.length > 0 || cueCountdown;
  if (!wasActive) { render(); return; }
  if (logIt) addLog("stop", "Stop all");
  Array.from(instances.keys()).forEach(stopInstance);
  activeWait = null;
  pendingAuto = null;
  pendingFollow = [];
  cueCountdown = null;
  undoGo = null;
  pauseTimecode();
  render();
}
// Smooth fades, animated per frame instead of in coarse steps.
// Curves are perceptual, not linear: a plain linear ramp sounds
// like it drops fast then hangs near silence. "in" / "out" are an
// equal-power pair (sin / cos), so a crossfade holds its loudness
// through the middle instead of dipping; the default ease is for
// plain fades up or down to a level.
function fadeCurve(name, t) {
  if (name === "in") return Math.sin(t * Math.PI / 2);
  if (name === "out") return 1 - Math.cos(t * Math.PI / 2);
  return t * t * (3 - 2 * t); // smoothstep
}
function fadeInstance(key, toLevel, seconds, curve) {
  var inst = instances.get(key);
  if (!inst) return;
  cancelFade(inst);
  // Fading to silence ends the cue, so its end-of-sound timers go
  // too. Fading to a level keeps them: the scheduled fade-out at
  // the end of the sound should still land.
  if (toLevel <= 0.001) {
    if (inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
    inst.fadeOutTimer = null;
    clearCrossfadeTimer(inst);
  }
  var from = inst.level;
  var target = Math.min(1, Math.max(0, toLevel));
  var durationMs = Math.max(30, (seconds || 0) * 1000);
  inst.fadingTo = target;
  // Timer-driven, not requestAnimationFrame: rAF stops in a hidden
  // tab, which froze crossfades mid-level when the operator
  // alt-tabbed away. The level is computed from elapsed time, so
  // even a throttled background timer lands the fade on schedule.
  var started = performance.now();
  function finish() {
    if (instances.get(key) !== inst) return;
    cancelFade(inst);
    inst.level = target;
    applyInstanceVolume(inst);
    if (target <= 0.001) { stopInstance(key); render(); }
  }
  function step() {
    if (instances.get(key) !== inst) { cancelFade(inst); return; }
    var t = Math.min(1, (performance.now() - started) / durationMs);
    inst.level = from + (target - from) * fadeCurve(curve, t);
    applyInstanceVolume(inst);
    if (t >= 1) finish();
  }
  step();
  if (instances.get(key) === inst && inst.fadingTo !== null) {
    inst.fadeTimer = setInterval(step, 25);
    inst.fadeDoneTimer = setTimeout(finish, durationMs + 30);
  }
}
// Pause/resume in one place, so a fade never keeps running (and
// silently changing the level) while its sound is paused.
function pauseInstance(inst) {
  if (!inst || inst.el.paused) return;
  cancelFade(inst);
  inst.el.pause();
  if (inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
  inst.fadeOutTimer = null;
  clearCrossfadeTimer(inst);
}
function resumeInstance(inst) {
  if (!inst || !inst.el.paused) return;
  inst.el.play().catch(function () {});
  scheduleFadeOut(inst);
  scheduleCrossfadeForInstance(inst);
}
// Fade-out envelope: land the fade at the end of the sound. A
// looping cue never ends, so it never fades out on its own.
function scheduleFadeOut(inst) {
  if (inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
  inst.fadeOutTimer = null;
  if (!inst.fadeOutSec || inst.el.loop) return;
  var realDuration = isFinite(inst.el.duration) && inst.el.duration > 0
    ? inst.el.duration : null;
  var duration = realDuration || inst.durationSec;
  if (!realDuration) {
    // Stored duration is a guess until metadata loads; reschedule
    // with the real length so the fade lands at the true end.
    inst.el.addEventListener("loadedmetadata", function onMeta() {
      inst.el.removeEventListener("loadedmetadata", onMeta);
      if (instances.get(inst.key) === inst && !inst.el.paused) {
        scheduleFadeOut(inst);
      }
    });
  }
  if (!duration) return;
  var remainingMs = Math.max(0,
    (duration - inst.fadeOutSec - inst.el.currentTime) * 1000);
  inst.fadeOutTimer = setTimeout(function () {
    inst.fadeOutTimer = null;
    if (instances.get(inst.key) === inst && !inst.el.paused) {
      fadeInstance(inst.key, 0, inst.fadeOutSec, "out");
    }
  }, remainingMs);
}
// Crossfade into the next song: with auto-follow ("next when this
// finishes"), start the next sound cue crossfadeSec before this one
// ends. fireCue then fades this cue out while the next fades in, so
// the two overlap instead of one ending before the other starts.
function scheduleCrossfade(inst, nextCueId) {
  clearCrossfadeTimer(inst);
  if (!inst || !inst.crossfadeSec || inst.el.loop || inst.el.paused) return;
  var next = cues().find(function (c) { return c.id === nextCueId; });
  if (!next || next.kind !== "sound") return;
  var realDuration = isFinite(inst.el.duration) && inst.el.duration > 0
    ? inst.el.duration : null;
  var duration = realDuration || inst.durationSec;
  if (!realDuration) {
    inst.el.addEventListener("loadedmetadata", function onMeta() {
      inst.el.removeEventListener("loadedmetadata", onMeta);
      if (instances.get(inst.key) === inst) {
        scheduleCrossfade(inst, nextCueId);
      }
    });
  }
  if (!duration) return;
  var remainingMs = Math.max(0,
    (duration - inst.crossfadeSec - inst.el.currentTime) * 1000);
  inst.crossfadeTimer = setTimeout(function () {
    inst.crossfadeTimer = null;
    var stillPending = pendingFollow.some(function (p) {
      return p.instanceKey === inst.key && p.nextCueId === nextCueId;
    });
    if (instances.get(inst.key) !== inst || inst.el.paused ||
        !stillPending || standbyId() !== nextCueId) return;
    var list = cues();
    var idx = list.findIndex(function (c) { return c.id === nextCueId; });
    if (list[idx]) fireCue(list[idx], idx, 0);
  }, remainingMs);
}
function scheduleCrossfadeForInstance(inst) {
  if (!inst) return;
  var pending = pendingFollow.find(function (p) {
    return p.instanceKey === inst.key;
  });
  if (pending) scheduleCrossfade(inst, pending.nextCueId);
}
function playInstance(key, cueId, sound, title, level, loop, opts) {
  var options = opts || {};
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
    if (inst) {
      inst.el.pause();
      cancelFade(inst);
      if (inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
      clearCrossfadeTimer(inst);
    }
    var el = new Audio(src);
    el.preload = "auto";
    inst = { key: key, el: el, src: src, soundId: sound.id, cueId: cueId,
      title: title, level: level, fadeTimer: null, fadeDoneTimer: null,
      fadingTo: null,
      fadeOutTimer: null,
      crossfadeTimer: null, fadeOutSec: 0, crossfadeSec: 0,
      durationSec: null };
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
  cancelFade(inst);
  if (inst.fadeOutTimer) clearTimeout(inst.fadeOutTimer);
  clearCrossfadeTimer(inst);
  inst.fadeOutTimer = null;
  inst.key = key;
  inst.cueId = cueId;
  inst.soundId = sound.id;
  inst.title = title;
  // An auto-crossfade already ends this cue by fading it into the
  // next song; a second end-of-sound fade would fight it.
  inst.fadeOutSec = options.suppressFadeOut ? 0 : (options.fadeOutSec || 0);
  inst.crossfadeSec = options.crossfadeSec || 0;
  inst.durationSec = options.durationSec || sound.durationSec || null;
  inst.el.loop = !!loop;
  var fadeInSec = options.fadeInSec || 0;
  inst.level = fadeInSec > 0 ? 0 : level;
  applyInstanceVolume(inst);
  try { inst.el.currentTime = 0; } catch (e) {}
  playError = null;
  scheduleFadeOut(inst);
  // Start the fade-in when audio actually starts, not while the
  // browser is still loading it, so none of the fade is spent
  // in silence.
  inst.el.play().then(function () {
    if (instances.get(key) === inst && fadeInSec > 0 && !inst.el.paused) {
      fadeInstance(key, level, fadeInSec, "in");
    }
    render();
  }).catch(function () {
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
      scheduleCrossfade(instances.get("cue:" + cue.id), next.id);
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
    // Crossfade: any playing cue that asked to fade into the next
    // song fades out now, and this cue fades in over the same time
    // (or its own longer fade-in, if it has one).
    var crossfadeSec = 0;
    if (soundSrc(sound)) {
      var loudest = -1;
      Array.from(instances.values()).forEach(function (inst) {
        if (inst.key === "cue:" + cue.id ||
            inst.key.indexOf("cue:") !== 0 || inst.el.paused ||
            !(inst.crossfadeSec > 0)) return;
        // Never fade longer than the song has left: pressing GO
        // near the end used to cut the old song hard when the file
        // ended mid-crossfade. The next cue fades in over the
        // same shortened time, so the pair still overlaps evenly.
        var fadeSec = inst.crossfadeSec;
        if (!inst.el.loop) {
          var dur = isFinite(inst.el.duration) && inst.el.duration > 0
            ? inst.el.duration : inst.durationSec;
          if (dur) {
            fadeSec = Math.min(fadeSec,
              Math.max(0.05, dur - inst.el.currentTime));
          }
        }
        if (inst.level > loudest) {
          loudest = inst.level;
          crossfadeSec = fadeSec;
        }
        clearCrossfadeTimer(inst);
        fadeInstance(inst.key, 0, fadeSec, "out");
      });
    }
    playInstance("cue:" + cue.id, cue.id, sound, cue.title,
      cue.volume != null ? cue.volume : sound.volume, cue.loop,
      { fadeInSec: Math.max(cue.fadeInSec || 0, crossfadeSec),
        fadeOutSec: cue.fadeOutSec, crossfadeSec: cue.crossfadeSec || 0,
        suppressFadeOut: cue.followMode === "follow" &&
          (cue.crossfadeSec || 0) > 0 && !cue.loop,
        durationSec: sound.durationSec });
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
      if (inst.el.paused) resumeInstance(inst);
      else pauseInstance(inst);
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
// Optional per-cue countdown. Off unless the cue turns it on; it
// starts when that cue becomes standby in Show view, and only
// auto-runs when the cue's auto-run switch is also on. Called from
// render() before painting, so it must not render itself.
function syncCueCountdown() {
  var list = cues();
  var standbyCue = list.find(function (c) { return c.id === standbyId(); });
  if (view !== "show" || !show() || !standbyCue || finished ||
      activeWait || pendingAuto || pendingFollow.length > 0 ||
      !standbyCue.countdownEnabled) {
    if (cueCountdown && (!standbyCue || cueCountdown.cueId !== standbyCue.id ||
        view !== "show" || finished || !standbyCue.countdownEnabled)) {
      cueCountdown = null;
    }
    return;
  }
  if (cueCountdown && cueCountdown.cueId === standbyCue.id) {
    if (cueCountdown.totalSec !== standbyCue.countdownSec ||
        cueCountdown.autoRun !== standbyCue.countdownAutoRun) {
      cueCountdown = {
        cueId: standbyCue.id,
        endsAt: Date.now() + standbyCue.countdownSec * 1000,
        totalSec: standbyCue.countdownSec,
        autoRun: standbyCue.countdownAutoRun, due: false,
      };
      setTimeout(checkTimers, standbyCue.countdownSec * 1000 + 20);
    }
    return;
  }
  cueCountdown = {
    cueId: standbyCue.id,
    endsAt: Date.now() + standbyCue.countdownSec * 1000,
    totalSec: standbyCue.countdownSec,
    autoRun: standbyCue.countdownAutoRun, due: false,
  };
  setTimeout(checkTimers, standbyCue.countdownSec * 1000 + 20);
}
function autoRunCountdownCue(cue, index) {
  captureUndoGo(cue);
  addLog("auto", "Countdown auto-run — cue " + cue.number +
    " “" + cue.title + "”", { cue: cue });
  startTimecode();
  cueCountdown = null;
  fireCue(cue, index, 0);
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
  if (cueCountdown && !cueCountdown.due && now >= cueCountdown.endsAt) {
    var clist = cues();
    var cidx = clist.findIndex(function (c) { return c.id === cueCountdown.cueId; });
    var ccue = clist[cidx];
    if (!ccue || standbyId() !== ccue.id) {
      cueCountdown = null;
      render();
    } else if (cueCountdown.autoRun) {
      autoRunCountdownCue(ccue, cidx);
    } else {
      cueCountdown = Object.assign({}, cueCountdown, { due: true });
      render();
    }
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
  var timer = activeWait || pendingAuto ||
    (cueCountdown && !cueCountdown.due ? cueCountdown : null);
  document.querySelectorAll("[data-countdown]").forEach(function (cd) {
    if (timer) {
      cd.textContent = fmtCountdown(
        Math.max(0, (timer.endsAt - Date.now()) / 1000));
    }
  });
  document.querySelectorAll("[data-elapsed]").forEach(function (el) {
    var inst = instances.get(el.getAttribute("data-elapsed"));
    if (inst) {
      el.textContent = fmtDuration(inst.el.currentTime) +
        (isFinite(inst.el.duration) && inst.el.duration > 0
          ? " / " + fmtDuration(inst.el.duration) : "");
    }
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
  // Live level meters, so a fade is visible while it happens.
  document.querySelectorAll("[data-level]").forEach(function (bar) {
    var inst = instances.get(bar.getAttribute("data-level"));
    if (inst) {
      bar.style.width = Math.round(inst.level * 100) + "%";
    }
  });
  document.querySelectorAll("[data-fade-btn]").forEach(function (btn) {
    var inst = instances.get(btn.getAttribute("data-fade-btn"));
    var fading = !!(inst && inst.fadingTo != null &&
      inst.fadingTo <= 0.001);
    btn.textContent = fading ? "Fading…" : "Fade out";
    btn.disabled = fading || !inst || inst.el.paused;
  });
}, 100);

function go() {
  if (activeWait) {
    var waitCue = cues().find(function (c) { return c.id === activeWait.cueId; });
    if (waitCue) {
      captureUndoGo(waitCue);
      addLog("go", "GO — skipped wait cue " + waitCue.number, { cue: waitCue });
    }
    startTimecode();
    cueCountdown = null;
    completeWait();
    return;
  }
  var list = cues();
  var idx = list.findIndex(function (c) { return c.id === standbyId(); });
  if (list[idx]) {
    captureUndoGo(list[idx]);
    addLog("go", (pendingAuto ? "GO now — cue " : "GO — cue ") +
      list[idx].number + " “" + list[idx].title + "”", { cue: list[idx] });
    startTimecode();
    cueCountdown = null;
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
  addLog("reset", "Reset show to first cue",
    { cue: list[0] || null, timecodeMs: 0 });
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
function resetTimecode(logIt) {
  var now = Date.now();
  timecode = {
    running: timecode.running,
    startedAt: timecode.running ? now : null,
    accumulatedMs: 0,
  };
  if (logIt) addLog("reset", "Reset timecode", { timecodeMs: 0 });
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
    cueCountdown: cueCountdown ? Object.assign({}, cueCountdown) : null,
    instances: Array.from(instances.values())
      .filter(function (inst) { return inst.key.indexOf("cue:") === 0; })
      .map(function (inst) {
        return {
          key: inst.key, cueId: inst.cueId, soundId: inst.soundId,
          title: inst.title, level: inst.level, loop: inst.el.loop,
          currentTime: inst.el.currentTime, duration: inst.el.duration,
          paused: inst.el.paused, fadeOutSec: inst.fadeOutSec || 0,
          crossfadeSec: inst.crossfadeSec || 0,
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
  cueCountdown = snapshot.cueCountdown
    ? Object.assign({}, snapshot.cueCountdown,
        { endsAt: snapshot.cueCountdown.endsAt + elapsedMs })
    : null;
  if (activeWait) setTimeout(checkTimers, Math.max(0, activeWait.endsAt - Date.now()) + 20);
  if (pendingAuto) setTimeout(checkTimers, Math.max(0, pendingAuto.endsAt - Date.now()) + 20);
  if (cueCountdown && !cueCountdown.due) {
    setTimeout(checkTimers, Math.max(0, cueCountdown.endsAt - Date.now()) + 20);
  }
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
    playInstance(saved.key, saved.cueId, sound, saved.title, saved.level,
      saved.loop, { fadeOutSec: saved.fadeOutSec || 0,
        crossfadeSec: saved.crossfadeSec || 0,
        durationSec: isFinite(saved.duration) ? saved.duration : null });
    var restored = instances.get(saved.key);
    if (restored) {
      try { restored.el.currentTime = startAt; } catch (e) {}
      if (saved.paused) restored.el.pause();
      else {
        scheduleFadeOut(restored);
        scheduleCrossfadeForInstance(restored);
      }
    }
  });
  undoGo = null;
  playError = null;
  addLog("undo", "Undo GO — back to cue " + snapshot.cueNumber +
    " “" + snapshot.cueTitle + "”", {
      cue: cues().find(function (c) { return c.id === snapshot.cueId; }) || null,
      timecodeMs: Math.round(snapshot.timecode.accumulatedMs),
    });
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
  cueCountdown = null;
  undoGo = null;
  instances.forEach(clearCrossfadeTimer);
  setStandby(id);
  render();
}
// Switching shows: timers, undo GO, and the clock start clean.
function clearShowRuntime() {
  activeWait = null;
  pendingAuto = null;
  pendingFollow = [];
  cueCountdown = null;
  undoGo = null;
  instances.forEach(clearCrossfadeTimer);
  finished = false;
  timecode = { running: false, startedAt: null, accumulatedMs: 0 };
}
