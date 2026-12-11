// Live Cue Board — app state, settings, and shared helpers.
// Plain JavaScript, no build step: edit and reload.
// This is the one app: the hosted page runs these exact files, and
// the GitHub / ZIP copy is the same files, so the two never drift.
// ============================================================
// Live Cue Board — local-first cue soundboard (no build step)
// ------------------------------------------------------------
// Grouped, readable source. Edit a file and reload:
//   settings/settings.js  name, defaults, volumes, shortcuts
//   theme/theme.css       colors
//   css/app.css           layout
//   sounds/               audio files + index.json (app writes here)
//   settings/app-state.js saved settings/shows/cues (app writes here)
//   cue-lists/            project shows (.cueboard.json)
//   js/app-state.js       state + helpers (this file)
//   js/playback.js        GO / cue playback engine
//   js/library-and-cues.js  adding sounds, cue edits, export/import
//   js/project-files.js   live re-reading of the files above
//   js/views.js           rendering
//   js/controls.js        input wiring + startup
//   js/device-storage.js  app-folder file storage (+ browser fallback)
//   js/file-helpers.js    audio file types (MP4/MOV/WebM = audio only)
// ============================================================
"use strict";

// ---------- small helpers ----------
function $(sel, root) { return (root || document).querySelector(sel); }
function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function uid(prefix) {
  return prefix + "-" + (crypto.randomUUID ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2));
}
function fmtDuration(sec) {
  if (sec == null || !isFinite(sec)) return "";
  var m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m > 0 ? m + ":" + String(s).padStart(2, "0") : s + "s";
}
function fmtSec(sec) {
  if (sec == null) return "";
  return (Number.isInteger(sec) ? sec : sec.toFixed(1)) + "s";
}
function fmtCountdown(sec) {
  var safe = Math.max(0, sec);
  if (safe >= 60) {
    var minutes = Math.floor(safe / 60);
    var seconds = safe - minutes * 60;
    return minutes + ":" + seconds.toFixed(1).padStart(4, "0");
  }
  return safe.toFixed(1) + "s";
}
// Show timecode HH:MM:SS:FF at 30 fps.
function fmtTimecode(ms) {
  var safe = Math.max(0, Math.floor(ms));
  var frames = Math.floor((safe % 1000) / (1000 / 30));
  var totalSeconds = Math.floor(safe / 1000);
  var pad = function (v) { return String(v).padStart(2, "0"); };
  return pad(Math.floor(totalSeconds / 3600)) + ":" +
    pad(Math.floor(totalSeconds / 60) % 60) + ":" +
    pad(totalSeconds % 60) + ":" + pad(frames);
}
var fmtFileSize = window.LCBStorage.fmtFileSize;
function titleFromFileName(name) {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, 120) || "Untitled sound";
}
// MP4/MOV/WebM containers play their audio track only; no video is shown.
function isAudioMime(mimeType) {
  return !!mimeType && (mimeType.indexOf("audio/") === 0 ||
    mimeType === "video/mp4" || mimeType === "video/quicktime" ||
    mimeType === "video/webm");
}
function mimeForFile(file) {
  if (file.type && file.type !== "application/octet-stream") return file.type;
  return window.LCBFiles.mimeForFileName(file.name) || file.type || "";
}
function probeDuration(source, timeoutMs) {
  return new Promise(function (resolve) {
    var url = typeof source === "string" ? source : URL.createObjectURL(source);
    var audio = new Audio();
    var done = function (v) {
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(v);
    };
    var timer = setTimeout(function () { done(null); }, timeoutMs || 4000);
    audio.addEventListener("loadedmetadata", function () {
      clearTimeout(timer);
      done(isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
    });
    audio.addEventListener("error", function () { clearTimeout(timer); done(null); });
    audio.src = url;
  });
}
function hashText(text) {
  var h = 5381;
  for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

// ---------- config + state ----------
var config = window.LIVE_CUE_BOARD_CONFIG || {};
function configSettings() {
  var c = config, sm = c.showMode || {}, sc = c.shortcuts || {};
  return {
    theme: c.theme === "light" ? "light" : "dark",
    defaultView: ["show", "board", "setup"].indexOf(c.defaultView) >= 0 ? c.defaultView : "show",
    layoutMode: ["auto", "desktop", "mobile"].indexOf(c.layoutMode) >= 0 ? c.layoutMode : "auto",
    masterVolume: typeof c.masterVolume === "number" ? c.masterVolume : 1,
    defaultSoundVolume: typeof c.defaultSoundVolume === "number" ? c.defaultSoundVolume : 1,
    defaultCueVolume: typeof c.defaultCueVolume === "number" ? c.defaultCueVolume : 1,
    defaultCueUseSoundLevel: c.defaultCueUseSoundLevel !== false,
    fontScale: typeof c.fontScale === "number" ? c.fontScale : 1,
    appZoom: typeof c.appZoom === "number" ? c.appZoom : 1,
    spaceGo: sc.spaceGo !== false,
    preloadSounds: c.preloadSounds !== false,
    autoLockOnShow: !!sm.autoLockOnShow,
    autoScrollStandby: sm.autoScrollStandby !== false,
    confirmDeleteCue: !!sm.confirmDeleteCue,
  };
}

// Fill in fields older saved states may not have, so every cue and
// sound carries the full set (countdown, fades, notes) everywhere.
function normalizeCue(cue) {
  if (cue.note == null) cue.note = "";
  if (cue.waitSec === undefined) cue.waitSec = null;
  if (cue.volume === undefined) cue.volume = null;
  cue.loop = !!cue.loop;
  if (!cue.followMode) cue.followMode = "manual";
  if (typeof cue.followWaitSec !== "number") cue.followWaitSec = 3;
  if (typeof cue.fadeSec !== "number") cue.fadeSec = 2;
  if (typeof cue.fadeToVolume !== "number") cue.fadeToVolume = 0;
  cue.countdownEnabled = !!cue.countdownEnabled;
  if (typeof cue.countdownSec !== "number") cue.countdownSec = 10;
  cue.countdownAutoRun = !!cue.countdownAutoRun;
  if (typeof cue.fadeInSec !== "number") cue.fadeInSec = 0;
  if (typeof cue.fadeOutSec !== "number") cue.fadeOutSec = 0;
  if (typeof cue.crossfadeSec !== "number") cue.crossfadeSec = 0;
  return cue;
}
function normalizeSound(sound) {
  if (sound.note == null) sound.note = "";
  if (typeof sound.volume !== "number") sound.volume = 1;
  if (sound.hotkey === undefined) sound.hotkey = null;
  if (sound.pageId === undefined) sound.pageId = null;
  return sound;
}
function normalizeState(candidate) {
  if (!candidate || !Array.isArray(candidate.shows)) return null;
  var normalized = candidate;
  if (!Array.isArray(normalized.pages)) normalized.pages = [];
  if (!Array.isArray(normalized.sounds)) normalized.sounds = [];
  if (!Array.isArray(normalized.cues)) normalized.cues = [];
  if (!Array.isArray(normalized.logEntries)) normalized.logEntries = [];
  normalized.sounds.forEach(normalizeSound);
  normalized.cues.forEach(normalizeCue);
  if (!normalized.standbyByShow || typeof normalized.standbyByShow !== "object") {
    normalized.standbyByShow = {};
  }
  normalized.settings = Object.assign(
    {}, configSettings(), normalized.settings || {});
  normalized.selectedShowId = normalized.selectedShowId ||
    (normalized.shows[0] && normalized.shows[0].id) || null;
  return normalized;
}
function defaultState() {
  return {
    shows: [{ id: uid("show"), name: "My show" }],
    pages: [],
    sounds: [],
    cues: [],
    logEntries: [],
    selectedShowId: null,
    settings: configSettings(),
    locked: false,
    standbyByShow: {},
  };
}

// The folder file (settings/app-state.js, loaded as a script so file://
// works) is the real store. The browser mirror only wins when it is
// newer — e.g. edits made after folder access lapsed — and those edits
// are written back to the folder on reconnect.
var fileStateRecord = window.LIVE_CUE_BOARD_SAVED_STATE || null;
var mirrorStateRecord = window.LCBStorage.loadStateRecord();
var initialStateRecord = null;
if (fileStateRecord && mirrorStateRecord) {
  initialStateRecord =
    (mirrorStateRecord.savedAt || 0) > (fileStateRecord.savedAt || 0)
      ? mirrorStateRecord : fileStateRecord;
} else {
  initialStateRecord = fileStateRecord || mirrorStateRecord;
}
var stateSavedAt = initialStateRecord ? (initialStateRecord.savedAt || 0) : 0;
var state = normalizeState(initialStateRecord && initialStateRecord.state) ||
  normalizeState(defaultState());

var saveTimer = null;
function save() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  stateSavedAt = Date.now();
  window.LCBStorage.saveState(state, stateSavedAt);
}
// For sliders: the change applies instantly, but writing the whole
// state out on every pixel of a drag makes the drag stutter. The
// save lands once the slider settles (pagehide still flushes).
function saveSoon() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(function () { saveTimer = null; save(); }, 350);
}
function show() {
  return state.shows.find(function (s) { return s.id === state.selectedShowId; }) ||
    state.shows[0] || null;
}
function cues() {
  var s = show();
  return s ? state.cues.filter(function (c) { return c.showId === s.id; }) : [];
}
function soundById(id) {
  return state.sounds.find(function (s) { return s.id === id; }) || null;
}

// ---------- show log ----------
// Timestamped production log per show: GO, auto-run, undo, stop,
// reset, and operator notes. Saved with the show in app-state.
function logEntries() {
  var s = show();
  if (!s) return [];
  return state.logEntries
    .filter(function (entry) { return entry.showId === s.id; })
    .sort(function (a, b) { return b.occurredAt - a.occurredAt; });
}
function addLog(kind, message, options) {
  var s = show();
  if (!s) return;
  var opts = options || {};
  var occurredAt = Date.now();
  state.logEntries.push({
    id: uid("log"),
    showId: s.id,
    kind: kind,
    message: message,
    cueNumber: opts.cue ? opts.cue.number : null,
    cueTitle: opts.cue ? opts.cue.title : null,
    note: opts.note || "",
    timecodeMs: opts.timecodeMs === undefined
      ? Math.round(timecodeMsAt(occurredAt)) : opts.timecodeMs,
    occurredAt: occurredAt,
  });
  // Keep the saved state bounded; a show log is not an archive.
  if (state.logEntries.length > 2000) {
    state.logEntries = state.logEntries.slice(-2000);
  }
  save();
}

// ---------- runtime (not saved) ----------
var view = state.settings.defaultView || "show";
var setupTab = "cues";
var selectedPage = "all";
var selectedCueId = null;
var soundSearch = ""; // filters board tiles + library rows
var showCheckOpen = false; // pre-show check results panel
var dialog = null; // {type:"add"} | {type:"options", soundId}
var dialogErrors = [];
var showsMenuOpen = false; // header Shows tab panel (switch/create/delete)
var showsMenuError = null;
var helpOpen = false; // ? help walkthrough
var helpStep = 0;
var statusMsg = null;
var statusTimer = null;
var busy = null;
var playError = null;
var instances = new Map(); // key -> {el, src, soundId, cueId, title, level, fadeTimer}
var pendingFollow = [];
var activeWait = null;
var pendingAuto = null;
var cueCountdown = null; // {cueId, endsAt, totalSec, autoRun, due}
var finished = false;
var localUrls = new Map(); // localKey -> object URL
var fileUrls = new Map(); // sounds/ path -> object URL from the app folder
var preloadedUrls = new Map(); // sound id -> object URL (remote sounds)
var renameTarget = null; // {kind: "show"|"page", id} inline rename
var logError = null;
var missingLocal = new Set(); // sound ids not on this device
var storageInfo = null;
var online = navigator.onLine;
var offlineReady = false;
var installPrompt = null;
var undoStack = [];
var redoStack = [];
var undoGo = null; // snapshot taken before the last GO (Enter undoes it)
var timecode = { running: false, startedAt: null, accumulatedMs: 0 };
var projectHashes = {};
var capturingHotkeyFor = null;
var confirmAction = null; // string key awaiting second tap
var folderStatus = window.LCBStorage.folderStatus();
var folderSyncing = false;
var folderSyncError = null;
window.LCBStorage.onFolderStatus(function (status) {
  var before = folderStatus;
  folderStatus = status;
  // Re-render on connection changes only: pendingSave flips on every
  // save, and re-rendering mid-slider-drag would replace the slider.
  var changed = !before ||
    before.connected !== status.connected ||
    before.permission !== status.permission ||
    before.name !== status.name ||
    before.error !== status.error;
  if (changed && typeof render === "function") render();
});
function folderReady() {
  return folderStatus.connected && !folderSyncing && !folderSyncError;
}
function folderBlocked() {
  // In a browser with a folder picker, new audio waits for the folder
  // so it lands in sounds/ on disk, not in browser storage.
  return folderStatus.supported && !folderReady();
}

function standbyId() {
  var s = show();
  if (!s) return null;
  var savedId = state.standbyByShow[s.id];
  var list = cues();
  if (savedId && list.some(function (c) { return c.id === savedId; })) return savedId;
  return list.length ? list[0].id : null;
}
function setStandby(id, done) {
  var s = show();
  if (s) {
    if (id) state.standbyByShow[s.id] = id;
    else delete state.standbyByShow[s.id];
    save();
  }
  finished = !!done;
}
function showStatus(text) {
  statusMsg = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(function () { statusMsg = null; render(); }, 9000);
  render();
}
function sourceLabel(sound) {
  // "github" and "local" are legacy only: added sounds are copied into
  // the app folder's sounds/ directory. A legacy local sound migrates
  // there when the folder connects; a legacy GitHub link still streams.
  return sound.sourceType === "file" ? "in sounds folder"
    : sound.sourceType === "local" ? "browser storage — connect folder to move it"
    : sound.sourceType === "github" ? "GitHub"
    : sound.sourceType === "project" ? "project file"
    : preloadedUrls.has(sound.id) ? "uploaded · preloaded" : "uploaded";
}
function soundMeta(sound) {
  return [fmtDuration(sound.durationSec), fmtFileSize(sound.fileSize),
    missingLocal.has(sound.id) ? "" : sourceLabel(sound)]
    .filter(Boolean).join(" · ");
}
function isMobileLayout() {
  return state.settings.layoutMode === "mobile" ||
    (state.settings.layoutMode === "auto" && window.innerWidth < 1024);
}
function offlineCounts() {
  var ready = 0, total = 0, github = 0;
  state.sounds.forEach(function (s) {
    if (s.sourceType === "github" && !preloadedUrls.has(s.id)) {
      github++; return;
    }
    total++;
    if (s.sourceType === "project" || s.sourceType === "file") ready++;
    else if (s.sourceType === "local" && !missingLocal.has(s.id)) ready++;
    else if (preloadedUrls.has(s.id)) ready++;
  });
  return { ready: ready, total: total, github: github };
}

// ---------- local sound resolution ----------
function resolveLocalSounds() {
  state.sounds.forEach(function (sound) {
    if (sound.sourceType !== "local" || !sound.localKey) return;
    if (localUrls.has(sound.localKey)) { missingLocal.delete(sound.id); return; }
    window.LCBStorage.getLocalSound(sound.localKey).then(function (blob) {
      if (blob) {
        localUrls.set(sound.localKey, URL.createObjectURL(blob));
        if (missingLocal.delete(sound.id)) render();
      } else if (!missingLocal.has(sound.id)) {
        missingLocal.add(sound.id);
        render();
      }
    });
  });
}
function soundFilePath(sound) {
  return sound.filePath || sound.projectFile || sound.fileName || null;
}
function soundSrc(sound) {
  if (sound.sourceType === "local") return localUrls.get(sound.localKey) || null;
  if (sound.sourceType === "project" || sound.sourceType === "file") {
    var path = soundFilePath(sound);
    if (!path) return null;
    // Prefer bytes read from the connected app folder: that plays
    // everywhere, including the hosted page where a relative
    // sounds/ path does not exist. Without a folder, the relative
    // path plays from file:// and from a served copy of the folder.
    return fileUrls.get(path) ||
      "sounds/" + path.split("/").map(encodeURIComponent).join("/");
  }
  return preloadedUrls.get(sound.id) || sound.sourceUrl || null;
}
// Read folder sounds into memory once the app folder is connected,
// so playback never depends on how the page itself was served.
function resolveFolderSounds() {
  if (!folderReady()) return Promise.resolve(false);
  var jobs = [];
  state.sounds.forEach(function (sound) {
    if (sound.sourceType !== "file" && sound.sourceType !== "project") return;
    var path = soundFilePath(sound);
    if (!path || fileUrls.has(path)) return;
    jobs.push(window.LCBStorage.getAudioFile(path).then(function (file) {
      if (file) {
        fileUrls.set(path, URL.createObjectURL(file));
        missingLocal.delete(sound.id);
      } else if (!missingLocal.has(sound.id)) {
        missingLocal.add(sound.id);
      }
    }));
  });
  return Promise.all(jobs).then(function () { render(); return true; });
}
// Remote (uploaded / legacy linked) sounds preload into memory when
// the setting is on, so losing Wi-Fi mid-show does not stop them.
function preloadRemoteSounds() {
  if (!state.settings.preloadSounds) {
    preloadedUrls.forEach(function (url) { URL.revokeObjectURL(url); });
    preloadedUrls.clear();
    return;
  }
  state.sounds.forEach(function (sound) {
    if ((sound.sourceType !== "upload" && sound.sourceType !== "github") ||
        !sound.sourceUrl || preloadedUrls.has(sound.id)) return;
    fetch(sound.sourceUrl).then(function (res) {
      return res.ok ? res.blob() : null;
    }).then(function (blob) {
      if (blob) {
        preloadedUrls.set(sound.id, URL.createObjectURL(blob));
        render();
      }
    }).catch(function () { /* streaming fallback still plays */ });
  });
}

// ---------- app-folder sync ----------
// Connecting compares settings/app-state.js with what is in memory:
// a newer folder file loads; otherwise current work (including sounds
// still in browser storage) is copied into the folder and saved there.
function applyFolderState(record) {
  var normalized = normalizeState(record && record.state);
  if (!normalized) return false;
  state = normalized;
  stateSavedAt = record.savedAt || 0;
  window.LCBStorage.saveStateMirror(state, stateSavedAt);
  selectedCueId = null;
  missingLocal = new Set();
  if (typeof clearShowRuntime === "function") clearShowRuntime();
  resolveLocalSounds();
  preloadRemoteSounds();
  return true;
}
function migrateLocalSoundsToFolder() {
  var migrated = 0;
  var chain = Promise.resolve();
  state.sounds.slice().forEach(function (sound) {
    if (sound.sourceType !== "local" || !sound.localKey) return;
    chain = chain.then(function () {
      return window.LCBStorage.getLocalSound(sound.localKey).then(function (blob) {
        if (!blob) return;
        return window.LCBStorage.writeAudioFile(blob, sound.fileName)
          .then(function (fileName) {
            var oldKey = sound.localKey;
            sound.sourceType = "file";
            sound.sourceUrl = null;
            sound.localKey = null;
            sound.projectFile = fileName;
            sound.filePath = fileName;
            sound.fileName = fileName;
            sound.fileSize = blob.size;
            missingLocal.delete(sound.id);
            migrated++;
            return window.LCBStorage.deleteLocalSound(oldKey);
          });
      });
    });
  });
  return chain.then(function () { return migrated; });
}
function syncFolderState() {
  if (!folderStatus.connected || folderSyncing) return Promise.resolve(false);
  folderSyncing = true;
  folderSyncError = null;
  render();
  return window.LCBStorage.readStateFile().then(function (record) {
    if (record && (record.savedAt || 0) > stateSavedAt) {
      if (!applyFolderState(record)) {
        throw new Error("settings/app-state.js could not be loaded.");
      }
      return window.LCBStorage.setFolderWritesEnabled(true).then(function () {
        save(); // refresh sounds/index.json from the loaded state
        return true;
      });
    }
    return migrateLocalSoundsToFolder().then(function () {
      return window.LCBStorage.setFolderWritesEnabled(true);
    }).then(function () {
      save();
      return window.LCBStorage.flushFolderWrites();
    }).then(function () { return true; });
  }).catch(function (err) {
    folderSyncError = err && err.message ? err.message : String(err);
    window.LCBStorage.setFolderWritesEnabled(false);
    showStatus(folderSyncError);
    return false;
  }).then(function (ok) {
    folderSyncing = false;
    render();
    if (ok) resolveFolderSounds();
    return ok;
  });
}
function connectFolder(forceChoose) {
  if (folderSyncing) return Promise.resolve(false);
  folderSyncing = true;
  folderSyncError = null;
  render();
  var attempt = folderStatus.name && !forceChoose
    ? window.LCBStorage.reconnectFolder()
    : window.LCBStorage.chooseFolder();
  return attempt.then(function () {
    folderSyncing = false;
    return syncFolderState();
  }).then(function (ok) {
    if (ok) {
      showStatus("App folder connected. Audio saves in sounds/ and " +
        "settings save in settings/app-state.js.");
    }
    render();
    return ok;
  }).catch(function (err) {
    folderSyncing = false;
    if (!err || err.name !== "AbortError") {
      folderSyncError = err && err.message ? err.message : String(err);
      showStatus(folderSyncError);
    }
    render();
    return false;
  });
}
function disconnectFolder() {
  return window.LCBStorage.disconnectFolder().then(function () {
    folderSyncError = null;
    showStatus("App folder disconnected. Files already in sounds/ and " +
      "settings/ stay there; reconnect to save changes into them.");
    render();
  });
}
