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

// Header Shows tab + ? help walkthrough (same as the hosted app).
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
  if (event.target.getAttribute("data-form") === "create-show-menu") {
    event.preventDefault();
    createShowFromMenu();
  }
});
// Tapping outside the Shows panel closes it, like the hosted app.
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
      save(); render();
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
    case "panic": panicStop(); break;
    case "go": go(); break;
    case "undo-go": undoLastGo(); break;
    case "tc-toggle":
      if (timecode.running) pauseTimecode(); else startTimecode();
      render();
      break;
    case "tc-reset": resetTimecode(); break;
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
        installPrompt.prompt();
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
    case "renumber":
      pushUndo();
      cues().forEach(function (cue, i) { cue.number = String(i + 1); });
      save(); render(); showStatus("Cues renumbered 1, 2, 3…");
      break;
    case "save-cue": {
      var editCue = cues().find(function (c) { return c.id === id; });
      if (!editCue) break;
      pushUndo();
      editCue.number = fieldValue("cue-number").trim() || editCue.number;
      editCue.title = fieldValue("cue-title").trim() || editCue.title;
      editCue.note = fieldValue("cue-note").trim();
      if (editCue.kind === "sound") {
        editCue.soundId = fieldValue("cue-sound") || null;
        var useSound = document.getElementById("cue-use-sound-level");
        editCue.volume = useSound && useSound.checked
          ? null : Number(fieldValue("cue-volume")) / 100;
        var loopEl = document.getElementById("cue-loop");
        editCue.loop = !!(loopEl && loopEl.checked);
      }
      if (editCue.kind === "wait") {
        editCue.waitSec = Math.max(0.5, Number(fieldValue("cue-wait")) || 1);
      }
      if (["fade", "stop", "pause"].indexOf(editCue.kind) >= 0) {
        editCue.targetCueId = fieldValue("cue-target") || null;
      }
      if (editCue.kind === "fade") {
        editCue.fadeSec = Math.max(0.1, Number(fieldValue("cue-fade-sec")) || 2);
        editCue.fadeToVolume = Math.min(1, Math.max(0, Number(fieldValue("cue-fade-to")) / 100 || 0));
      }
      editCue.followMode = fieldValue("cue-follow") || "manual";
      editCue.followWaitSec = Math.max(0.5, Number(fieldValue("cue-follow-wait")) || 3);
      save(); render();
      showStatus("Cue " + editCue.number + " saved.");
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
    case "rename-page": {
      var page = state.pages.find(function (p) { return p.id === id; });
      var newName = page && window.prompt("Rename page", page.name);
      if (page && newName && newName.trim()) {
        page.name = newName.trim(); save(); render();
      }
      break;
    }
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
    case "rename-show": {
      var renShow = state.shows.find(function (s) { return s.id === id; });
      var renName = renShow && window.prompt("Rename show", renShow.name);
      if (renShow && renName && renName.trim()) {
        renShow.name = renName.trim(); save(); render();
      }
      break;
    }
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
  }
});

// Hold-to-unlock (so a stray tap mid-show cannot unlock editing).
document.addEventListener("pointerdown", function (event) {
  var target = event.target.closest('[data-action="unlock-hold"]');
  if (!target) return;
  var started = Date.now();
  holdTimer = setInterval(function () {
    if (Date.now() - started >= 1200) {
      clearInterval(holdTimer);
      state.locked = false;
      save(); render();
      showStatus("Show unlocked. Setup is available again.");
    }
  }, 40);
});
["pointerup", "pointercancel", "pointerleave"].forEach(function (type) {
  document.addEventListener(type, function () {
    if (holdTimer) clearInterval(holdTimer);
  });
});

document.addEventListener("change", function (event) {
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
  }
});

document.addEventListener("input", function (event) {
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
      save();
      break;
    }
    case "font-scale": state.settings.fontScale = value; save(); applyAppearance(); break;
    case "app-zoom": state.settings.appZoom = value; save(); applyAppearance(); break;
    case "default-sound-volume": state.settings.defaultSoundVolume = value; save(); break;
    case "default-cue-volume": state.settings.defaultCueVolume = value; save(); break;
    case "cue-volume": {
      var cueLabel = $("[data-cue-level-label]");
      if (cueLabel) cueLabel.textContent = Math.round(value * 100) + "%";
      break;
    }
    case "opt-volume": break; // label handled above; saved on Save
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

  // Escape closes help / the Shows panel first, like the hosted app;
  // Space does not fire GO while help is open.
  if (event.key === "Escape" && (helpOpen || showsMenuOpen)) {
    event.preventDefault();
    if (showsMenuOpen) closeShowsMenu();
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
    panicStop();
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
  window.LCBStorage.flushFolderWrites();
});
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") {
    window.LCBStorage.flushFolderWrites();
  }
});

// ---------- startup ----------
document.title = config.appName || "Live Cue Board";
if (view === "show" && state.settings.autoLockOnShow) state.locked = true;
resolveLocalSounds();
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
if ("serviceWorker" in navigator &&
    (location.protocol === "http:" || location.protocol === "https:")) {
  navigator.serviceWorker.register("sw.js").then(function () {
    return navigator.serviceWorker.ready;
  }).then(function () {
    offlineReady = true;
    render();
  }).catch(function () { /* offline cache unavailable; app still runs */ });
}
if (view === "show" && "wakeLock" in navigator) {
  navigator.wakeLock.request("screen").catch(function () {});
}
