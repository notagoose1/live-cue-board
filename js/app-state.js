// Live Cue Board — app state, settings, and shared helpers.
// Plain JavaScript, no build step: edit and reload.
// ============================================================
// Live Cue Board — local-first cue soundboard (no build step)
// ------------------------------------------------------------
// Grouped, readable source. Edit a file and reload:
//   settings/settings.js  name, defaults, volumes, shortcuts
//   theme/theme.css       colors
//   css/app.css           layout
//   sounds/               project sound files + index.json
//   cue-lists/            project shows (.cueboard.json)
//   js/app-state.js       state + helpers (this file)
//   js/playback.js        GO / cue playback engine
//   js/library-and-cues.js  adding sounds, cue edits, export/import
//   js/project-files.js   live re-reading of the files above
//   js/views.js           rendering
//   js/controls.js        input wiring + startup
//   js/device-storage.js  IndexedDB device storage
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
// Show timecode HH:MM:SS:FF at 30 fps, same as the hosted app.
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
    autoLockOnShow: !!sm.autoLockOnShow,
    autoScrollStandby: sm.autoScrollStandby !== false,
    confirmDeleteCue: !!sm.confirmDeleteCue,
  };
}

var saved = window.LCBStorage.loadState();
var state = saved && saved.shows ? saved : {
  shows: [{ id: uid("show"), name: "My show" }],
  pages: [],
  sounds: [],
  cues: [],
  selectedShowId: null,
  settings: configSettings(),
  locked: false,
  standbyByShow: {},
};
state.selectedShowId = state.selectedShowId || (state.shows[0] && state.shows[0].id);
if (!state.settings) state.settings = configSettings();

function save() { window.LCBStorage.saveState(state); }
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

// ---------- runtime (not saved) ----------
var view = state.settings.defaultView || "show";
var setupTab = "cues";
var selectedPage = "all";
var selectedCueId = null;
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
var finished = false;
var localUrls = new Map(); // localKey -> object URL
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
  // "github" is legacy only: adding sounds is file-only now, but a
  // sound linked before that change still streams from its URL.
  return sound.sourceType === "local" ? "on this device"
    : sound.sourceType === "github" ? "GitHub"
    : sound.sourceType === "project" ? "project file" : "uploaded";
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
    if (s.sourceType === "github") { github++; return; }
    total++;
    if (s.sourceType === "project") ready++;
    else if (s.sourceType === "local" && !missingLocal.has(s.id)) ready++;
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
function soundSrc(sound) {
  if (sound.sourceType === "local") return localUrls.get(sound.localKey) || null;
  if (sound.sourceType === "project") {
    return "sounds/" + sound.projectFile.split("/").map(encodeURIComponent).join("/");
  }
  return sound.sourceUrl || null;
}
