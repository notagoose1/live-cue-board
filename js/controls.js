// Live Cue Board — buttons, keyboard, dialogs wiring, and startup.
// ---------- events ----------
function fieldValue(id) {
  var el = document.getElementById(id);
  return el ? el.value : "";
}
function twoStep(key, fn) {
  if (confirmAction === key) {
    confirmAction = null;
    fn();
  } else {
    confirmAction = key;
    render();
    setTimeout(function () {
      if (confirmAction === key) { confirmAction = null; render(); }
    }, 4000);
  }
}
var holdTimer = null;

// Sound options save themselves, like cue edits. Typing settles,
// then the fields commit without closing the dialog.
var soundSaveTimer = null;
function saveSoundOptions() {
  if (!dialog || dialog.type !== "options") return;
  var sound = soundById(dialog.soundId);
  if (!sound || !document.getElementById("opt-title")) return;
  var title = fieldValue("opt-title").trim();
  if (title) sound.title = title.slice(0, 120);
  sound.note = fieldValue("opt-note").trim().slice(0, 500);
  var volume = Number(fieldValue("opt-volume"));
  if (isFinite(volume)) sound.volume = Math.min(1, Math.max(0, volume / 100));
  sound.pageId = fieldValue("opt-page") || null;
  save();
}
function scheduleSoundSave() {
  if (soundSaveTimer) clearTimeout(soundSaveTimer);
  soundSaveTimer = setTimeout(function () {
    soundSaveTimer = null;
    saveSoundOptions();
  }, 400);
}
// Keep the screen awake while running the show.
var wakeLock = null;
function requestWakeLock() {
  if (view !== "show" || !("wakeLock" in navigator) || wakeLock) return;
  navigator.wakeLock.request("screen").then(function (lock) {
    wakeLock = lock;
    lock.addEventListener("release", function () { wakeLock = null; });
  }).catch(function () {});
}

// Read the cue inspector into a fields object. Returns {error}
// instead when a number is out of range, so Save can say why.
function readInspector(cue) {
  function num(id, label, min, max, fallback) {
    var raw = fieldValue(id);
    if (raw === "") return fallback;
    var n = Number(raw);
    if (!isFinite(n) || n < min || n > max) {
      throw new Error(label + " must be between " + min + " and " + max + ".");
    }
    return n;
  }
  function checked(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }
  var fields = {
    number: fieldValue("cue-number").trim().slice(0, 12) || cue.number,
    title: fieldValue("cue-title").trim().slice(0, 120) || cue.title,
    note: fieldValue("cue-note").trim().slice(0, 300),
    soundId: cue.soundId,
    targetCueId: cue.targetCueId,
    waitSec: cue.waitSec,
    volume: cue.volume,
    loop: cue.loop,
    followMode: fieldValue("cue-follow") || "manual",
    followWaitSec: num("cue-follow-wait", "Pause before next cue", 0.5, 600, cue.followWaitSec),
    fadeSec: cue.fadeSec,
    fadeToVolume: cue.fadeToVolume,
    countdownEnabled: checked("cue-countdown-enabled"),
    countdownSec: cue.countdownSec,
    countdownAutoRun: cue.countdownAutoRun,
    fadeInSec: cue.fadeInSec,
    fadeOutSec: cue.fadeOutSec,
    crossfadeSec: cue.crossfadeSec || 0,
  };
  if (cue.kind === "sound") {
    fields.soundId = fieldValue("cue-sound") || null;
    fields.volume = checked("cue-use-sound-level")
      ? null : Number(fieldValue("cue-volume")) / 100;
    fields.loop = checked("cue-loop");
    fields.fadeInSec = num("cue-fade-in", "Fade in", 0, 60, 0);
    fields.fadeOutSec = num("cue-fade-out", "Fade out", 0, 60, 0);
    fields.crossfadeSec = num("cue-crossfade", "Crossfade to next cue", 0, 60, 0);
  }
  if (cue.kind === "wait") {
    fields.waitSec = num("cue-wait", "Wait length", 0.5, 600, cue.waitSec || 1);
  }
  if (["fade", "stop", "pause"].indexOf(cue.kind) >= 0) {
    fields.targetCueId = fieldValue("cue-target") || null;
  }
  if (cue.kind === "fade") {
    fields.fadeSec = num("cue-fade-sec", "Fade time", 0.1, 60, cue.fadeSec);
    fields.fadeToVolume = Math.min(1, Math.max(0,
      Number(fieldValue("cue-fade-to")) / 100 || 0));
  }
  if (fields.countdownEnabled) {
    fields.countdownSec = num("cue-countdown-sec", "Countdown length",
      0.5, 3600, cue.countdownSec);
    fields.countdownAutoRun = checked("cue-countdown-auto");
  }
  return fields;
}
// Draft unsaved inspector edits on this device.
function saveCueDraft() {
  var cue = cues().find(function (c) { return c.id === selectedCueId; });
  if (!cue || !document.getElementById("cue-number")) return;
  try {
    localStorage.setItem(cueDraftKey(cue.id),
      JSON.stringify(readInspector(cue)));
  } catch (e) { /* invalid number mid-typing; keep the last draft */ }
}

// Cue edits save themselves. Typing/dragging drafts locally and
// commits once it settles; releasing a slider or leaving a field
// commits right away. One undo step per editing burst.
var cueCommitTimer = null;
var lastCueCommitAt = 0;
var lastCueCommitId = null;
function applyCueFields(cue, fields) {
  var changed = Object.keys(fields).some(function (k) {
    return fields[k] !== cue[k];
  });
  if (!changed) { clearCueDraft(cue.id); return false; }
  var now = Date.now();
  if (lastCueCommitId !== cue.id || now - lastCueCommitAt > 2500) {
    pushUndo();
  }
  lastCueCommitId = cue.id;
  lastCueCommitAt = now;
  Object.assign(cue, fields);
  clearCueDraft(cue.id);
  save();
  return true;
}
function commitCueEdits() {
  var cue = cues().find(function (c) { return c.id === selectedCueId; });
  if (!cue || !document.getElementById("cue-number")) return false;
  var fields;
  try { fields = readInspector(cue); }
  catch (err) {
    var el = document.querySelector("[data-cue-save-state]");
    if (el) el.textContent = "● " + err.message;
    return false;
  }
  return applyCueFields(cue, fields);
}
function scheduleCueCommit() {
  if (cueCommitTimer) clearTimeout(cueCommitTimer);
  cueCommitTimer = setTimeout(function () {
    cueCommitTimer = null;
    if (commitCueEdits()) render();
  }, 500);
}
// Live fade preview while dragging/typing, without a re-render.
function updateFadeVisual() {
  function val(id) {
    var n = Number(fieldValue(id));
    return isFinite(n) && n > 0 ? n : 0;
  }
  var fadeIn = val("cue-fade-in"), fadeOut = val("cue-fade-out");
  var cross = val("cue-crossfade");
  var inShape = document.querySelector('[data-fade-shape="in"]');
  var outShape = document.querySelector('[data-fade-shape="out"]');
  var inTag = document.querySelector('[data-fade-tag="in"]');
  var outTag = document.querySelector('[data-fade-tag="out"]');
  if (inShape) inShape.style.width = Math.min(45, fadeIn * 3) + "%";
  if (outShape) {
    outShape.style.width =
      Math.min(45, Math.max(fadeOut, cross) * 3) + "%";
  }
  if (inTag) inTag.textContent = "IN " + fmtSec(fadeIn);
  if (outTag) {
    outTag.textContent = cross > 0 && fadeOut <= 0
      ? "CROSSFADE " + fmtSec(cross) : "OUT " + fmtSec(fadeOut);
  }
  ["cue-fade-in", "cue-fade-out", "cue-crossfade", "cue-fade-sec"]
    .forEach(function (id) {
      var label = document.querySelector(
        '[data-fade-value="' + id + '"]');
      if (label) {
        var v = val(id);
        label.textContent = v > 0 ? fmtSec(v) : "Off";
      }
      document.querySelectorAll(
        '[data-action="fade-chip"][data-id^="' + id + ':"]')
        .forEach(function (chip) {
          var sec = Number(chip.getAttribute("data-id").split(":")[1]);
          var on = sec === val(id);
          chip.classList.toggle("on", on);
          chip.setAttribute("aria-pressed", on);
        });
    });
}

// Header Shows tab + ? help walkthrough.
function closeShowsMenu() {
  showsMenuOpen = false;
  showsMenuError = null;
  if (confirmAction && confirmAction.indexOf("delete-show-menu:") === 0) {
    confirmAction = null;
  }
}
function createShowFromMenu() {
  if (state.locked) return;
  var name = fieldValue("new-show-name-menu").trim().slice(0, 80);
  if (!name) {
    showsMenuError = "Give the new show a name first.";
    render();
    var input = document.getElementById("new-show-name-menu");
    if (input) input.focus();
    return;
  }
  var newShow = { id: uid("show"), name: name };
  state.shows.push(newShow);
  clearShowRuntime();
  state.selectedShowId = newShow.id;
  closeShowsMenu();
  save(); render();
  showStatus("Created “" + name + "”.");
}
function deleteShowById(id) {
  var target = state.shows.find(function (s) { return s.id === id; });
  if (!target) return;
  var wasCurrent = state.selectedShowId === id;
  state.cues = state.cues.filter(function (c) { return c.showId !== id; });
  state.logEntries = (state.logEntries || []).filter(function (e) {
    return e.showId !== id;
  });
  state.shows = state.shows.filter(function (s) { return s.id !== id; });
  delete state.standbyByShow[id];
  if (wasCurrent) {
    clearShowRuntime();
    state.selectedShowId = state.shows.length ? state.shows[0].id : null;
  }
  save(); render();
  showStatus("Deleted show “" + target.name + "”. Library sounds were kept.");
}
function goToHelpStep(index) {
  helpStep = Math.min(HELP_STEPS.length - 1, Math.max(0, index));
  var step = HELP_STEPS[helpStep];
  if (step && step.view &&
      !(state.locked && (step.view === "setup" || step.view === "settings"))) {
    view = step.view;
    if (step.setupTab) setupTab = step.setupTab;
    if (view === "show" && state.settings.autoLockOnShow) state.locked = true;
    save();
  }
  render();
}

document.addEventListener("submit", function (event) {
  var form = event.target.getAttribute("data-form");
  if (form === "create-show-menu") {
    event.preventDefault();
    createShowFromMenu();
  } else if (form === "log-note") {
    event.preventDefault();
    var note = fieldValue("log-note").trim();
    if (!note) {
      logError = "Write the note first.";
      render();
      return;
    }
    logError = null;
    addLog("note", "Operator note", { note: note.slice(0, 1000) });
    render();
  } else if (form === "rename-page" || form === "rename-show") {
    event.preventDefault();
    var name = fieldValue("rename-input").trim();
    var id = event.target.getAttribute("data-id");
    if (!name) { showStatus("Give it a name first."); return; }
    if (form === "rename-page") {
      var page = state.pages.find(function (x) { return x.id === id; });
      if (page) page.name = name.slice(0, 60);
    } else {
      var renShow = state.shows.find(function (x) { return x.id === id; });
      if (renShow) renShow.name = name.slice(0, 80);
    }
    renameTarget = null;
    save(); render();
  }
});
// Tapping outside the Shows panel closes it.
document.addEventListener("pointerdown", function (event) {
  if (showsMenuOpen && !event.target.closest(".shows-wrap")) {
    closeShowsMenu();
    render();
  }
});

document.addEventListener("click", function (event) {
  var target = event.target.closest("[data-action]");
  if (!target) return;
  var action = target.getAttribute("data-action");
  var id = target.getAttribute("data-id");

  if (action === "close-dialog") {
    // Only the overlay itself or an explicit close button closes.
    if (target.classList.contains("overlay") && event.target !== target) return;
    dialog = null; dialogErrors = []; capturingHotkeyFor = null;
    render();
    return;
  }
  switch (action) {
    case "view":
      view = target.getAttribute("data-view");
      if (view === "show" && state.settings.autoLockOnShow) state.locked = true;
      save(); render(); requestWakeLock();
      break;
    case "shows-toggle":
      if (showsMenuOpen) closeShowsMenu();
      else { showsMenuOpen = true; showsMenuError = null; helpOpen = false; }
      render();
      break;
    case "shows-close": closeShowsMenu(); render(); break;
    case "switch-show": {
      var targetShow = state.shows.find(function (s) { return s.id === id; });
      if (!targetShow) break;
      var changed = state.selectedShowId !== id;
      if (changed) clearShowRuntime();
      state.selectedShowId = id;
      closeShowsMenu();
      save(); render();
      if (changed) showStatus("Switched to “" + targetShow.name + "”.");
      break;
    }
    case "delete-show-menu":
      if (!state.locked) { confirmAction = "delete-show-menu:" + id; render(); }
      break;
    case "keep-show": confirmAction = null; render(); break;
    case "confirm-delete-show":
      confirmAction = null;
      if (!state.locked) deleteShowById(id);
      break;
    case "help-open":
      closeShowsMenu();
      helpOpen = true; helpStep = 0; render();
      break;
    case "help-close": helpOpen = false; render(); break;
    case "help-back": goToHelpStep(helpStep - 1); break;
    case "help-next":
      if (helpStep >= HELP_STEPS.length - 1) { helpOpen = false; render(); }
      else goToHelpStep(helpStep + 1);
      break;
    case "help-step": goToHelpStep(Number(id) || 0); break;
    case "help-action":
      if (id === "shows") { showsMenuOpen = true; showsMenuError = null; render(); }
      else if (id === "add-sounds" && !state.locked) {
        dialog = { type: "add" }; dialogErrors = []; refreshStorage(); render();
      }
      break;
    case "theme":
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
      save(); render();
      break;
    case "set-theme":
      state.settings.theme = id; save(); render();
      break;
    case "set-layout":
      state.settings.layoutMode = id; save(); render();
      break;
    case "panic": panicStop(true); break;
    case "check-show": showCheckOpen = !showCheckOpen; render(); break;
    case "check-fix":
      selectedCueId = id; view = "setup"; setupTab = "cues";
      showCheckOpen = true; save(); render();
      break;
    case "clear-sound-search": soundSearch = ""; render(); break;
    case "go": go(); break;
    case "undo-go": undoLastGo(); break;
    case "tc-toggle":
      if (timecode.running) pauseTimecode(); else startTimecode();
      render();
      break;
    case "tc-reset": resetTimecode(true); break;
    case "reset-show": resetShow(); break;
    case "lock-show":
      state.locked = true; save(); render();
      showStatus("Show locked. Editing is off; GO, tiles, and Stop all still work.");
      break;
    case "lock-now":
      state.locked = true; view = "show"; save(); render();
      showStatus("Show locked. Editing is off; GO, tiles, and Stop all still work.");
      break;
    case "unlock-hold": break; // handled on pointerdown below
    case "rescan": rescanProjectFiles(true); break;
    case "connect-folder": connectFolder(false); break;
    case "choose-folder": connectFolder(true); break;
    case "disconnect-folder": disconnectFolder(); break;
    case "install":
      if (installPrompt) {
        var showInstall = installPrompt.prompt.bind(installPrompt);
        showInstall();
        installPrompt.userChoice.then(function () { installPrompt = null; render(); });
      }
      break;
    case "dismiss-status": statusMsg = null; render(); break;
    case "open-add": dialog = { type: "add" }; dialogErrors = []; refreshStorage(); render(); break;
    case "page-tab": selectedPage = id; render(); break;
    case "setup-tab": setupTab = id; render(); break;
    case "tile": {
      var tileSound = soundById(id);
      if (tileSound) toggleTile(tileSound);
      break;
    }
    case "sound-options":
      dialog = { type: "options", soundId: id }; dialogErrors = []; render();
      break;
    case "cue-main": {
      var cue = cues().find(function (c) { return c.id === id; });
      if (!cue) break;
      if (target.getAttribute("data-context") === "setup") {
        selectedCueId = cue.id; render();
      } else if (cue.kind === "sound") {
        var key = "cue:" + cue.id;
        if (instances.has(key)) { stopInstance(key); render(); }
        else {
          var idx = cues().indexOf(cue);
          fireCue(cue, idx, 0);
        }
      } else {
        jumpStandby(cue.id);
      }
      break;
    }
    case "standby-here": jumpStandby(id); break;
    case "cue-up": moveCue(id, -1); break;
    case "cue-down": moveCue(id, 1); break;
    case "add-cue": addCue(id, null); break;
    case "add-audio-cue": {
      var picked = soundById(fieldValue("new-cue-sound"));
      if (picked) addCue("sound", picked);
      else showStatus("Pick a sound from the board first.");
      break;
    }
    case "renumber":
      pushUndo();
      cues().forEach(function (cue, i) { cue.number = String(i + 1); });
      save(); render(); showStatus("Cues renumbered 1, 2, 3…");
      break;
    case "save-cue": {
      var editCue = cues().find(function (c) { return c.id === id; });
      if (!editCue) break;
      var fields;
      try { fields = readInspector(editCue); }
      catch (err) { showStatus(err.message); break; }
      applyCueFields(editCue, fields);
      render();
      showStatus("Cue " + editCue.number + " saved.");
      break;
    }
    case "discard-cue-draft":
      clearCueDraft(id);
      render();
      showStatus("Unsaved edits discarded.");
      break;
    case "cue-preset": {
      // data-id carries the preset name here, not a cue id.
      var preset = id;
      var target = cues().find(function (c) { return c.id === selectedCueId; });
      if (!target) break;
      var draftFields;
      try { draftFields = readInspector(target); }
      catch (err) { draftFields = Object.assign({}, target); }
      if (preset === "manual") {
        draftFields.followMode = "manual";
        draftFields.countdownEnabled = false;
        draftFields.countdownAutoRun = false;
      } else if (preset === "follow") {
        draftFields.followMode = "follow";
      } else if (preset === "crossfade") {
        draftFields.followMode = "follow";
        if (!(draftFields.crossfadeSec > 0)) draftFields.crossfadeSec = 3;
        draftFields.fadeOutSec = 0;
      } else if (preset === "continue") {
        draftFields.followMode = "continue";
      } else if (preset === "countdown") {
        draftFields.countdownEnabled = true;
        draftFields.countdownAutoRun = true;
        if (!(draftFields.countdownSec > 0)) draftFields.countdownSec = 10;
      }
      applyCueFields(target, draftFields);
      render();
      break;
    }
    case "fade-chip": {
      var chipCue = cues().find(function (c) { return c.id === selectedCueId; });
      if (!chipCue) break;
      var chipParts = String(id).split(":");
      var chipField = { "cue-fade-in": "fadeInSec",
        "cue-fade-out": "fadeOutSec", "cue-crossfade": "crossfadeSec",
        "cue-fade-sec": "fadeSec" }[chipParts[0]];
      if (!chipField) break;
      var chipFields;
      try { chipFields = readInspector(chipCue); }
      catch (err) { chipFields = Object.assign({}, chipCue); }
      chipFields[chipField] = Number(chipParts[1]) || 0;
      applyCueFields(chipCue, chipFields);
      render();
      break;
    }
    case "fade-preset": {
      var presetCue = cues().find(function (c) {
        return c.id === selectedCueId;
      });
      if (!presetCue) break;
      var presetFields;
      try { presetFields = readInspector(presetCue); }
      catch (err) { presetFields = Object.assign({}, presetCue); }
      if (id === "none") {
        presetFields.fadeInSec = 0;
        presetFields.fadeOutSec = 0;
        presetFields.crossfadeSec = 0;
      } else if (id === "gentle") {
        presetFields.fadeInSec = 1;
        presetFields.fadeOutSec = 2;
        presetFields.crossfadeSec = 0;
      } else if (id === "crossfade" || id === "long") {
        presetFields.crossfadeSec = id === "long" ? 6 : 3;
        presetFields.fadeOutSec = 0;
        if (!presetCue.loop) presetFields.followMode = "follow";
      }
      applyCueFields(presetCue, presetFields);
      render();
      showStatus(id === "none" ? "Fades off for cue " + presetCue.number + "."
        : id === "gentle" ? "Gentle fade in + out on cue " + presetCue.number + "."
        : "Cue " + presetCue.number + " crossfades into the next song.");
      break;
    }
    case "fade-cue-preset": {
      var fcCue = cues().find(function (c) { return c.id === selectedCueId; });
      if (!fcCue) break;
      var fcFields;
      try { fcFields = readInspector(fcCue); }
      catch (err) { fcFields = Object.assign({}, fcCue); }
      fcFields.fadeToVolume = id === "half" ? 0.5 : id === "up" ? 1 : 0;
      if (!(fcFields.fadeSec > 0)) fcFields.fadeSec = 2;
      applyCueFields(fcCue, fcFields);
      render();
      break;
    }
    case "delete-cue":
      if (state.settings.confirmDeleteCue) twoStep("delete-cue:" + id, function () { deleteCue(id); });
      else deleteCue(id);
      break;
    case "undo": applyUndo(); break;
    case "redo": applyRedo(); break;
    case "sound-add-cue": {
      var addSound = soundById(id);
      if (addSound) { addCue("sound", addSound); dialog = null; render(); }
      break;
    }
    case "sound-up":
    case "sound-down": {
      var sIdx = state.sounds.findIndex(function (s) { return s.id === id; });
      var tIdx = sIdx + (action === "sound-up" ? -1 : 1);
      if (sIdx >= 0 && tIdx >= 0 && tIdx < state.sounds.length) {
        var tmp = state.sounds[sIdx];
        state.sounds[sIdx] = state.sounds[tIdx];
        state.sounds[tIdx] = tmp;
        save(); render();
      }
      break;
    }
    case "save-sound": {
      var saveSound = soundById(id);
      if (!saveSound) break;
      var title = fieldValue("opt-title").trim();
      if (!title) { dialogErrors = ["Give the sound a name."]; render(); break; }
      saveSound.title = title;
      saveSound.note = fieldValue("opt-note").trim().slice(0, 500);
      saveSound.volume = Number(fieldValue("opt-volume")) / 100;
      saveSound.pageId = fieldValue("opt-page") || null;
      save(); dialog = null; render();
      showStatus("Saved “" + title + "”.");
      break;
    }
    case "delete-sound":
      twoStep("delete-sound:" + id, function () {
        var removed = soundById(id);
        stopInstance("sound:" + id);
        state.sounds = state.sounds.filter(function (s) { return s.id !== id; });
        dialog = null; save(); render();
        // Remove the audio file too, unless another sound uses it.
        var stillUsed = removed && state.sounds.some(function (s) {
          return soundFilePath(s) && soundFilePath(s) === soundFilePath(removed);
        });
        if (removed && removed.sourceType === "local" && removed.localKey) {
          window.LCBStorage.deleteLocalSound(removed.localKey);
        }
        if (removed && !stillUsed &&
            (removed.sourceType === "file" || removed.sourceType === "project")) {
          if (folderReady()) {
            window.LCBStorage.deleteAudioFile(soundFilePath(removed))
              .then(function () { save(); });
            showStatus("Sound removed from the library and sounds folder.");
          } else {
            showStatus("Sound removed from the library. Its file stays in sounds/ until the app folder is connected.");
          }
        } else {
          showStatus("Sound removed from the library.");
        }
      });
      break;
    case "capture-hotkey": capturingHotkeyFor = id; render(); break;
    case "clear-hotkey": {
      var clearSound = soundById(id);
      if (clearSound) { clearSound.hotkey = null; save(); render(); }
      break;
    }
    case "create-page": {
      var pageName = fieldValue("new-page-name").trim();
      if (!pageName) { showStatus("Give the page a name first."); break; }
      state.pages.push({ id: uid("page"), name: pageName });
      save(); render();
      break;
    }
    case "rename-page":
      renameTarget = { kind: "page", id: id };
      render();
      var pageInput = document.getElementById("rename-input");
      if (pageInput) { pageInput.focus(); pageInput.select(); }
      break;
    case "delete-page":
      twoStep("delete-page:" + id, function () {
        state.sounds.forEach(function (s) { if (s.pageId === id) s.pageId = null; });
        state.pages = state.pages.filter(function (p) { return p.id !== id; });
        save(); render();
      });
      break;
    case "create-show": {
      var showName = fieldValue("new-show-name").trim();
      if (!showName) { showStatus("Give the show a name first."); break; }
      var newShow = { id: uid("show"), name: showName };
      state.shows.push(newShow);
      clearShowRuntime();
      state.selectedShowId = newShow.id;
      save(); render();
      break;
    }
    case "open-show":
      if (state.selectedShowId !== id) clearShowRuntime();
      state.selectedShowId = id; save(); view = "show"; render();
      break;
    case "rename-show":
      renameTarget = { kind: "show", id: id };
      render();
      var showInput = document.getElementById("rename-input");
      if (showInput) { showInput.focus(); showInput.select(); }
      break;
    case "cancel-rename":
      renameTarget = null;
      render();
      break;
    case "duplicate-show": {
      var srcShow = state.shows.find(function (s) { return s.id === id; });
      if (!srcShow) break;
      var copy = { id: uid("show"), name: srcShow.name + " copy" };
      state.shows.push(copy);
      var idMap = {};
      state.cues.filter(function (c) { return c.showId === srcShow.id; })
        .forEach(function (cue) {
          var cloned = Object.assign({}, cue, { id: uid("cue"), showId: copy.id });
          idMap[cue.id] = cloned.id;
          state.cues.push(cloned);
        });
      state.cues.forEach(function (cue) {
        if (cue.showId === copy.id && cue.targetCueId && idMap[cue.targetCueId]) {
          cue.targetCueId = idMap[cue.targetCueId];
        }
      });
      save(); render();
      showStatus("Duplicated “" + srcShow.name + "”.");
      break;
    }
    case "delete-show":
      twoStep("delete-show:" + id, function () { deleteShowById(id); });
      break;
    case "export-show": exportShow(); break;
    case "download-zip": downloadAppZip(); break;
    case "reset-sizes":
      state.settings.fontScale = 1;
      state.settings.appZoom = 1;
      save(); render();
      showStatus("Font and app sizes reset to 100%.");
      break;
    case "save-standby-notes": {
      var noteCue = cues().find(function (c) { return c.id === id; });
      if (!noteCue || state.locked) break;
      noteCue.note = fieldValue("standby-cue-note").trim().slice(0, 300);
      var noteSound = noteCue.kind === "sound"
        ? soundById(noteCue.soundId) : null;
      if (noteSound && document.getElementById("standby-sound-note")) {
        noteSound.note =
          fieldValue("standby-sound-note").trim().slice(0, 500);
      }
      save();
      addLog("note",
        "Notes updated for cue " + noteCue.number +
          " \u201c" + noteCue.title + "\u201d",
        { cueNumber: noteCue.number, cueTitle: noteCue.title });
      render();
      showStatus("Notes saved for cue " + noteCue.number + ".");
      break;
    }
    case "instance-pause": {
      var pInst = instances.get(id);
      if (pInst) {
        if (pInst.el.paused) resumeInstance(pInst);
        else pauseInstance(pInst);
        render();
      }
      break;
    }
    case "instance-fade": fadeInstance(id, 0, 2, "out"); break;
    case "instance-stop": stopInstance(id); render(); break;
    case "export-log": {
      var s = show();
      var entries = logEntries().slice().reverse();
      if (!s || !entries.length) break;
      var lines = ["Show log \u2014 " + s.name,
        "Exported " + new Date().toLocaleString(), ""];
      entries.forEach(function (entry) {
        lines.push(fmtLogTime(entry.occurredAt) +
          (entry.timecodeMs != null
            ? "  TC " + fmtTimecode(entry.timecodeMs) : "") +
          "  [" + String(entry.kind).toUpperCase() + "] " + entry.message +
          (entry.note ? "\n  " + entry.note.replace(/\n/g, "\n  ") : ""));
      });
      var blob = new Blob([lines.join("\n") + "\n"],
        { type: "text/plain" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = s.name.replace(/[^a-z0-9]+/gi, "-") + "-log.txt";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      break;
    }
    case "clear-log":
      confirmAction = "clear-log";
      render();
      break;
    case "confirm-clear-log": {
      confirmAction = null;
      var cur = show();
      if (cur) {
        state.logEntries = (state.logEntries || []).filter(function (e) {
          return e.showId !== cur.id;
        });
        save();
      }
      render();
      showStatus("Show log cleared.");
      break;
    }
    case "keep-log":
      confirmAction = null;
      render();
      break;
  }
});

// Hold-to-unlock (so a stray tap mid-show cannot unlock editing).
// The button fills as you hold, so it never feels stuck.
var holdButton = null;
function startUnlockHold(button) {
  if (holdTimer || !button) return;
  holdButton = button;
  var started = Date.now();
  holdTimer = setInterval(function () {
    var pct = Math.min(100, (Date.now() - started) / 1200 * 100);
    button.style.background =
      "linear-gradient(to right, var(--standby) " + pct +
      "%, var(--surface-2) " + pct + "%)";
    button.style.color = pct > 55 ? "var(--on-standby)" : "";
    if (pct >= 100) {
      cancelUnlockHold();
      state.locked = false;
      save(); render();
      showStatus("Show unlocked. Setup is available again.");
    }
  }, 30);
}
function cancelUnlockHold() {
  if (holdTimer) clearInterval(holdTimer);
  holdTimer = null;
  if (holdButton) {
    holdButton.style.background = "";
    holdButton.style.color = "";
    holdButton = null;
  }
}
document.addEventListener("pointerdown", function (event) {
  var target = event.target.closest('[data-action="unlock-hold"]');
  if (target) startUnlockHold(target);
});
["pointerup", "pointercancel"].forEach(function (type) {
  document.addEventListener(type, cancelUnlockHold);
});
document.addEventListener("keydown", function (event) {
  var target = event.target.closest &&
    event.target.closest('[data-action="unlock-hold"]');
  if (target && (event.key === "Enter" || event.key === " ") &&
      !event.repeat) {
    event.preventDefault();
    startUnlockHold(target);
  }
});
document.addEventListener("keyup", function (event) {
  if (event.key === "Enter" || event.key === " ") cancelUnlockHold();
});

document.addEventListener("change", function (event) {
  if (event.target.id && event.target.id.indexOf("opt-") === 0) {
    if (soundSaveTimer) { clearTimeout(soundSaveTimer); soundSaveTimer = null; }
    if (event.target.id === "opt-title" && !fieldValue("opt-title").trim()) {
      dialogErrors = ["Give the sound a name."];
      render();
      return;
    }
    dialogErrors = [];
    saveSoundOptions();
  }
  // Inspector edits save themselves: leaving a field, releasing
  // a slider, or flipping a switch commits and refreshes the
  // summary, cue row, and fade preview in one go.
  if (event.target.closest &&
      event.target.closest("[id^='cue-']") &&
      document.getElementById("cue-number")) {
    if (cueCommitTimer) { clearTimeout(cueCommitTimer); cueCommitTimer = null; }
    commitCueEdits();
    render();
  }
  var target = event.target.closest("[data-action-change]");
  if (!target) return;
  var action = target.getAttribute("data-action-change");
  var id = target.getAttribute("data-id");
  switch (action) {
    case "add-local-files": {
      var pageId = fieldValue("add-page") || null;
      addLocalFiles(Array.from(target.files || []), pageId).then(function (errors) {
        dialogErrors = errors;
        if (!errors.length) dialog = null;
        render();
      });
      target.value = "";
      break;
    }
    case "replace-local": {
      var sound = soundById(id);
      var file = target.files && target.files[0];
      target.value = "";
      if (!sound || !file) break;
      var mimeType = mimeForFile(file);
      if (!isAudioMime(mimeType)) {
        dialogErrors = [file.name + " does not look like an audio file. MP4/MOV files work too \u2014 only their audio track plays."];
        render();
        break;
      }
      if (folderBlocked()) {
        dialogErrors = ["Choose the app folder first, so the file is copied into sounds/ on disk instead of browser storage."];
        render();
        break;
      }
      busy = "Saving " + file.name + " (" + fmtFileSize(file.size) + ") into sounds/…";
      render();
      var oldPath = soundFilePath(sound);
      var oldLocalKey = sound.localKey;
      probeDuration(file).then(function (durationSec) {
        var store = folderReady()
          ? window.LCBStorage.writeAudioFile(file, file.name)
              .then(function (fileName) { return { fileName: fileName }; })
          : (function () {
              var localKey = uid("local");
              return window.LCBStorage.putLocalSound(localKey, file, mimeType,
                sound.sourceType === "local" ? (sound.fileSize || 0) : 0)
                .then(function () {
                  localUrls.set(localKey, URL.createObjectURL(file));
                  return { localKey: localKey };
                });
            })();
        return store.then(function (stored) {
          sound.sourceUrl = null;
          sound.mimeType = mimeType;
          sound.fileSize = file.size;
          sound.durationSec = durationSec;
          if (stored.fileName) {
            sound.sourceType = "file";
            sound.localKey = null;
            sound.projectFile = stored.fileName;
            sound.filePath = stored.fileName;
            sound.fileName = stored.fileName;
          } else {
            sound.sourceType = "local";
            sound.projectFile = null;
            sound.filePath = null;
            sound.localKey = stored.localKey;
            sound.fileName = file.name;
          }
          missingLocal.delete(sound.id);
          busy = null; dialogErrors = [];
          save(); render();
          showStatus(stored.fileName
            ? "“" + sound.title + "” now plays from sounds/" + stored.fileName + " (" + fmtFileSize(file.size) + ")."
            : "“" + sound.title + "” now plays from browser storage (" + fmtFileSize(file.size) + ").");
          if (oldLocalKey && oldLocalKey !== sound.localKey) {
            window.LCBStorage.deleteLocalSound(oldLocalKey);
          }
          var oldStillUsed = oldPath && state.sounds.some(function (s) {
            return s.id !== sound.id && soundFilePath(s) === oldPath;
          });
          if (folderReady() && oldPath && oldPath !== soundFilePath(sound) &&
              !oldStillUsed) {
            window.LCBStorage.deleteAudioFile(oldPath).then(function () { save(); });
          }
        });
      }).catch(function (err) {
        busy = null;
        dialogErrors = [err && err.message ? err.message : "Could not use that file."];
        render();
      });
      break;
    }
    case "add-file-cue": {
      var cueFile = target.files && target.files[0];
      target.value = "";
      if (cueFile) addFileAndCue(cueFile);
      break;
    }
    case "add-file-for-cue": {
      var forFile = target.files && target.files[0];
      target.value = "";
      if (forFile) addFileForCue(forFile, id);
      break;
    }
    case "import-show": {
      var importFile = target.files && target.files[0];
      target.value = "";
      dialog = null;
      if (importFile) importShowFile(importFile);
      break;
    }
    case "default-view": state.settings.defaultView = target.value; save(); break;
    case "default-cue-use-sound":
      state.settings.defaultCueUseSoundLevel = target.checked; save(); render();
      break;
    case "space-go": state.settings.spaceGo = target.checked; save(); break;
    case "auto-lock": state.settings.autoLockOnShow = target.checked; save(); break;
    case "auto-scroll": state.settings.autoScrollStandby = target.checked; save(); break;
    case "confirm-delete": state.settings.confirmDeleteCue = target.checked; save(); break;
    case "preload-sounds":
      state.settings.preloadSounds = target.checked;
      save();
      preloadRemoteSounds().then(function () { render(); });
      break;
  }
});

document.addEventListener("input", function (event) {
  if (event.target.id === "sound-search") {
    soundSearch = event.target.value;
    render();
    return;
  }
  if (event.target.id && event.target.id.indexOf("opt-") === 0) {
    scheduleSoundSave();
  }
  if (event.target.id && event.target.id.indexOf("cue-") === 0 &&
      document.getElementById("cue-number")) {
    saveCueDraft();
    // Typing exact fade seconds moves its slider + preview live.
    var fadeSlider = document.querySelector(
      '[data-action-input="' + event.target.id + '-slider"]');
    if (fadeSlider) {
      var typed = Number(event.target.value);
      if (isFinite(typed)) fadeSlider.value = Math.min(15, Math.max(0, typed));
    }
    updateFadeVisual();
    scheduleCueCommit();
  }
  var target = event.target.closest("[data-action-input]");
  if (!target) return;
  var action = target.getAttribute("data-action-input");
  var value = Number(target.value) / 100;
  var label = document.querySelector('[data-slider-label="' + action + '"]');
  if (label) label.textContent = Math.round(value * 100) + "%";
  switch (action) {
    case "master-volume": {
      state.settings.masterVolume = value;
      var masterLabel = $("[data-master-label]");
      if (masterLabel) masterLabel.textContent = Math.round(value * 100) + "%";
      instances.forEach(function (inst) {
        inst.el.volume = Math.min(1, inst.level * value);
      });
      saveSoon();
      break;
    }
    case "font-scale": state.settings.fontScale = value; saveSoon(); applyAppearance(); break;
    case "app-zoom": state.settings.appZoom = value; saveSoon(); applyAppearance(); break;
    case "default-sound-volume": state.settings.defaultSoundVolume = value; saveSoon(); break;
    case "default-cue-volume": state.settings.defaultCueVolume = value; saveSoon(); break;
    case "cue-volume": {
      var cueLabel = $("[data-cue-level-label]");
      if (cueLabel) cueLabel.textContent = Math.round(value * 100) + "%";
      break;
    }
    case "opt-volume": break; // label handled above; saved on Save
    case "cue-fade-to": break; // label handled above; saved on Save
    case "cue-fade-in-slider":
    case "cue-fade-out-slider":
    case "cue-crossfade-slider":
    case "cue-fade-sec-slider": {
      var exactEl = document.getElementById(
        action.replace("-slider", ""));
      if (exactEl) exactEl.value = target.value;
      saveCueDraft();
      updateFadeVisual();
      scheduleCueCommit();
      break;
    }
  }
});

document.addEventListener("keydown", function (event) {
  var target = event.target;
  var tag = target && target.tagName;
  var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

  if (capturingHotkeyFor) {
    event.preventDefault();
    var sound = soundById(capturingHotkeyFor);
    capturingHotkeyFor = null;
    if (event.key === "Escape") { render(); return; }
    if (!sound) { render(); return; }
    if (event.key === "Backspace" || event.key === "Delete") {
      sound.hotkey = null; save(); render(); return;
    }
    if (event.key === " " || event.code === "Space") {
      dialogErrors = ["Spacebar is GO — it can't also trigger a tile. Pick another key."];
      render(); return;
    }
    if (event.key.length !== 1) {
      dialogErrors = ["“" + event.key + "” is a control key. Pick a letter, number, or symbol key."];
      render(); return;
    }
    var key = event.key.toUpperCase();
    var clash = state.sounds.find(function (x) { return x.id !== sound.id && x.hotkey === key; });
    if (clash) {
      dialogErrors = ["Key “" + key + "” already triggers “" + clash.title + "”."];
      render(); return;
    }
    sound.hotkey = key;
    dialogErrors = [];
    save(); render();
    return;
  }

  // Escape closes help / the Shows panel / a dialog first;
  // Space does not fire GO while help is open.
  if (event.key === "Escape" && (helpOpen || showsMenuOpen || dialog)) {
    event.preventDefault();
    if (dialog) { dialog = null; dialogErrors = []; capturingHotkeyFor = null; }
    else if (showsMenuOpen) closeShowsMenu();
    else helpOpen = false;
    render();
    return;
  }
  if (helpOpen && event.code === "Space") return;

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !typing) {
    event.preventDefault();
    if (view === "show" && undoGo && !event.shiftKey) undoLastGo();
    else if (event.shiftKey) applyRedo();
    else applyUndo();
    return;
  }
  // Enter reverses an accidental GO in Show view. It is swallowed
  // even when there is nothing to undo, so a focused GO button can
  // never be re-fired by Enter. Dialogs and typing keep their Enter.
  if (event.key === "Enter" && view === "show" && !typing && !dialog &&
      !helpOpen && !showsMenuOpen &&
      !(target && target.isContentEditable) &&
      !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat && undoGo) undoLastGo();
    return;
  }
  if (typing || dialog) return;
  if (event.key === "Backspace" || event.key === "Escape") {
    event.preventDefault();
    panicStop(true);
    return;
  }
  if (view === "show" && state.settings.spaceGo &&
      (event.key === " " || event.code === "Space")) {
    event.preventDefault();
    if (!event.repeat) go();
    return;
  }
  if (view === "show" && !state.locked &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    var list = cues();
    var idx = list.findIndex(function (c) { return c.id === standbyId(); });
    var nextIdx = Math.min(list.length - 1, Math.max(0,
      idx + (event.key === "ArrowDown" ? 1 : -1)));
    if (list[nextIdx]) jumpStandby(list[nextIdx].id);
    return;
  }
  if ((view === "show" || view === "board") && !helpOpen && !event.ctrlKey &&
      !event.metaKey && !event.altKey && !event.repeat && event.key.length === 1) {
    var hotSound = state.sounds.find(function (x) {
      return x.hotkey === event.key.toUpperCase();
    });
    if (hotSound) {
      event.preventDefault();
      toggleTile(hotSound);
    }
  }
});

window.addEventListener("resize", function () { applyAppearance(); });
window.addEventListener("online", function () { online = true; render(); });
window.addEventListener("offline", function () { online = false; render(); });
window.addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault();
  installPrompt = event;
  render();
});

window.addEventListener("pagehide", function () {
  if (saveTimer) save();
  window.LCBStorage.flushFolderWrites();
});
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") {
    if (saveTimer) save();
    window.LCBStorage.flushFolderWrites();
  } else {
    requestWakeLock();
  }
});

// ---------- startup ----------
document.title = config.appName || "Live Cue Board";
if (view === "show" && state.settings.autoLockOnShow) state.locked = true;
resolveLocalSounds();
resolveFolderSounds();
preloadRemoteSounds();
refreshStorage();
render();
// Restore the remembered app folder. If Chrome still grants access,
// sync right away: load a newer settings/app-state.js, or copy any
// browser-stored sounds into sounds/ and save state into settings/.
window.LCBStorage.initFolder().then(function () {
  render();
  if (folderStatus.connected) return syncFolderState();
}).then(function () {
  rescanProjectFiles(false);
});
// Live-update when project files change on disk / in the repo.
setInterval(function () {
  if (document.visibilityState === "visible") rescanProjectFiles(false);
}, 5000);
// Only the served/downloaded copy has sw.js beside it (it links a
// manifest); the hosted page runs these files without one.
if ("serviceWorker" in navigator &&
    document.querySelector('link[rel="manifest"]') &&
    (location.protocol === "http:" || location.protocol === "https:")) {
  navigator.serviceWorker.register("sw.js").then(function () {
    return navigator.serviceWorker.ready;
  }).then(function () {
    offlineReady = true;
    render();
  }).catch(function () { /* offline cache unavailable; app still runs */ });
}
requestWakeLock();
