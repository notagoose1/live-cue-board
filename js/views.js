// Live Cue Board — rendering the show, soundboard, setup, settings, dialogs.
// ---------- rendering ----------
var APP_VERSION = "v1.0.4";
var CHANGELOG = [
  { version: "v1.0.4", notes: [
    "cleaner, more modern look — calmer colors, tidier spacing and type",
    "the standby cue and the next cue stand out more, and GO and STOP are clearer",
    "proper icons instead of emoji — same buttons, same places",
    "cue rows and soundboard tiles are easier to read at a distance",
    "crossfade fixed: pressing GO near the end of a song no longer cuts it off — it fades out over the time left while the next cue fades in",
    "fades keep running even if you switch away from the tab mid-fade",
    "nothing moved and nothing was removed — your shows and sounds are untouched",
  ] },
  { version: "v1.0.3", notes: [
    "cleaner header and empty screens — dead controls are gone",
    "Check show catches broken cues before you press GO",
    "search sounds, and sound options save themselves",
  ] },
  { version: "v1.0.2", notes: [
    "smoother fades and crossfades that hold their loudness",
    "simpler fade controls with one-tap presets and live preview",
    "cue edits save themselves; controls refined throughout",
  ] },
  { version: "v1.0.1", notes: [
    "updated fade options to fade into the next song",
  ] },
];
// One consistent stroke-icon set (inline SVG, currentColor) instead
// of emoji, so every control reads the same on every device.
var ICON_PATHS = {
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/>' +
    '<rect x="14" y="5" width="4" height="14" rx="1"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/>' +
    '<rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/>' +
    '<rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/>' +
    '<rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/>' +
    '<path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  sliders: '<path d="M4 7h8M18 7h2M4 12h2M12 12h8M4 17h10M20 17h0"/>' +
    '<circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="12" r="2.2"/>' +
    '<circle cx="17" cy="17" r="2.2"/>',
  music: '<path d="M9 18V6l11-2v11.5"/>' +
    '<circle cx="6" cy="18" r="3"/><circle cx="17" cy="15.5" r="3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  volume: '<path d="M11 5 6.5 9H3v6h3.5L11 19z"/>' +
    '<path d="M15 9a4.5 4.5 0 0 1 0 6M17.8 6.2a8.5 8.5 0 0 1 0 11.6"/>',
  help: '<circle cx="12" cy="12" r="9"/>' +
    '<path d="M9.6 9.2a2.5 2.5 0 1 1 3.3 2.3c-.7.3-.9.9-.9 1.7"/>' +
    '<path d="M12 17h.01"/>',
  refresh: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/>' +
    '<path d="M21 3.5V9h-5.5"/>',
  reset: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/>' +
    '<path d="M3 3.5V9h5.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>',
  moon: '<path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a7 7 0 0 0 10 10z"/>',
  chevron: '<path d="m6 9.5 6 6 6-6"/>',
  chevronUp: '<path d="m6 14.5 6-6 6 6"/>',
  trash: '<path d="M3.5 6h17M8.5 6V4h7v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/>' +
    '<path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/>' +
    '<path d="M8 11V7.5a4 4 0 0 1 7.7-1.6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.8-4.8"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
  alert: '<path d="M12 3.5 2.8 20h18.4z"/><path d="M12 10v4.5M12 17.6h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  hold: '<path d="M8.2 3.5h7.6l4.7 4.7v7.6l-4.7 4.7H8.2l-4.7-4.7V8.2z"/>' +
    '<path d="M12 8v4.5M12 16.4h.01"/>',
  fade: '<path d="m3.5 6.5 5.5 5.5 4-4 7.5 7.5"/>' +
    '<path d="M14.5 15.5h6v-6"/>',
  download: '<path d="M12 3.5v11M6.5 10 12 15.5 17.5 10"/>' +
    '<path d="M4 17.5v2A1.5 1.5 0 0 0 5.5 21h13A1.5 1.5 0 0 0 20 19.5v-2"/>',
  upload: '<path d="M12 15V4M6.5 8.5 12 3l5.5 5.5"/>' +
    '<path d="M4 17.5v2A1.5 1.5 0 0 0 5.5 21h13A1.5 1.5 0 0 0 20 19.5v-2"/>',
  undo: '<path d="M8.5 14 4 9.5 8.5 5"/><path d="M4 9.5h9.5a6 6 0 0 1 0 12H10"/>',
  redo: '<path d="m15.5 14 4.5-4.5L15.5 5"/><path d="M20 9.5h-9.5a6 6 0 0 0 0 12H14"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>' +
    '<circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  pencil: '<path d="M16.5 3.5 20.5 7.5 8.5 19.5 4 21l1.5-4.5z"/>',
  repeat: '<path d="m16.5 2.5 4 4-4 4"/><path d="M3.5 11.5v-1a4 4 0 0 1 4-4h13"/>' +
    '<path d="m7.5 21.5-4-4 4-4"/><path d="M20.5 12.5v1a4 4 0 0 1-4 4h-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
function icon(name) {
  var filled = name === "play" || name === "stop" || name === "pause";
  return '<svg class="ic' + (filled ? " fill" : "") +
    '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    (ICON_PATHS[name] || "") + "</svg>";
}
function kindGlyph(kind) {
  return icon({ sound: "music", wait: "clock", manual: "hold",
    fade: "fade", stop: "stop", pause: "pause" }[kind] || "music");
}
function kindLabel(kind) {
  return { sound: "Sound", wait: "Wait", manual: "Manual hold",
    fade: "Fade", stop: "Stop", pause: "Pause" }[kind] || kind;
}
function followLabel(cue) {
  return { manual: "next on GO", continue: "next now",
    follow: "next at end", wait: "next after " + fmtSec(cue.followWaitSec) }[cue.followMode] || "";
}
function cueTargetLabel(cue) {
  if (cue.kind === "sound") {
    var s = soundById(cue.soundId);
    return s ? s.title : "no sound attached";
  }
  if (cue.kind === "wait") return fmtSec(cue.waitSec || 1) + " pause";
  if (cue.kind === "manual") return "holds until GO";
  var target = cues().find(function (c) { return c.id === cue.targetCueId; });
  return target ? "cue " + target.number + " “" + target.title + "”" : "everything";
}

function audioActive() {
  return instances.size > 0 || !!activeWait || !!pendingAuto ||
    pendingFollow.length > 0;
}
function soundMatches(sound) {
  var q = soundSearch.trim().toLowerCase();
  if (!q) return true;
  return (sound.title + " " + (sound.fileName || "") + " " +
    (sound.note || "")).toLowerCase().indexOf(q) >= 0;
}
function renderSoundSearch() {
  if (state.sounds.length < 6 && !soundSearch) return "";
  return '<label class="sound-search">' + icon("search") +
    '<input type="search" id="sound-search" value="' + esc(soundSearch) +
    '" placeholder="Search sounds" aria-label="Search sounds">' +
    (soundSearch
      ? '<button type="button" data-action="clear-sound-search" ' +
        'aria-label="Clear sound search">' + icon("x") + '</button>'
      : "") + "</label>";
}
// Pre-show check: everything that would bite mid-show, in one list.
// Each issue names its cue and jumps straight to fixing it.
function showIssues() {
  var list = cues();
  var issues = [];
  function add(cue, text) {
    issues.push({ cueId: cue ? cue.id : null,
      label: cue ? "Cue " + cue.number + " “" + cue.title + "”" : "Show",
      text: text });
  }
  if (!show()) { add(null, "No show yet — create one first."); return issues; }
  if (!list.length) add(null, "No cues yet — add sounds, then build the cue list.");
  if (state.settings.masterVolume <= 0) {
    add(null, "Master volume is 0% — nothing will be heard.");
  }
  if (folderBlocked() && state.sounds.some(function (x) {
    return x.sourceType === "file" || x.sourceType === "project";
  })) {
    add(null, "App folder is not connected, so folder sounds may not play here. Choose the app folder in the header.");
  }
  var seenNumbers = {};
  list.forEach(function (cue, index) {
    if (seenNumbers[cue.number]) {
      add(cue, "Cue number " + cue.number + " is used more than once.");
    }
    seenNumbers[cue.number] = true;
    var next = list[index + 1];
    if (cue.kind === "sound") {
      var sound = soundById(cue.soundId);
      if (!sound) add(cue, "No sound attached — GO will skip past it in silence.");
      else if (missingLocal.has(sound.id)) {
        add(cue, "Its file is missing on this device — re-link it in Setup → Sounds.");
      } else if ((cue.volume != null ? cue.volume : sound.volume) <= 0) {
        add(cue, "Level is 0% — it will play silently.");
      }
      if (cue.loop && cue.followMode === "follow") {
        add(cue, "Loops forever, so “next when this ends” never fires.");
      }
      if (cue.crossfadeSec > 0 && !next) {
        add(cue, "Crossfade is set, but there is no next cue to fade into.");
      } else if (cue.crossfadeSec > 0 && next.kind !== "sound") {
        add(cue, "Crossfade is set, but the next cue is not a sound.");
      }
    }
    if (cue.kind === "fade" || cue.kind === "pause") {
      var target = list.find(function (c) { return c.id === cue.targetCueId; });
      if (!target) {
        add(cue, "No target cue picked — it will do nothing.");
      } else if (list.indexOf(target) >= index) {
        add(cue, "Its target comes after it, so it will not be playing yet.");
      }
    }
    if (cue.followMode === "follow" && cue.kind !== "sound" &&
        cue.kind !== "fade") {
      add(cue, "“Next when this ends” on a " + kindLabel(cue.kind).toLowerCase() +
        " cue fires the next cue right away.");
    }
  });
  return issues;
}
function renderShowCheck() {
  if (!showCheckOpen) return "";
  var issues = showIssues();
  var html = '<div class="show-check" role="status">' +
    '<div class="row"><p class="grow" style="margin:0;font-weight:900">' +
    (issues.length
      ? icon("alert") + " " + issues.length +
        (issues.length === 1 ? " thing" : " things") +
        " to fix before the show"
      : icon("check") + " Ready — every cue checks out") + "</p>" +
    '<button type="button" class="icon-btn" data-action="check-show" ' +
    'aria-label="Close show check">' + icon("x") + '</button></div>';
  if (!issues.length) {
    html += '<p class="small dim" style="margin:0.35rem 0 0">' +
      "Sounds attached, files present, targets set. Lock the show and run it.</p>";
  } else {
    html += '<ul class="plain" style="margin-top:0.5rem">';
    issues.forEach(function (issue) {
      html += '<li class="check-row"><span class="grow"><b>' +
        esc(issue.label) + "</b> — " + esc(issue.text) + "</span>" +
        (issue.cueId && !state.locked
          ? '<button type="button" class="pill" data-action="check-fix" ' +
            'data-id="' + esc(issue.cueId) + '" aria-label="Fix ' +
            esc(issue.label) + ' in Setup">Fix</button>'
          : "") + "</li>";
    });
    html += "</ul>";
  }
  return html + "</div>";
}

function renderHeader() {
  var counts = offlineCounts();
  var tabs = [["show", "play", "Show"], ["board", "grid", "Soundboard"],
    ["setup", "list", "Setup"], ["settings", "sliders", "Settings"]];
  var html = '<header class="bar">';
  html += '<nav class="tabs" role="group" aria-label="View">';
  tabs.forEach(function (t) {
    var disabled = state.locked && (t[0] === "setup" || t[0] === "settings");
    html += '<button type="button" data-action="view" data-view="' + t[0] +
      '" aria-pressed="' + (view === t[0]) + '"' + (disabled ? " disabled" : "") +
      '><span class="tab-icon" aria-hidden="true">' + icon(t[1]) + "</span>" + t[2] +
      (disabled ? " " + icon("lock") : "") + "</button>";
  });
  html += "</nav>";
  // Shows switcher: current show, always one tap away.
  html += '<span class="shows-wrap">';
  html += '<button type="button" class="shows-btn" data-action="shows-toggle" ' +
    'aria-haspopup="dialog" aria-expanded="' + showsMenuOpen + '" ' +
    'aria-controls="show-switcher-panel" aria-label="' +
    esc(show() ? "Switch show. Current show: " + show().name : "Switch show. No show yet") +
    '" title="Switch, create, or delete shows">' +
    '<span class="shows-icon" aria-hidden="true">' + icon("music") + '</span>' +
    '<span class="shows-current">' + esc(show() ? show().name : "No show yet") + "</span>" +
    '<span class="shows-chevron' + (showsMenuOpen ? " open" : "") + '" aria-hidden="true">' + icon("chevron") + '</span></button>';
  if (showsMenuOpen) html += renderShowsPanel();
  html += "</span>";
  // App-folder storage status: one compact control, not a banner.
  // The full explanation lives in Settings and the add dialog.
  if (folderStatus.supported) {
    if (folderSyncing) {
      html += '<span class="folder-chip" role="status">' + icon("folder") + " Folder…</span>";
    } else if (folderReady()) {
      html += '<span class="folder-chip ready" title="Audio saves in sounds/ and settings save in settings/app-state.js">' +
        '<span class="status-dot" aria-hidden="true">●</span> ' +
        esc(folderStatus.name || "Folder") +
        (folderStatus.pendingSave ? " · saving…" : "") + "</span>";
    } else if (!state.locked) {
      html += '<button type="button" class="folder-chip action" data-action="connect-folder" ' +
        'aria-label="' + (folderStatus.name ? "Reconnect app folder" : "Choose app folder") +
        '" title="Pick the live-cue-board folder so audio saves in sounds/ and settings save in settings/">' +
        icon("folder") + (folderStatus.name ? "Reconnect folder" : "Choose folder") + "</button>";
    }
  }
  if (state.sounds.length && counts.total) {
    html += '<span class="offline-badge net-badge' +
      (counts.ready === counts.total ? " ready" : "") +
      '" title="Sounds that play with no network">' +
      (counts.ready === counts.total
        ? "● Offline ready"
        : "○ Offline " + counts.ready + "/" + counts.total) + "</span>";
  }
  html += '<label class="master"><span aria-hidden="true">' + icon("volume") + '</span>' +
    '<input type="range" min="0" max="100" value="' +
    Math.round(state.settings.masterVolume * 100) +
    '" data-action-input="master-volume" aria-label="Master volume"> ' +
    '<span class="mono" data-master-label>' + Math.round(state.settings.masterVolume * 100) + "%</span></label>";
  html += '<span class="header-icons">' +
    '<button type="button" class="icon-btn help-btn" data-action="help-open" ' +
    'aria-label="Help — walk through the app" title="Help">' + icon("help") + '</button>' +
    '<button type="button" class="icon-btn" data-action="rescan" ' +
    'aria-label="Rescan files" title="Rescan files — re-read config, sounds, shows, and theme">' + icon("refresh") + '</button>' +
    '<button type="button" class="icon-btn" data-action="theme" aria-label="' +
    (state.settings.theme === "dark" ? "Switch to light theme" : "Switch to dark theme") +
    '" title="' + (state.settings.theme === "dark" ? "Light theme" : "Dark theme") + '">' +
    icon(state.settings.theme === "dark" ? "sun" : "moon") + "</button></span>";
  if (installPrompt) {
    html += '<button type="button" class="pill accent" data-action="install">Install app</button>';
  }
  // Panic stop only earns its space while something can be stopped.
  if (view !== "show" && audioActive()) {
    html += '<button type="button" class="pill danger" data-action="panic" aria-label="Panic stop all audio (Backspace)">' + icon("stop") + ' Stop all ' +
      '<kbd class="kbd-inline">⌫ Backspace</kbd></button>';
  }
  html += "</header>";
  if (busy) html += '<p class="busy-line" aria-live="polite">' + esc(busy) + "</p>";
  if (playError) html += '<p class="error" role="alert">' + esc(playError) + "</p>";
  return html;
}

// Header Shows panel: switch, create, or delete shows from anywhere.
function renderShowsPanel() {
  var current = show();
  var html = '<div id="show-switcher-panel" class="shows-panel" role="dialog" ' +
    'aria-label="Switch, create, or delete shows">';
  html += '<div class="shows-panel-head"><div class="grow">' +
    "<h2>Switch show</h2>" +
    '<p class="small dim">Pick a show, make a new one, or delete one you do not need.</p></div>' +
    '<button type="button" class="icon-btn" data-action="shows-close" aria-label="Close shows">' + icon("x") + '</button></div>';
  if (!state.shows.length) {
    html += '<p class="shows-empty">No shows yet. Create your first one below.</p>';
  } else {
    html += '<ul class="plain shows-list">';
    state.shows.forEach(function (s) {
      var isCurrent = current && s.id === current.id;
      var confirming = confirmAction === "delete-show-menu:" + s.id;
      var cueCount = state.cues.filter(function (c) { return c.showId === s.id; }).length;
      html += '<li class="shows-row' + (isCurrent ? " current" : "") + '">';
      html += '<button type="button" class="shows-pick grow" data-action="switch-show" data-id="' +
        esc(s.id) + '" aria-label="Switch to show ' + esc(s.name) + '"' +
        (isCurrent ? ' aria-current="true"' : "") + (confirming ? " disabled" : "") + ">" +
        '<span class="shows-name">' + esc(s.name) +
        (isCurrent ? ' <span class="tag">CURRENT</span>' : "") + "</span>" +
        '<span class="mono small dim">' + cueCount + " cues</span></button>";
      if (confirming) {
        html += '<span class="row" style="width:100%">' +
          '<button type="button" class="pill danger-solid" data-action="confirm-delete-show" data-id="' +
          esc(s.id) + '" aria-label="Confirm delete show ' + esc(s.name) + ' and its cues">Delete show + cues?</button>' +
          '<button type="button" class="pill" data-action="keep-show" aria-label="Keep show ' +
          esc(s.name) + '">Keep</button></span>';
      } else {
        html += '<button type="button" class="icon-btn shows-delete" data-action="delete-show-menu" data-id="' +
          esc(s.id) + '" aria-label="Delete show ' + esc(s.name) + '" title="' +
          (state.locked ? "Unlock to delete shows" : "Delete " + esc(s.name)) + '"' +
          (state.locked ? " disabled" : "") + ">" + icon("trash") + "</button>";
      }
      html += "</li>";
    });
    html += "</ul>";
  }
  html += '<form class="shows-create" data-form="create-show-menu">' +
    '<label class="field" style="margin:0">Create a show' +
    '<span class="row" style="margin-top:0.5rem;flex-wrap:nowrap">' +
    '<input type="text" id="new-show-name-menu" class="text grow" maxlength="80" ' +
    'aria-label="New show name" placeholder="e.g. Spring Follies"' +
    (state.locked ? " disabled" : "") + ">" +
    '<button type="submit" class="pill standby"' +
    (state.locked ? " disabled" : "") + ">+ Create show</button></span></label>";
  if (showsMenuError) html += '<p class="error" role="alert">' + esc(showsMenuError) + "</p>";
  html += '<p class="small dim">' + (state.locked
    ? "The show is locked. You can switch shows, but unlock it to create or delete one."
    : "Deleting a show removes its cue list. Sounds in the library stay.") + "</p></form>";
  return html + "</div>";
}

// ? help walkthrough. Each step opens the part it describes.
var HELP_STEPS = [
  { title: "Start here", points: [
    "Show runs the cues. Soundboard plays audio tiles. Setup builds everything. Settings changes how the app works.",
    "The usual order is: pick or create a show, add audio files, build the cue list, then run it from Show.",
    "Use Next to walk through each part. Close help any time with the X.",
  ] },
  { title: "Switch, create, or delete shows", points: [
    "The Shows tab in the top corner shows the current show name.",
    "Tap it to switch shows, create a new show, or delete a show and its cue list.",
    "Deleting a show does not delete sounds from the library.",
    "If the show is locked, you can still switch, but creating and deleting wait until you unlock.",
  ], action: "shows", actionLabel: "Open the Shows tab" },
  { title: "Add audio files", points: [
    "First tap Choose app folder and pick the live-cue-board folder (the one with index.html). Chrome asks once so the app can save into it.",
    "Tap Add sounds (or the + button on the Soundboard), or use the button below.",
    "Choose or drag in files from this device. Each file is copied into the sounds folder on disk.",
    "MP4/MOV files work too — only their audio track plays, with no video shown.",
  ], view: "setup", setupTab: "sounds", action: "add-sounds", actionLabel: "Add audio files" },
  { title: "Library, pages, and notes", points: [
    "Setup → Sounds & pages lists every sound. Tap play to preview it.",
    "Use + Cue to put it into the current show. The options button on each sound sets name, note, level, page, trigger key, and file source — edits save themselves. Search appears once the library grows.",
    "Pages group tiles by skit, act, or event.",
    "In Show, Notes for the standby cue holds the cue note and the sound note — the line to listen for, level warnings, anything.",
  ], view: "setup", setupTab: "sounds" },
  { title: "Soundboard tiles", points: [
    "Tap a tile to play it. Tap it again to stop it.",
    "Page tabs filter tiles. A letter on a tile is its keyboard trigger.",
    "Master volume in the top corner controls everything. Stop all cuts all audio.",
  ], view: "board" },
  { title: "Build the cue list", points: [
    "Setup → Cue list is the show order. Cues run top to bottom, with plain labels.",
    "Add a cue with the + Sound / + Wait / + Fade buttons, or use + Cue next to a sound in the library.",
    "Tap any cue to set it up. Arrows move it; Renumber cleans up numbers. Check show lists anything broken before the performance.",
  ], view: "setup", setupTab: "cues" },
  { title: "Set up each cue", points: [
    "Select a cue, then set its number, title, and note — the line or action you listen for.",
    "Sound cues pick their sound and level, and can loop until stopped.",
    "Edits save themselves as you make them. Delete cue removes it; Ctrl/⌘+Z undoes cue edits.",
  ], view: "setup", setupTab: "cues" },
  { title: "Cue types", points: [
    "Sound cues play audio at the level you set. An MP4/MOV file plays just its audio track.",
    "Wait pauses. Manual hold stops until GO. Fade turns an earlier sound cue up or down. Stop and Pause target an earlier cue.",
    "Loop keeps audio playing until stopped.",
  ], view: "setup", setupTab: "cues" },
  { title: "Fade editor", points: [
    "In a sound cue, tap a preset — No fade, Gentle, Crossfade, Long crossfade — or drag the sliders. Edits save themselves.",
    "Fade in starts soft when GO fires. Fade out lands at the end of the sound. Crossfade fades this song out while the next fades in, starting early so they overlap.",
    "Quick chips set 0, 1, 2, 3, 5, or 10 seconds; type an exact number if you need one.",
    "A separate Fade cue turns an earlier playing cue up or down over its fade time.",
  ], view: "setup", setupTab: "cues" },
  { title: "Automation without code", points: [
    "After this cue: the next cue waits for GO, fires now, fires when this one ends, or fires after a timed pause.",
    "Waiting for GO is safest. Fires now is auto-continue. When this ends is auto-follow.",
    "The inspector has plain-language recipes — Manual only, Next when this ends, Next right away, Countdown then auto-run. No scripting language and no MIDI, just plain choices.",
    "A looping cue never finishes, so do not pair Loop with “when this ends”.",
  ], view: "setup", setupTab: "cues" },
  { title: "Optional countdown", points: [
    "A cue can have its own countdown. It is off by default.",
    "When that cue becomes next/standby, the countdown shows when it should run in the Show panel and bottom console.",
    "Auto-run is a separate switch: at zero the cue fires by itself, or it shows DUE and waits for GO.",
  ], view: "setup", setupTab: "cues" },
  { title: "Run the show", points: [
    "In Show, NEXT · STANDBY is the clear next cue. Press GO or Spacebar to fire it.",
    "Timecode starts on the first GO and can be paused/started. Reset TC zeroes just the clock; Reset also puts standby back on cue one.",
    "Tap a sound cue to play or stop it by hand. The target button on a cue puts standby on that cue.",
  ], view: "show" },
  { title: "Undo GO and show log", points: [
    "After a GO, Undo GO appears in the bottom console away from GO/STOP. It puts standby back and stops what that GO started.",
    "Enter in Show undoes the last GO when available — hit it right away if a cue starts by accident. Ctrl/⌘+Z in Show does the same.",
    "The show log timestamps GO presses, auto-runs, undo, stop, reset, and your own notes. Export it as text after the show.",
    "Now playing lists what is sounding, with pause, fade, and stop for each one.",
  ], view: "show" },
  { title: "Stop, volume, and lock", points: [
    "STOP, Backspace, or Escape stops all audio right away.",
    "Master volume is in the top corner. Set levels ahead of time so you do not ride levels live.",
    "Run Check show first, then lock the show before the performance so Setup, Settings, and adding sounds cannot be tapped by accident.",
    "Hold unlock in Show to unlock. GO, tiles, Stop all, Undo GO, and switching shows still work while locked.",
  ], view: "show" },
  { title: "Settings, backup, and files", points: [
    "Settings has theme, layout, font/app size, default view, levels, shortcuts, and lock choices.",
    "With the app folder connected, settings, shows, cues, notes, and the log save to settings/app-state.js and audio saves in sounds/. Copy the whole folder to back up or move devices.",
    "Export a show file before big changes. Import loads a .cueboard.json show file, including notes, countdowns, fades, and the log; missing audio files may need re-linking.",
    "Settings can also download the whole app as live-cue-board.zip — the same files, for a computer with no install. The changelog and current version are at the bottom of Settings.",
  ], view: "settings" },
];

function renderHelp() {
  var step = HELP_STEPS[helpStep] || HELP_STEPS[0];
  var isLast = helpStep === HELP_STEPS.length - 1;
  var targetBlocked = state.locked && (step.view === "setup" || step.view === "settings");
  var html = '<div class="help-card" role="dialog" aria-label="Help walkthrough">';
  html += '<div class="row"><span class="help-glyph" aria-hidden="true">' + icon("help") + '</span>' +
    '<p class="mono small dim" style="margin:0;font-weight:900;letter-spacing:0.08em">HELP · STEP ' +
    (helpStep + 1) + " OF " + HELP_STEPS.length + "</p>" +
    '<span class="grow"></span>' +
    '<button type="button" class="icon-btn" data-action="help-close" aria-label="Close help">' + icon("x") + '</button></div>';
  html += '<div class="help-progress" aria-hidden="true"><span style="width:' +
    ((helpStep + 1) / HELP_STEPS.length * 100) + '%"></span></div>';
  html += '<div aria-live="polite"><h2>' + esc(step.title) + "</h2><ul>";
  step.points.forEach(function (point) { html += "<li>" + esc(point) + "</li>"; });
  html += "</ul></div>";
  if (targetBlocked) {
    html += '<p class="help-blocked">This part is in Setup or Settings. Unlock the show to open it.</p>';
  }
  if (step.action) {
    html += '<button type="button" class="pill standby" data-action="help-action" data-id="' +
      step.action + '"' + (step.action === "add-sounds" && state.locked ? " disabled" : "") +
      ">" + esc(step.actionLabel) + "</button>";
  }
  html += '<div class="help-foot"><span class="help-dots" aria-label="Help steps">';
  HELP_STEPS.forEach(function (s, i) {
    html += '<button type="button" class="help-dot' + (i === helpStep ? " on" : "") +
      '" data-action="help-step" data-id="' + i + '" aria-label="Go to help step ' +
      (i + 1) + ": " + esc(s.title) + '"' +
      (i === helpStep ? ' aria-current="step"' : "") + "></button>";
  });
  html += '</span><span class="grow"></span>' +
    '<button type="button" class="pill" data-action="help-back"' +
    (helpStep === 0 ? " disabled" : "") + ">‹ Back</button>" +
    '<button type="button" class="pill accent" data-action="help-next">' +
    (isLast ? "Finish" : "Next ›") + "</button></div>";
  return html + "</div>";
}

function renderCueRow(cue, index, context) {
  var list = cues();
  var sIdx = list.findIndex(function (c) { return c.id === standbyId(); });
  var isStandby = context === "show" && cue.id === standbyId();
  var isDone = context === "show" && (finished || index < sIdx);
  var key = "cue:" + cue.id;
  var inst = instances.get(key);
  var playing = !!inst;
  var sound = soundById(cue.soundId);
  var html = '<li class="cue' + (isStandby ? " standby" : "") +
    (playing ? " playing" : "") + (isDone && !playing ? " done" : "") +
    (context === "setup" && cue.id === selectedCueId ? " selected" : "") + '">';
  html += '<div class="row" style="flex-wrap:nowrap;gap:0">';
  html += '<button type="button" class="cue-main grow" data-action="cue-main" data-id="' + esc(cue.id) +
    '" data-context="' + context + '" aria-label="' +
    esc(context === "setup" ? "Select cue " + cue.number + ", " + cue.title
      : cue.kind === "sound" ? (playing ? "Stop" : "Play") + " cue " + cue.number + ", " + cue.title
      : "Put standby on cue " + cue.number + ", " + cue.title) + '">';
  html += '<span class="cue-num">' + (isDone && !playing ? icon("check") : esc(cue.number)) + "</span>";
  html += '<span class="grow"><span class="cue-title-row">' +
    '<span class="kind-icon" aria-hidden="true">' + kindGlyph(cue.kind) + "</span>" +
    '<span class="cue-title">' + esc(cue.title) + "</span> ";
  if (isStandby) html += '<span class="tag">' + (cue.kind === "manual" ? "HOLD" : "STANDBY") + "</span> ";
  if (playing) html += '<span class="tag playing">' + (inst.el.paused ? "PAUSED" : "PLAYING") + "</span>";
  html += "</span>";
  var target = cueTargetLabel(cue);
  html += '<span class="cue-meta">' + kindLabel(cue.kind) +
    (target && target !== cue.title ? " · " + esc(target) : "");
  if (cue.kind === "sound" && sound && sound.durationSec) {
    html += " · " + esc(fmtDuration(sound.durationSec));
  }
  if (cue.kind === "sound" && sound && missingLocal.has(sound.id)) {
    html += " · file missing — re-link in Setup";
  }
  if (cue.kind === "sound") {
    var level = cue.volume != null ? cue.volume : sound ? sound.volume : 1;
    html += " · level " + Math.round(level * 100) + "%" + (cue.loop ? " · loops" : "");
    if (cue.fadeInSec > 0) html += " · fade in " + fmtSec(cue.fadeInSec);
    if (cue.fadeOutSec > 0) html += " · fade out " + fmtSec(cue.fadeOutSec);
    if (cue.crossfadeSec > 0) {
      html += " · crossfade to next " + fmtSec(cue.crossfadeSec);
    }
  }
  if (cue.countdownEnabled) {
    html += " · countdown " + fmtSec(cue.countdownSec) +
      (cue.countdownAutoRun ? " auto" : "");
  }
  if (cue.kind === "fade") html += " · " + fmtSec(cue.fadeSec) + " to " + Math.round(cue.fadeToVolume * 100) + "%";
  if (cue.note) html += " · " + esc(cue.note);
  html += ' <span class="follow-inline">· ' + followLabel(cue) + "</span>";
  html += "</span></span>";
  html += '<span class="follow-label">' + followLabel(cue) + "</span></button>";
  if (context === "show" && !state.locked && !isStandby) {
    html += '<button type="button" class="standby-btn" data-action="standby-here" data-id="' + esc(cue.id) +
      '" aria-label="Put standby on cue ' + esc(cue.number) + ", " + esc(cue.title) + '" title="Standby here">' + icon("target") + '</button>';
  }
  if (context === "setup") {
    html += '<span class="cue-move">' +
      '<button type="button" data-action="cue-up" data-id="' + esc(cue.id) + '" aria-label="Move cue ' + esc(cue.number) + ' earlier"' + (index === 0 ? " disabled" : "") + ">" + icon("chevronUp") + "</button>" +
      '<button type="button" data-action="cue-down" data-id="' + esc(cue.id) + '" aria-label="Move cue ' + esc(cue.number) + ' later"' + (index === list.length - 1 ? " disabled" : "") + ">" + icon("chevron") + "</button>" +
      "</span>";
  }
  html += "</div>";
  if (playing) {
    html += '<span class="progress"><span data-progress="' + esc(key) + '" style="width:0%"></span></span>';
  }
  return html + "</li>";
}

// Notes for the standby cue: cue note + sound note, saved with
// the show. Locked shows can read them but not edit.
function renderStandbyNotes(cue) {
  var sound = cue.kind === "sound" ? soundById(cue.soundId) : null;
  var hasNotes = !!(cue.note.trim() || (sound && sound.note.trim()));
  if (state.locked && !hasNotes) return "";
  var html = '<details id="standby-notes" class="notes-panel"' +
    (hasNotes ? " open" : "") + ">" +
    '<summary><span aria-hidden="true">' + icon("pencil") + '</span> Notes for cue ' +
    esc(cue.number) +
    (hasNotes ? ' <span class="notes-dot" aria-hidden="true"></span>' : "") +
    '<span class="notes-saved">' +
    (state.locked ? "saved with show" : "saved with show") +
    "</span></summary>";
  html += '<label class="field">Cue note' +
    '<textarea id="standby-cue-note" rows="2" maxlength="300" ' +
    'aria-label="Note for cue ' + esc(cue.number) + '" ' +
    'placeholder="Line to listen for, blocking, warning…"' +
    (state.locked ? " disabled" : "") + ">" + esc(cue.note) +
    "</textarea></label>";
  if (sound) {
    html += '<label class="field">Sound note · ' + esc(sound.title) +
      '<textarea id="standby-sound-note" rows="2" maxlength="500" ' +
      'aria-label="Note for ' + esc(sound.title) + '" ' +
      'placeholder="Level, source, playback warning…"' +
      (state.locked ? " disabled" : "") + ">" + esc(sound.note) +
      "</textarea></label>";
  }
  if (!state.locked) {
    html += '<button type="button" class="pill accent" ' +
      'data-action="save-standby-notes" data-id="' + esc(cue.id) +
      '">Save notes</button>';
  }
  return html + "</details>";
}

function renderNowPlaying() {
  if (!instances.size) return "";
  var html = '<div class="now-playing"><p class="now-playing-label">' +
    "NOW PLAYING</p><ul class=\"plain\">";
  instances.forEach(function (inst, key) {
    var paused = inst.el.paused;
    var fading = inst.fadingTo != null && inst.fadingTo <= 0.001;
    html += '<li class="now-row"><span aria-hidden="true">' + icon("music") + '</span>' +
      '<span class="grow now-title">' + esc(inst.title) +
      (inst.el.loop ? ' <span class="dim" aria-label="looping">' + icon("repeat") + '</span>' : "") +
      '<span class="level-meter" aria-hidden="true"><span data-level="' +
      esc(key) + '" style="width:' + Math.round(inst.level * 100) +
      '%"></span></span></span>' +
      '<span class="mono small dim" data-elapsed="' + esc(key) + '">' +
      fmtDuration(inst.el.currentTime) +
      (isFinite(inst.el.duration) && inst.el.duration > 0
        ? " / " + fmtDuration(inst.el.duration) : "") + "</span>" +
      '<button type="button" class="icon-btn" data-action="instance-pause" ' +
      'data-id="' + esc(key) + '" aria-label="' +
      esc((paused ? "Resume " : "Pause ") + inst.title) + '">' +
      icon(paused ? "play" : "pause") + "</button>" +
      '<button type="button" class="pill" data-action="instance-fade" ' +
      'data-id="' + esc(key) + '" data-fade-btn="' + esc(key) +
      '" aria-label="Fade out ' + esc(inst.title) + '"' +
      (fading || paused ? " disabled" : "") + ">" +
      (fading ? "Fading…" : "Fade out") + "</button>" +
      '<button type="button" class="pill danger" data-action="instance-stop" ' +
      'data-id="' + esc(key) + '" aria-label="Stop ' +
      esc(inst.title) + '">Stop</button></li>';
  });
  return html + "</ul></div>";
}

function fmtLogTime(occurredAt) {
  return new Date(occurredAt).toLocaleTimeString([], {
    hour12: false, hour: "2-digit", minute: "2-digit",
    second: "2-digit", fractionalSecondDigits: 3,
  });
}
function renderShowLog() {
  var s = show();
  if (!s) return "";
  var entries = logEntries();
  var latest = entries[0];
  var html = '<details id="show-log" class="log-panel"><summary>' +
    '<span aria-hidden="true">' + icon("list") + '</span> Show log ' +
    '<span class="mono small dim">' + entries.length +
    (entries.length === 1 ? " entry" : " entries") +
    (latest ? " · last " +
      new Date(latest.occurredAt).toLocaleTimeString([], { hour12: false })
      : "") + "</span></summary>";
  html += '<form class="row" data-form="log-note" style="margin-top:0.75rem">' +
    '<input type="text" id="log-note" class="text grow" maxlength="1000" ' +
    'aria-label="Add a timestamped log note" ' +
    'placeholder="Add a timestamped note…">' +
    '<button type="submit" class="pill standby">Add note</button></form>';
  if (logError) html += '<p class="error" role="alert">' + esc(logError) + "</p>";
  if (!entries.length) {
    html += '<p class="small dim">GO presses, auto-runs, undo, stop, ' +
      "reset, and notes will be timestamped here.</p>";
  } else {
    html += '<ol class="log-list">';
    entries.forEach(function (entry) {
      html += '<li class="log-row"><div class="row" style="gap:0.4rem">' +
        '<span class="mono small dim">' + fmtLogTime(entry.occurredAt) + "</span>" +
        (entry.timecodeMs != null
          ? '<span class="mono small dim">TC ' + fmtTimecode(entry.timecodeMs) + "</span>"
          : "") +
        '<span class="log-kind">' + esc(String(entry.kind).toUpperCase()) +
        "</span></div>" +
        '<p class="log-message">' + esc(entry.message) + "</p>" +
        (entry.note
          ? '<p class="small dim" style="white-space:pre-wrap">' +
            esc(entry.note) + "</p>"
          : "") + "</li>";
    });
    html += "</ol>";
  }
  html += '<div class="row" style="margin-top:0.75rem">' +
    '<button type="button" class="pill" data-action="export-log"' +
    (entries.length ? "" : " disabled") + ">" + icon("download") + " Export log</button>";
  if (!state.locked) {
    if (confirmAction === "clear-log") {
      html += '<button type="button" class="pill danger-solid" ' +
        'data-action="confirm-clear-log">Clear log?</button>' +
        '<button type="button" class="pill" data-action="keep-log">Keep</button>';
    } else {
      html += '<button type="button" class="pill" data-action="clear-log"' +
        (entries.length ? "" : " disabled") + ">Clear log</button>";
    }
  }
  return html + "</div></details>";
}

function renderShow() {
  var list = cues();
  var sCue = list.find(function (c) { return c.id === standbyId(); });
  var sIdx = list.findIndex(function (c) { return c.id === standbyId(); });
  var nextCue = sIdx >= 0 ? list[sIdx + 1] : null;
  var tcMs = timecodeMsAt();
  var emptyShow = !show() || !list.length;
  var html = "";
  if (emptyShow) {
    // One clear starting point instead of an empty panel beside an
    // empty list saying the same thing twice.
    html += '<section class="show-empty" aria-label="Get started">' +
      '<p class="next-kicker plain">' +
      esc(show() ? show().name.toUpperCase() + " · NO CUES YET" : "NO SHOW YET") +
      "</p>" +
      '<h2 class="show-empty-title">' +
      (!show() ? "Create your first show"
        : state.sounds.length ? "Build the cue list" : "Add your sounds") +
      "</h2>" +
      '<p class="next-target">' +
      (!show()
        ? "A show is one event's numbered cue list. Create one, add audio, and GO fires cues in order."
        : state.sounds.length
          ? "Your sounds are on the board. Put them in cue order in Setup, then run the show from here."
          : "Add audio files, put them in cue order, then run the show from here. GO fires cues in order.") +
      "</p>" +
      '<ol class="start-steps">' +
      '<li class="' + (state.sounds.length ? "done" : "now") + '"><span>1</span>Add sounds</li>' +
      '<li class="' + (state.sounds.length ? "now" : "") + '"><span>2</span>Build cues in Setup</li>' +
      '<li><span>3</span>Press GO</li></ol>' +
      (state.locked
        ? '<p class="small dim">The show is locked. Hold unlock below to set it up.</p>' +
          '<button type="button" class="panel-btn unlock" data-action="unlock-hold" ' +
          'aria-label="Hold to unlock show mode">' + icon("lock") + ' Locked — hold to unlock</button>'
        : '<div class="row">' +
          (!show()
            ? '<button type="button" class="pill accent" data-action="shows-toggle">Create a show</button>'
            : '<button type="button" class="pill accent" data-action="open-add">Add sounds</button>' +
              '<button type="button" class="pill standby" data-action="view" data-view="setup">Go to Setup</button>') +
          "</div>") +
      "</section>";
    if (show()) {
      html += '<section class="cue-panel show-empty-log" aria-label="Show log">' +
        renderShowLog() + "</section>";
    }
  } else {
  html += '<div class="show-grid">';

  // Cue-control panel: timecode, next cue, hold/countdown state,
  // notes, now playing, show log, reset + lock.
  html += '<section class="cue-panel" aria-label="Cue control">';
  html += '<div class="tc-row"><span class="tc-label">TIMECODE</span>' +
    '<span class="tc-value" data-timecode aria-label="Show timecode">' +
    fmtTimecode(tcMs) + "</span>" +
    '<span class="tc-dot' + (timecode.running ? " running" : "") + '" aria-hidden="true"></span>' +
    '<span class="tc-actions">' +
    '<button type="button" class="tc-btn" data-action="tc-toggle" aria-label="' +
    (timecode.running ? "Pause timecode" : "Start timecode") + '">' +
    (timecode.running ? "Pause TC" : "Start TC") + "</button>" +
    '<button type="button" class="tc-btn" data-action="tc-reset" aria-label="Reset timecode to zero" ' +
    'title="Reset timecode to zero (standby and playing cues are untouched)"' +
    (tcMs === 0 && !timecode.running ? " disabled" : "") + ">" + icon("reset") + " Reset TC</button>" +
    "</span></div>";
  html += '<div aria-live="polite">';
  if (!show()) {
    html += '<p class="next-kicker plain">NO SHOW YET</p>' +
      '<p class="next-title">Create your first show</p>' +
      '<p class="next-target">A show is one event\'s numbered cue list. Make one in ' +
      "Setup, add sounds, and build the order.</p>";
  } else if (!list.length) {
    html += '<p class="next-kicker plain">' + esc(show().name.toUpperCase()) + " · NO CUES YET</p>" +
      '<p class="next-title">Nothing to run</p>' +
      '<p class="next-target">Add cues in Setup. They fire in the order you assign.</p>';
  } else if (finished || !sCue) {
    html += '<p class="next-kicker plain">' + esc(show().name.toUpperCase()) + " · COMPLETE</p>" +
      '<p class="next-title">End of cues</p>' +
      '<p class="next-target">Reset to put standby back on the first cue.</p>';
  } else {
    html += '<p class="next-kicker">NEXT · STANDBY CUE ' + esc(sCue.number) +
      " · " + esc(kindLabel(sCue.kind).toUpperCase()) + "</p>" +
      '<p class="next-title">' + esc(sCue.title) + "</p>" +
      '<p class="next-target">' + esc(cueTargetLabel(sCue)) + "</p>" +
      '<p class="next-after">' + (nextCue
        ? "After this: cue " + esc(nextCue.number) + " “" + esc(nextCue.title) +
          "” · " + followLabel(sCue)
        : "Last cue in this show") + "</p>";
  }
  html += "</div>";
  if (sCue && !finished) html += renderStandbyNotes(sCue);
  if (activeWait || pendingAuto || cueCountdown) {
    var timerCue = list.find(function (c) {
      return c.id === (activeWait ? activeWait.cueId
        : pendingAuto ? pendingAuto.cueId : cueCountdown.cueId);
    });
    var timer = activeWait || pendingAuto || cueCountdown;
    var remainSec = cueCountdown && cueCountdown.due && timer === cueCountdown
      ? 0 : Math.max(0, (timer.endsAt - Date.now()) / 1000);
    var timerLabel = activeWait
      ? "Wait cue " + (timerCue ? timerCue.number : "") + " ends in"
      : pendingAuto
        ? "Cue " + (timerCue ? timerCue.number : "") + " fires on its own"
        : cueCountdown.due
          ? "Cue " + (timerCue ? timerCue.number : "") + " due — press GO"
          : cueCountdown.autoRun
            ? "Cue " + (timerCue ? timerCue.number : "") + " auto-runs in"
            : "Cue " + (timerCue ? timerCue.number : "") + " should run in";
    html += '<div class="countdown-box"><div class="countdown-head">' +
      '<span class="countdown-label">' + icon("clock") + " " + esc(timerLabel) +
      '</span><span class="countdown-value" data-countdown>' +
      fmtCountdown(remainSec) + "</span></div>" +
      '<div class="countdown-bar" role="progressbar" aria-label="Time remaining">' +
      '<span data-countdown-bar style="width:' +
      (timer.totalSec > 0 ? Math.min(100, remainSec / timer.totalSec * 100) : 0) +
      '%"></span></div></div>';
  } else if (sCue && sCue.kind === "manual" && !finished) {
    html += '<p class="hold-banner"><span aria-hidden="true">' + icon("hold") + '</span>' +
      "Holding here. Nothing fires until you press GO.</p>";
  }
  if (pendingFollow.length && sCue && !finished) {
    html += '<p class="hold-banner" style="color:var(--dim)">' +
      "Cue " + esc(sCue.number) +
      " fires on its own when the playing cue finishes. GO fires it now.</p>";
  }
  html += '<div class="panel-actions">';
  if (!state.locked) {
    html += '<button type="button" class="panel-btn" data-action="reset-show"' +
      (list.length ? "" : " disabled") + ">" + icon("reset") + " Reset</button>";
  }
  if (state.locked) {
    html += '<button type="button" class="panel-btn unlock" data-action="unlock-hold" ' +
      'aria-label="Hold to unlock show mode">' + icon("lock") + ' Locked — hold to unlock</button>';
  } else {
    html += '<button type="button" class="panel-btn" data-action="lock-show">' + icon("unlock") + ' Lock show</button>';
  }
  html += '<button type="button" class="panel-btn" data-action="check-show" ' +
    'aria-expanded="' + showCheckOpen + '">' + icon("check") + ' Check show</button>';
  html += '<p class="shortcut-line">SPACE = GO · ⏎ ENTER = undo GO · ⌫ = stop all</p>';
  html += "</div>";
  html += renderShowCheck();
  html += renderNowPlaying();
  html += renderShowLog();
  html += "</section>";

  // Cue list column.
  html += '<section aria-label="Cue list">';
  {
    html += '<p class="cue-list-intro">' + (state.locked
      ? "Locked for the show. GO and spacebar fire cues in order; tap a sound cue to play or stop it."
      : "Tap a sound cue to play or stop it any time. GO fires the standby cue in your order.") + "</p>";
    html += '<ol class="cues">' + list.map(function (cue, i) {
      return renderCueRow(cue, i, "show");
    }).join("") + "</ol>";
  }
  html += "</section></div>";
  }

  // Fixed GO / STOP console — big, spaced, hard to hit by accident.
  var goWord = activeWait ? "SKIP WAIT" : pendingAuto ? "GO NOW" : emptyShow ? "NO CUES" : finished || !sCue ? "END" : "GO";
  var goSub;
  if (!show()) goSub = "Create a show in Setup first";
  else if (!list.length) goSub = "Add cues in Setup first";
  else if (activeWait) goSub = 'Skip the rest of the wait · <span data-countdown></span>';
  else if (finished || !sCue) goSub = "End of the cue list — reset to run it again";
  else if (pendingAuto) goSub = "Fire cue " + esc(sCue.number) + " “" + esc(sCue.title) + '” now · <span data-countdown></span>';
  else if (cueCountdown && cueCountdown.cueId === sCue.id && cueCountdown.due) goSub = "Cue " + esc(sCue.number) + " “" + esc(sCue.title) + "” is due";
  else if (cueCountdown && cueCountdown.cueId === sCue.id) goSub = cueCountdown.autoRun
    ? "Fire cue " + esc(sCue.number) + " now, or let the countdown auto-run it"
    : "Fire cue " + esc(sCue.number) + " now, or wait for its countdown";
  else if (sCue.kind === "manual" && nextCue) goSub = "Clear hold · cue " + esc(nextCue.number) + " “" + esc(nextCue.title) + "”";
  else goSub = "Fire cue " + esc(sCue.number) + " “" + esc(sCue.title) + "”";
  var goDisabled = !show() || !list.length || finished || !sCue;
  html += '<div class="console"><div class="console-inner">';
  html += '<div class="console-top"><p class="console-next" aria-live="polite">';
  if (!show() || !list.length) {
    html += '<span class="dim">No cues loaded</span>';
  } else if (finished || !sCue) {
    html += '<span class="dim">End of cues — Reset puts standby back on cue 1</span>';
  } else {
    html += '<span class="next-cue">NEXT · CUE ' + esc(sCue.number) + "</span> " +
      "<b>" + esc(sCue.title) + "</b>" +
      (nextCue
        ? '<span class="console-after"> · after: cue ' + esc(nextCue.number) +
          " " + esc(nextCue.title) + "</span>"
        : "");
  }
  html += "</p>";
  if (activeWait || pendingAuto || cueCountdown) {
    var pillTimer = activeWait || pendingAuto || cueCountdown;
    html += '<span class="countdown-pill" aria-label="Countdown time remaining">' + icon("clock") + " " +
      '<span data-countdown>' +
      fmtCountdown(cueCountdown && cueCountdown.due && pillTimer === cueCountdown
        ? 0 : Math.max(0, (pillTimer.endsAt - Date.now()) / 1000)) +
      "</span></span>";
  }
  html += '<span class="console-tc" aria-label="Timecode">TC <span data-timecode>' +
    fmtTimecode(tcMs) + "</span></span>";
  if (undoGo && show() && undoGo.showId === show().id) {
    html += '<button type="button" class="undo-go-btn" data-action="undo-go" ' +
      'aria-label="Undo GO for cue ' + esc(undoGo.cueNumber) + ", " + esc(undoGo.cueTitle) + '" ' +
      'title="Undo the last GO (Enter or Ctrl/⌘+Z in Show view)">' + icon("undo") + ' Undo GO' +
      '<span class="undo-hint">⏎ Enter · cue ' + esc(undoGo.cueNumber) + "</span></button>";
  }
  html += "</div>";
  html += '<div class="go-row">' +
    '<button type="button" class="go" data-action="go"' + (goDisabled ? " disabled" : "") +
    ' aria-label="' + esc(finished ? "End of cues" : "GO — " + goSub.replace(/<[^>]+>/g, "")) + '">' +
    '<span class="go-word">' + goWord + '</span><span class="go-sub">' + goSub + "</span></button>" +
    '<button type="button" class="stop" data-action="panic" aria-label="Stop all sounds now (Backspace)"' +
    (audioActive() ? "" : " disabled") + '>' +
    '<span class="stop-word">' + icon("stop") + ' STOP</span>' +
    '<span class="go-sub">⌫ Backspace</span></button></div>';
  html += "</div></div>";
  return html;
}

function renderBoard() {
  var html = "";
  if (!state.sounds.length) {
    html += '<div class="empty"><b>No sounds yet</b>' +
      '<p>Add audio files and they become tiles here — tap to play, tap again to stop.</p>' +
      (state.locked ? '<p class="small">The show is locked, so adding sounds is off.</p>'
        : '<button type="button" class="pill accent" data-action="open-add">Add sounds</button>') +
      "</div>";
    return html;
  }
  html += '<div class="board-tools">';
  if (state.pages.length) {
    html += '<div class="row" role="group" aria-label="Soundboard pages">';
    var pageTabs = [{ id: "all", name: "All sounds" }]
      .concat(state.pages).concat([{ id: "unfiled", name: "No page" }]);
    pageTabs.forEach(function (p) {
      html += '<button type="button" class="pill' + (selectedPage === p.id ? " standby" : "") +
        '" data-action="page-tab" data-id="' + esc(p.id) + '" aria-pressed="' +
        (selectedPage === p.id) + '">' + esc(p.name) + "</button>";
    });
    html += "</div>";
  }
  html += renderSoundSearch() + "</div>";
  var boardSounds = state.sounds.filter(function (s) {
    var onPage = selectedPage === "all" ? true
      : selectedPage === "unfiled" ? !s.pageId : s.pageId === selectedPage;
    return onPage && soundMatches(s);
  });
  if (!boardSounds.length) {
    html += '<div class="empty"><b>' +
      (soundSearch ? "No sounds match “" + esc(soundSearch) + "”" : "Nothing on this page") +
      "</b><p>" + (soundSearch
        ? "Try a shorter search, or clear it to see every sound."
        : "Move sounds onto pages in Setup → Sounds & pages.") + "</p>" +
      (soundSearch
        ? '<button type="button" class="pill standby" data-action="clear-sound-search">Clear search</button>'
        : '<button type="button" class="pill standby" data-action="page-tab" data-id="all">Show all sounds</button>') +
      "</div>";
    return html;
  }
  html += '<div class="tiles">';
  boardSounds.forEach(function (sound) {
    var key = "sound:" + sound.id;
    var playing = instances.has(key);
    html += '<div class="tile-wrap"><button type="button" class="tile' +
      (playing ? " playing" : "") + '" data-action="tile" data-id="' + esc(sound.id) +
      '" aria-label="' + esc((playing ? "Stop " : "Play ") + sound.title) + '">';
    html += '<span class="play-glyph">' + icon(playing ? "stop" : "play") + "</span>";
    if (sound.hotkey) html += '<kbd class="hotkey mono">' + esc(sound.hotkey) + "</kbd>";
    html += '<span class="tile-title">' + esc(sound.title) + "</span>";
    html += '<span class="tile-meta mono">' + esc(soundMeta(sound)) +
      " · level " + Math.round(sound.volume * 100) + "%" +
      (playing ? " · PLAYING" : "") + "</span>";
    if (missingLocal.has(sound.id)) {
      html += '<span class="missing">File missing — re-link it in its options</span>';
    }
    if (playing) html += '<span class="progress"><span data-progress="' + esc(key) + '" style="width:0%"></span></span>';
    html += "</button>";
    html += '<button type="button" class="cog" data-action="sound-options" data-id="' +
      esc(sound.id) + '" aria-label="Options for ' + esc(sound.title) + '" title="Sound options">' + icon("sliders") + '</button>';
    html += "</div>";
  });
  return html + "</div>";
}

function renderSetup() {
  var html = '<div class="row" role="group" aria-label="Setup sections" style="padding-bottom:0.75rem">';
  [["cues", "Cue list"], ["sounds", "Sounds & pages"], ["shows", "Shows & files"]]
    .forEach(function (t) {
      html += '<button type="button" class="pill' + (setupTab === t[0] ? " standby" : "") +
        '" data-action="setup-tab" data-id="' + t[0] + '" aria-pressed="' +
        (setupTab === t[0]) + '">' + t[1] + "</button>";
    });
  html += '<span class="grow"></span>' +
    '<button type="button" class="pill" data-action="undo"' + (undoStack.length ? "" : " disabled") + ">" + icon("undo") + " Undo</button>" +
    '<button type="button" class="pill" data-action="redo"' + (redoStack.length ? "" : " disabled") + ">" + icon("redo") + " Redo</button></div>";

  if (setupTab === "cues") {
    if (!show()) {
      html += '<div class="card"><h2>Create your first show</h2>' +
        '<label class="field">Show name<input type="text" id="new-show-name" placeholder="Follies 2026"></label>' +
        '<button type="button" class="pill accent" data-action="create-show">Create show</button></div>';
      return html;
    }
    html += '<div class="card"><div class="row add-cue-head"><div class="grow">' +
      "<h2>Add a cue</h2>" +
      '<p class="small dim" style="margin:0">Cues run top to bottom. ' +
      "Pick audio from the board, or add a file from this computer and " +
      "cue it in the same step. MP4/MOV files play their audio track only.</p></div>" +
      '<span class="row">' +
      '<button type="button" class="pill" data-action="check-show" ' +
      'aria-expanded="' + showCheckOpen + '">' + icon("check") + ' Check show</button>' +
      '<button type="button" class="pill" data-action="renumber" ' +
      'title="Renumber cues 1, 2, 3 in list order"' +
      (cues().length < 2 ? " disabled" : "") + '>Renumber 1, 2, 3…</button></span></div>' +
      renderShowCheck();
    html += '<div class="row add-cue-row">' +
      '<label class="field grow" style="margin:0">From the soundboard' +
      '<select id="new-cue-sound" aria-label="Sound for new cue"' +
      (state.sounds.length ? "" : " disabled") + ">" +
      (state.sounds.length ? "" : '<option value="">No sounds on the board yet</option>') +
      state.sounds.map(function (s) {
        return '<option value="' + esc(s.id) + '">' + esc(s.title) + "</option>";
      }).join("") + "</select></label>" +
      '<button type="button" class="pill accent" data-action="add-audio-cue"' +
      (state.sounds.length ? "" : " disabled") + ">+ Add audio cue</button>" +
      '<label class="pill standby" style="display:inline-flex"> ' + icon("upload") + ' Add file &amp; cue' +
      '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.caf,.mp4,.m4v,.mov" ' +
      'data-action-change="add-file-cue" style="display:none" ' +
      'aria-label="Choose an audio file to add as a cue"></label></div>';
    html += '<p class="small" style="font-weight:900;margin:1rem 0 0.5rem">Or add a control cue</p>' +
      '<div class="control-cues">';
    [["wait", "Wait", "Pause for a set time"],
     ["manual", "Manual hold", "Stop here until GO"],
     ["fade", "Fade", "Turn audio up or down"],
     ["stop", "Stop", "Stop a cue or everything"],
     ["pause", "Pause", "Pause or resume a cue"]].forEach(function (o) {
      html += '<button type="button" class="control-cue" data-action="add-cue" ' +
        'data-id="' + o[0] + '" aria-label="Add ' + o[1] + " cue — " + o[2] + '">' +
        "<b>" + kindGlyph(o[0]) + " " + o[1] + "</b>" +
        '<span class="small dim">' + o[2] + "</span></button>";
    });
    html += "</div></div>";
    var list = cues();
    if (!list.length) {
      html += '<div class="empty"><b>No cues yet</b><p>Add sounds with the + button, then add sound cues here.</p></div>';
    } else {
      html += '<ol class="cues">' + list.map(function (cue, i) {
        return renderCueRow(cue, i, "setup");
      }).join("") + "</ol>";
    }
    var cue = list.find(function (c) { return c.id === selectedCueId; });
    if (cue) html += renderCueInspector(cue);
    else if (list.length) html += '<p class="small dim">Select a cue to edit its number, level, target, and follow behavior.</p>';
    return html;
  }

  if (setupTab === "sounds") {
    html += '<div class="grid2"><div><div class="row"><h2 class="grow">Sound library <span class="mono small dim">(' +
      state.sounds.length + ')</span></h2>' +
      '<button type="button" class="pill accent" data-action="open-add">+ Add sounds</button></div>' +
      renderSoundSearch();
    var librarySounds = state.sounds.filter(soundMatches);
    if (!state.sounds.length) {
      html += '<div class="empty"><b>No sounds yet</b><p>Add audio files — they copy into the sounds folder at any size, no upload cap.</p>' +
        '<button type="button" class="pill accent" data-action="open-add">Add sounds</button></div>';
    } else if (!librarySounds.length) {
      html += '<div class="empty"><b>No sounds match “' + esc(soundSearch) + '”</b>' +
        '<p>Try a shorter search, or clear it to see every sound.</p>' +
        '<button type="button" class="pill standby" data-action="clear-sound-search">Clear search</button></div>';
    } else {
      html += '<ul class="plain">';
      librarySounds.forEach(function (sound) {
        var index = state.sounds.indexOf(sound);
        var playing = instances.has("sound:" + sound.id);
        html += '<li class="sound-row">' +
          '<button type="button" class="icon-btn" data-action="tile" data-id="' + esc(sound.id) +
          '" aria-label="' + esc((playing ? "Stop " : "Preview ") + sound.title) + '">' +
          icon(playing ? "stop" : "play") + "</button>" +
          '<span class="grow"><b>' + esc(sound.title) + '</b><span class="mono small dim" style="display:block">' +
          esc(soundMeta(sound)) + " · level " + Math.round(sound.volume * 100) + "% · " +
          esc((state.pages.find(function (p) { return p.id === sound.pageId; }) || {}).name || "No page") +
          (sound.hotkey ? " · key " + esc(sound.hotkey) : "") +
          (sound.note ? " · has note" : "") +
          (missingLocal.has(sound.id) ? " · NOT ON THIS DEVICE" : "") + "</span></span>" +
          '<button type="button" class="icon-btn" data-action="sound-up" data-id="' + esc(sound.id) + '" aria-label="Move ' + esc(sound.title) + ' earlier"' + (index === 0 ? " disabled" : "") + ">" + icon("chevronUp") + "</button>" +
          '<button type="button" class="icon-btn" data-action="sound-down" data-id="' + esc(sound.id) + '" aria-label="Move ' + esc(sound.title) + ' later"' + (index === state.sounds.length - 1 ? " disabled" : "") + ">" + icon("chevron") + "</button>" +
          '<button type="button" class="pill" data-action="sound-add-cue" data-id="' + esc(sound.id) + '">+ Cue</button>' +
          '<button type="button" class="icon-btn" data-action="sound-options" data-id="' + esc(sound.id) +
          '" aria-label="Options for ' + esc(sound.title) + '">' + icon("sliders") + '</button></li>';
      });
      html += "</ul>";
    }
    html += '</div><div class="card"><h2>Soundboard pages</h2>' +
      '<p class="small dim">Group tiles into pages — one per skit, act, or event.</p><ul class="plain">';
    state.pages.forEach(function (page) {
      if (renameTarget && renameTarget.kind === "page" &&
          renameTarget.id === page.id) {
        html += '<li class="sound-row"><form class="row grow" data-form="rename-page" data-id="' +
          esc(page.id) + '">' +
          '<input type="text" id="rename-input" class="text grow" maxlength="60" ' +
          'aria-label="New name for page ' + esc(page.name) + '" value="' +
          esc(page.name) + '">' +
          '<button type="submit" class="pill accent">Save</button>' +
          '<button type="button" class="pill" data-action="cancel-rename">Cancel</button>' +
          "</form></li>";
        return;
      }
      html += '<li class="sound-row"><span class="grow"><b>' + esc(page.name) +
        '</b> <span class="mono small dim">' +
        state.sounds.filter(function (s) { return s.pageId === page.id; }).length +
        ' sounds</span></span>' +
        '<button type="button" class="pill" data-action="rename-page" data-id="' + esc(page.id) + '">Rename</button>' +
        '<button type="button" class="pill" data-action="delete-page" data-id="' + esc(page.id) + '">' +
        (confirmAction === "delete-page:" + page.id ? "Delete page?" : "Delete") + "</button></li>";
    });
    html += '</ul><label class="field">New page<input type="text" id="new-page-name" placeholder="Act 1"></label>' +
      '<button type="button" class="pill accent" data-action="create-page">Add page</button></div></div>';
    return html;
  }

  // shows tab
  html += '<div class="card"><h2>Shows</h2>' +
    '<p class="small dim">One cue list per event. Use the Shows tab in the top ' +
    "corner to switch, create, or delete shows from anywhere.</p>" +
    '<ul class="plain">';
  state.shows.forEach(function (s) {
    if (renameTarget && renameTarget.kind === "show" &&
        renameTarget.id === s.id) {
      html += '<li class="sound-row"><form class="row grow" data-form="rename-show" data-id="' +
        esc(s.id) + '">' +
        '<input type="text" id="rename-input" class="text grow" maxlength="80" ' +
        'aria-label="New name for show ' + esc(s.name) + '" value="' +
        esc(s.name) + '">' +
        '<button type="submit" class="pill accent">Save</button>' +
        '<button type="button" class="pill" data-action="cancel-rename">Cancel</button>' +
        "</form></li>";
      return;
    }
    html += '<li class="sound-row"><span class="grow"><b>' + esc(s.name) + "</b>" +
      (s.projectFile ? ' <span class="mono small dim">cue-lists/' + esc(s.projectFile) + "</span>" : "") +
      ' <span class="mono small dim">' +
      state.cues.filter(function (c) { return c.showId === s.id; }).length + ' cues</span></span>' +
      '<button type="button" class="pill" data-action="open-show" data-id="' + esc(s.id) + '">Open</button>' +
      '<button type="button" class="pill" data-action="rename-show" data-id="' + esc(s.id) + '">Rename</button>' +
      '<button type="button" class="pill" data-action="duplicate-show" data-id="' + esc(s.id) + '">Duplicate</button>' +
      '<button type="button" class="pill" data-action="delete-show" data-id="' + esc(s.id) + '">' +
      (confirmAction === "delete-show:" + s.id ? "Delete show?" : "Delete") + "</button></li>";
  });
  html += '</ul><label class="field">New show<input type="text" id="new-show-name" placeholder="Spring play"></label>' +
    '<button type="button" class="pill accent" data-action="create-show">Create show</button></div>';
  html += '<div class="card"><h2>Show files</h2>' +
    '<p class="small dim">Export packs the current show into one .cueboard.json file. ' +
    "Sounds travel as references (re-link device files on a new device), " +
    "so big files never bloat the export.</p>" +
    '<div class="row"><button type="button" class="pill accent" data-action="export-show">' + icon("download") + ' Export ' +
    esc(show() ? "“" + show().name + "”" : "show") + "</button>" +
    '<label class="pill" style="display:inline-flex"> ' + icon("upload") + ' Import show file' +
    '<input type="file" accept=".json,application/json" data-action-change="import-show" class="hidden" style="display:none" aria-label="Import show file"></label></div></div>';
  return html;
}

// Unsaved inspector edits are drafted on this device, so closing
// the tab mid-edit does not lose them.
function cueDraftKey(cueId) {
  return "live-cue-board-cue-draft-" + cueId;
}
function readCueDraft(cueId) {
  try {
    var raw = localStorage.getItem(cueDraftKey(cueId));
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function clearCueDraft(cueId) {
  try { localStorage.removeItem(cueDraftKey(cueId)); } catch (e) {}
}

// One fade control: big slider, quick chips, exact seconds.
// The slider covers the useful 0-15s in quarter-second steps so it
// is easy to land on a value; typing covers anything longer.
function fadeRow(id, label, hint, value, chipSecs) {
  var chips = (chipSecs || [0, 0.5, 1, 2, 3, 5, 10]).map(function (sec) {
    return '<button type="button" class="fade-chip' +
      (value === sec ? " on" : "") + '" data-action="fade-chip" ' +
      'data-id="' + id + ":" + sec + '" aria-pressed="' +
      (value === sec) + '" aria-label="Set ' + label.toLowerCase() +
      " to " + sec + ' seconds">' + (sec === 0 ? "Off" : sec + "s") +
      "</button>";
  }).join("");
  return '<div class="fade-row"><div class="fade-row-head">' +
    '<span class="fade-row-label">' + label + "</span>" +
    '<span class="fade-value mono" data-fade-value="' + id + '">' +
    (value > 0 ? fmtSec(value) : "Off") + "</span></div>" +
    '<p class="small dim fade-hint">' + hint + "</p>" +
    '<div class="fade-row-controls">' +
    '<input type="range" min="0" max="15" step="0.25" value="' +
    Math.min(15, value) + '" data-action-input="' + id + '-slider" ' +
    'aria-label="' + label + ' slider" class="fade-slider">' +
    '<span class="fade-exact"><input type="text" inputmode="decimal" ' +
    'id="' + id + '" aria-label="' + label + ' in seconds" value="' +
    value + '"><span aria-hidden="true">s</span></span></div>' +
    '<div class="fade-chips" role="group" aria-label="' + label +
    ' quick set">' + chips + "</div></div>";
}

function renderCueInspector(cue) {
  var list = cues();
  var draft = readCueDraft(cue.id);
  var f = Object.assign({}, cue, draft || {});
  normalizeCue(f);
  var sound = soundById(f.soundId);
  var targetCue = list.find(function (c) { return c.id === f.targetCueId; });
  var what = f.kind === "sound"
    ? "plays “" + (sound ? sound.title : "—") + "”"
    : f.kind === "wait" ? "waits " + fmtSec(f.waitSec || 0)
    : f.kind === "manual" ? "holds here until GO"
    : f.kind === "fade"
      ? "fades cue " + (targetCue ? targetCue.number : "—") + " to " +
        Math.round(f.fadeToVolume * 100) + "% over " + fmtSec(f.fadeSec)
      : f.kind === "stop"
        ? (targetCue ? "stops cue " + targetCue.number : "stops everything")
        : "pauses/resumes cue " + (targetCue ? targetCue.number : "—");
  var summary = "Cue " + (f.number || "—") + " " + what + "." +
    (f.kind === "sound" && (f.fadeInSec > 0 || f.fadeOutSec > 0)
      ? " Fade in " + fmtSec(f.fadeInSec) +
        ", fade out " + fmtSec(f.fadeOutSec) + "." : "") +
    (f.kind === "sound" && f.crossfadeSec > 0
      ? " Crossfades into the next song over " +
        fmtSec(f.crossfadeSec) + "." : "") +
    (f.countdownEnabled
      ? " Countdown " + fmtSec(f.countdownSec) +
        (f.countdownAutoRun ? ", then auto-runs" : ", then waits for GO") + "."
      : "") +
    " " + (f.followMode === "manual" ? "Next cue waits for GO."
      : f.followMode === "continue" ? "Next cue fires right away."
      : f.followMode === "follow"
        ? (f.kind === "sound" && f.crossfadeSec > 0 && !f.loop
          ? "Next song starts " + fmtSec(f.crossfadeSec) +
            " before this finishes, so they crossfade."
          : "Next cue fires when this finishes.")
      : "Next cue fires after " + fmtSec(f.followWaitSec) + ".");

  var html = '<div class="card" style="margin-top:1rem" aria-label="Set up cue ' +
    esc(cue.number) + '"><h2>' + kindGlyph(cue.kind) + " Set up cue " +
    esc(cue.number) + " · " + kindLabel(cue.kind) +
    (draft ? ' <span class="mono small" style="color:var(--standby-ink)">● UNSAVED</span>' : "") +
    "</h2>";
  if (draft) {
    html += '<p class="small" style="background:var(--surface-2);border-radius:0.5rem;padding:0.5rem 0.75rem;font-weight:700;color:var(--standby-ink)">' +
      "Recovered unsaved edits from last time. Save to keep them.</p>";
  }
  html += '<p class="cue-summary" data-cue-summary>' +
    esc(summary) + "</p>";

  html += '<h3 class="inspector-step"><span>1</span> Name it</h3>';
  html += '<div class="row" style="align-items:flex-start">' +
    '<label class="field" style="width:6rem;margin:0">Number' +
    '<input type="text" id="cue-number" maxlength="12" aria-label="Cue number" value="' +
    esc(f.number) + '"></label>' +
    '<label class="field grow" style="margin:0">Name' +
    '<input type="text" id="cue-title" maxlength="120" aria-label="Cue name" value="' +
    esc(f.title) + '"></label></div>';
  html += '<label class="field">Note / line to listen for' +
    '<input type="text" id="cue-note" maxlength="300" aria-label="Cue note" ' +
    'placeholder="e.g. On “lights out”" value="' + esc(f.note) + '"></label>';

  html += '<h3 class="inspector-step"><span>2</span> What it does</h3>';
  if (f.kind === "sound") {
    html += '<label class="field">Sound<select id="cue-sound" aria-label="Sound for this cue">';
    html += '<option value="">No sound attached</option>';
    state.sounds.forEach(function (s) {
      html += '<option value="' + esc(s.id) + '"' +
        (s.id === f.soundId ? " selected" : "") + ">" + esc(s.title) +
        " (" + esc(soundMeta(s)) + ")</option>";
    });
    html += "</select></label>";
    html += '<label class="pill standby" style="display:inline-flex"> ' + icon("upload") + ' Add a file from this computer for this cue' +
      '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.caf,.mp4,.m4v,.mov" ' +
      'data-action-change="add-file-for-cue" data-id="' + esc(cue.id) +
      '" style="display:none" aria-label="Choose a file for this cue"></label>';
    var level = f.volume != null ? f.volume : sound ? sound.volume : 1;
    html += '<label class="small" style="display:block;margin-top:0.6rem">' +
      '<input type="checkbox" id="cue-use-sound-level" aria-label="Use the saved level"' +
      (f.volume == null ? " checked" : "") + "> Use the saved level" +
      (sound ? " (" + Math.round(sound.volume * 100) + "%)" : "") + "</label>";
    html += '<label class="field">Level <span class="mono" data-cue-level-label>' +
      Math.round(level * 100) + '%</span>' +
      '<input type="range" min="0" max="100" value="' + Math.round(level * 100) +
      '" id="cue-volume" data-action-input="cue-volume" aria-label="Cue level" style="width:100%"></label>';
    html += '<label class="small" style="display:block"><input type="checkbox" id="cue-loop" aria-label="Loop this cue"' +
      (f.loop ? " checked" : "") + "> Loop until stopped</label>";
    if (f.loop && f.followMode === "follow") {
      html += '<p class="small" style="font-weight:700;color:var(--standby-ink)">' +
        "A looping cue never finishes, so “when this finishes” will " +
        "never fire. Pick another option below.</p>";
    }
    // Fade editor: presets first, then one clear control per fade.
    html += '<div class="fade-editor"><div class="row">' +
      '<p style="font-weight:900;margin:0" class="grow">Fades</p>' +
      '<span class="small dim">Saves itself</span></div>' +
      '<div class="fade-presets" role="group" aria-label="Fade presets">' +
      [["none", "No fade"], ["gentle", "Gentle in + out"],
       ["crossfade", "Crossfade to next"], ["long", "Long crossfade"]]
        .map(function (o) {
          return '<button type="button" class="pill" ' +
            'data-action="fade-preset" data-id="' + o[0] + '">' +
            o[1] + "</button>";
        }).join("") + "</div>" +
      '<div class="fade-visual" aria-hidden="true">' +
      '<span class="fade-in-shape" data-fade-shape="in" style="width:' +
      Math.min(45, f.fadeInSec * 3) + '%"></span>' +
      '<span class="fade-mid"></span>' +
      '<span class="fade-out-shape" data-fade-shape="out" style="width:' +
      Math.min(45, Math.max(f.fadeOutSec, f.crossfadeSec || 0) * 3) +
      '%"></span>' +
      '<span class="fade-tag" data-fade-tag="in" style="left:0.5rem">IN ' +
      fmtSec(f.fadeInSec) + "</span>" +
      '<span class="fade-tag" data-fade-tag="out" style="right:0.5rem">' +
      ((f.crossfadeSec || 0) > 0 && f.fadeOutSec <= 0
        ? "CROSSFADE " + fmtSec(f.crossfadeSec)
        : "OUT " + fmtSec(f.fadeOutSec)) + "</span></div>" +
      fadeRow("cue-fade-in", "Fade in",
        "Starts soft when GO fires this cue.", f.fadeInSec) +
      fadeRow("cue-fade-out", "Fade out",
        "Fades so silence lands at the end of the sound.", f.fadeOutSec) +
      fadeRow("cue-crossfade", "Crossfade to next song",
        "This song fades out while the next one fades in.", f.crossfadeSec || 0);
    if (f.fadeOutSec > 0 && (f.crossfadeSec || 0) > 0) {
      html += '<p class="fade-note">Fade out and crossfade are both on. ' +
        "With auto-crossfade the crossfade wins; fade out only matters " +
        "if the next cue never fires.</p>";
    }
    if ((f.crossfadeSec || 0) > 0 && f.followMode === "manual" && !f.loop) {
      html += '<p class="fade-note">Crossfade is set, but the next cue ' +
        "waits for GO — so it crossfades when you press GO. Tap " +
        "“Crossfade to next” above to make it happen on its own.</p>";
    }
    if (f.loop && (f.crossfadeSec || 0) > 0) {
      html += '<p class="fade-note">Looping cue: crossfade happens when ' +
        "you fire the next sound cue. A loop never finishes, so it " +
        "cannot start the next cue by itself.</p>";
    }
    html += "</div>";
  }
  if (f.kind === "wait") {
    html += '<label class="field">Pause length (seconds)' +
      '<input type="text" inputmode="decimal" id="cue-wait" aria-label="Wait length in seconds" value="' +
      (f.waitSec || 1) + '"></label>';
  }
  if (f.kind === "manual") {
    html += '<p class="small dim">The show stops here. Nothing else fires ' +
      "until you press GO to clear the hold.</p>";
  }
  if (f.kind === "fade" || f.kind === "stop" || f.kind === "pause") {
    html += '<label class="field">Target audio cue<select id="cue-target" aria-label="Target audio cue">';
    html += '<option value="">' +
      (f.kind === "stop" ? "Everything playing" : "No target set") + "</option>";
    list.filter(function (c) { return c.id !== cue.id && c.kind === "sound"; })
      .forEach(function (c) {
        html += '<option value="' + esc(c.id) + '"' +
          (c.id === f.targetCueId ? " selected" : "") + ">Cue " +
          esc(c.number) + " — " + esc(c.title) + " (" + kindLabel(c.kind) +
          ")</option>";
      });
    html += "</select></label>";
    if (f.kind !== "stop" && !f.targetCueId) {
      html += '<p class="small" style="font-weight:700;color:var(--standby-ink)">' +
        "Pick a target cue, or this cue will have nothing to " +
        (f.kind === "fade" ? "fade" : "pause") + ".</p>";
    }
  }
  if (f.kind === "fade") {
    html += '<div class="fade-editor"><div class="row">' +
      '<p style="font-weight:900;margin:0" class="grow">Fade</p>' +
      '<span class="small dim">Saves itself</span></div>' +
      '<div class="fade-presets" role="group" aria-label="Fade presets">' +
      [["out", "Fade out"], ["half", "Fade to half"],
       ["up", "Fade up to full"]].map(function (o) {
          return '<button type="button" class="pill" ' +
            'data-action="fade-cue-preset" data-id="' + o[0] + '">' +
            o[1] + "</button>";
        }).join("") + "</div>" +
      fadeRow("cue-fade-sec", "Fade time",
        "How long the fade takes.", f.fadeSec, [0.5, 1, 2, 3, 5, 10]) +
      '<label class="field">Fade to <span class="mono" data-slider-label="cue-fade-to">' +
      Math.round(f.fadeToVolume * 100) + '%</span>' +
      '<input type="range" min="0" max="100" step="5" value="' +
      Math.round(f.fadeToVolume * 100) + '" id="cue-fade-to" ' +
      'data-action-input="cue-fade-to" aria-label="Fade to level" ' +
      'class="fade-slider"></label></div>';
  }

  html += '<h3 class="inspector-step"><span>3</span> Automation — what happens next</h3>' +
    '<p class="small dim" style="margin:0">Plain-language automation, no code ' +
    "and no MIDI. Pick a recipe, then adjust the details.</p>" +
    '<div class="row" style="margin-top:0.5rem">' +
    '<button type="button" class="pill" data-action="cue-preset" data-id="manual">Manual only</button>' +
    '<button type="button" class="pill" data-action="cue-preset" data-id="follow">Next when this ends</button>' +
    '<button type="button" class="pill" data-action="cue-preset" data-id="crossfade">Crossfade to next song</button>' +
    '<button type="button" class="pill" data-action="cue-preset" data-id="continue">Next right away</button>' +
    '<button type="button" class="pill" data-action="cue-preset" data-id="countdown">Countdown, then auto-run</button></div>';
  html += '<label class="field">After this cue, the next cue…' +
    '<select id="cue-follow" aria-label="What happens to the next cue">' +
    [["manual", "I press GO — next cue waits for GO"],
     ["continue", "Right away — next cue fires now"],
     ["follow", "When this finishes — next cue fires at the end"],
     ["wait", "After a pause — next cue after a timed pause"]]
      .map(function (o) {
        return '<option value="' + o[0] + '"' +
          (f.followMode === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></label>";
  if (f.followMode === "wait") {
    html += '<label class="field">Pause before next cue (seconds)' +
      '<input type="text" inputmode="decimal" id="cue-follow-wait" ' +
      'aria-label="Pause before next cue in seconds" value="' +
      f.followWaitSec + '"></label>';
  }
  html += '<div class="countdown-editor">' +
    '<label class="small" style="font-weight:900">' +
    '<input type="checkbox" id="cue-countdown-enabled" ' +
    'aria-label="Use a countdown for this cue"' +
    (f.countdownEnabled ? " checked" : "") +
    "> Countdown for this cue (optional)</label>" +
    '<p class="small dim" style="margin:0.25rem 0 0">Off by default. When on, ' +
    "the countdown starts when this cue becomes next/standby and shows " +
    "when it should run.</p>";
  if (f.countdownEnabled) {
    html += '<label class="field">Countdown length (seconds)' +
      '<input type="text" inputmode="decimal" id="cue-countdown-sec" ' +
      'aria-label="Countdown length in seconds" value="' +
      f.countdownSec + '"></label>' +
      '<label class="small" style="display:block">' +
      '<input type="checkbox" id="cue-countdown-auto" ' +
      'aria-label="Auto-run this cue when its countdown reaches zero"' +
      (f.countdownAutoRun ? " checked" : "") + "> Auto-run at zero</label>" +
      '<p class="small dim">' + (f.countdownAutoRun
        ? "At zero this cue fires by itself. GO can still fire it early."
        : "At zero it shows DUE and waits. You still press GO.") + "</p>";
  }
  html += "</div>";

  html += '<div class="inspector-foot">' +
    '<span class="small dim" data-cue-save-state role="status">' +
    (draft ? "● Unsaved — finish typing and it saves itself"
           : icon("check") + " Saved — edits save themselves") + "</span>" +
    '<span class="grow"></span>' +
    (draft
      ? '<button type="button" class="pill" data-action="discard-cue-draft" data-id="' +
        esc(cue.id) + '">Discard edits</button>'
      : "") +
    '<button type="button" class="pill" data-action="delete-cue" data-id="' +
    esc(cue.id) + '">' +
    (confirmAction === "delete-cue:" + cue.id ? "Delete cue?" : "Delete cue") +
    "</button></div>";
  return html + "</div>";
}

function renderSettings() {
  var s = state.settings;
  var counts = offlineCounts();
  var localSounds = state.sounds.filter(function (x) { return x.sourceType === "local"; });
  var localBytes = localSounds.reduce(function (sum, x) { return sum + (x.fileSize || 0); }, 0);
  var folderSounds = state.sounds.filter(function (x) {
    return x.sourceType === "file" || x.sourceType === "project";
  });
  var folderBytes = folderSounds.reduce(function (sum, x) { return sum + (x.fileSize || 0); }, 0);
  function slider(label, action, value, min, max) {
    return '<label class="field">' + label + ' <span class="mono" data-slider-label="' + action + '">' +
      Math.round(value * 100) + '%</span><input type="range" min="' + min + '" max="' + max +
      '" step="5" value="' + Math.round(value * 100) + '" data-action-input="' + action +
      '" aria-label="' + label + '" style="width:100%"></label>';
  }
  function check(label, action, checked) {
    return '<label class="small" style="display:block;margin:0.5rem 0"><input type="checkbox" data-action-change="' +
      action + '"' + (checked ? " checked" : "") + "> " + label + "</label>";
  }
  var html = '<div style="max-width:48rem;margin:0 auto">';
  html += '<p class="small dim">Audio and settings save as real files in this app folder. ' +
    "Starting defaults live in <span class=\"mono\">settings/settings.js</span>; colors in " +
    "<span class=\"mono\">theme/theme.css</span>.</p>";

  html += '<div class="card"><h2>File storage</h2>';
  if (!folderStatus.supported) {
    html += '<p class="small dim">This browser cannot write to a folder, so audio and ' +
      "settings are kept in browser storage here. Open this app in Chrome and choose " +
      "the app folder to store them as files: audio in <span class=\"mono\">sounds/</span>, " +
      "settings in <span class=\"mono\">settings/app-state.js</span>.</p>";
  } else if (folderSyncing) {
    html += '<p class="mono small dim" role="status">' + icon("folder") + ' Connecting app folder…</p>';
  } else if (folderReady()) {
    html += '<p class="mono small dim"><span class="status-dot" aria-hidden="true">●</span> Saving to folder: ' +
      esc(folderStatus.name || "app folder") +
      (folderStatus.pendingSave ? " · saving…" : " · saved") + "</p>" +
      '<p class="small dim">Audio files: <span class="mono">sounds/</span> · ' +
      "Settings, shows, cues, notes, and log: <span class=\"mono\">settings/app-state.js</span> " +
      "(plus <span class=\"mono\">settings/app-state.json</span>). Copy the whole " +
      "folder to back up or move to another computer.</p>" +
      '<div class="row"><button type="button" class="pill" data-action="choose-folder">Choose different folder</button>' +
      '<button type="button" class="pill" data-action="disconnect-folder">Disconnect folder</button></div>';
  } else {
    html += '<p class="small dim">Choose the <b>live-cue-board</b> folder (the one with ' +
      "<span class=\"mono\">index.html</span> in it) so the app can save audio into " +
      "<span class=\"mono\">sounds/</span> and settings into " +
      "<span class=\"mono\">settings/app-state.js</span> on disk. Chrome asks for " +
      "access once; until then, changes are only mirrored in browser storage" +
      (localSounds.length
        ? ", and " + localSounds.length + " sound(s) in browser storage will be copied into sounds/ when you connect"
        : "") + ".</p>" +
      '<div class="row"><button type="button" class="pill accent" data-action="connect-folder">' +
      (folderStatus.name ? "Reconnect app folder" : "Choose app folder") + "</button>" +
      (folderStatus.name
        ? '<button type="button" class="pill" data-action="choose-folder">Choose different folder</button>'
        : "") + "</div>";
  }
  if (folderSyncError || folderStatus.error) {
    html += '<p class="error" role="alert">' +
      esc(folderSyncError || folderStatus.error) + "</p>";
  }
  html += "</div>";

  html += '<div class="card"><h2>Appearance</h2><div class="row"><span class="small"><b>Theme</b></span>' +
    ["dark", "light"].map(function (t) {
      return '<button type="button" class="pill' + (s.theme === t ? " standby" : "") +
        '" data-action="set-theme" data-id="' + t + '" aria-pressed="' + (s.theme === t) + '">' +
        icon(t === "dark" ? "moon" : "sun") + (t === "dark" ? " Dark" : " Light") + "</button>";
    }).join("") + "</div>";
  html += '<div class="row" style="margin-top:0.6rem"><span class="small"><b>Layout</b></span>' +
    [["auto", "Auto"], ["desktop", "Computer"], ["mobile", "Mobile"]].map(function (o) {
      return '<button type="button" class="pill' + (s.layoutMode === o[0] ? " standby" : "") +
        '" data-action="set-layout" data-id="' + o[0] + '" aria-pressed="' + (s.layoutMode === o[0]) + '">' + o[1] + "</button>";
    }).join("") + "</div>";
  html += '<label class="field">Open the app on<select data-action-change="default-view">' +
    [["show", "Show"], ["board", "Soundboard"], ["setup", "Setup"]].map(function (o) {
      return '<option value="' + o[0] + '"' + (s.defaultView === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("") + "</select></label>";
  html += slider("Font size", "font-scale", s.fontScale, 80, 140);
  html += slider("App size", "app-zoom", s.appZoom, 50, 150);
  html += '<button type="button" class="pill" data-action="reset-sizes">Reset sizes to 100%</button>';
  html += "</div>";

  html += '<div class="card"><h2>Audio levels</h2>';
  html += slider("Master volume", "master-volume", s.masterVolume, 0, 100);
  html += slider("Level for newly added sounds", "default-sound-volume", s.defaultSoundVolume, 0, 100);
  html += check("New sound cues use the sound's saved level", "default-cue-use-sound", s.defaultCueUseSoundLevel);
  if (!s.defaultCueUseSoundLevel) {
    html += slider("Level for new sound cues", "default-cue-volume", s.defaultCueVolume, 0, 100);
  }
  html += "</div>";

  html += '<div class="card"><h2>Sound storage &amp; offline</h2>' +
    '<p class="mono small dim">' + (offlineReady ? "● Offline ready" : online ? "○ Online — offline cache not ready yet" : "○ Offline") +
    (state.sounds.length ? " · " + counts.ready + "/" + counts.total + " sounds play offline" +
      (counts.github ? " · " + counts.github + " linked, not preloaded" : "") : "") + "</p>" +
    '<p class="small dim">Files you pick are copied into <span class="mono">sounds/</span> ' +
    "in the app folder and play from there at any size — never uploaded, no 25 MB cap." +
    (folderStatus.supported && !folderReady()
      ? " Connect the app folder above before adding audio."
      : "") + "</p>" +
    (folderSounds.length
      ? '<p class="mono small dim">In sounds folder: ' + folderSounds.length + " sounds · " + fmtFileSize(folderBytes) + "</p>"
      : "") +
    (localSounds.length
      ? '<p class="mono small dim">Still in browser storage: ' + localSounds.length + " sounds · " + fmtFileSize(localBytes) +
        (storageInfo ? " · " + fmtFileSize(storageInfo.available) + " of browser storage free" : "") + "</p>"
      : "") +
    '<div class="row"><button type="button" class="pill" data-action="rescan">' + icon("refresh") + ' Rescan project files</button>' +
    (installPrompt ? '<button type="button" class="pill accent" data-action="install">Install app</button>' : "") +
    "</div>" +
    check("Preload uploaded/linked sounds into memory for offline use",
      "preload-sounds", s.preloadSounds !== false) + "</div>";

  html += '<div class="card"><h2>Keyboard shortcuts</h2>' +
    check("Spacebar fires GO in Show view", "space-go", s.spaceGo) +
    '<ul class="mono small dim"><li>SPACE — GO (fire standby cue)</li>' +
    "<li>⏎ ENTER — undo last GO (Show view)</li>" +
    "<li>⌫ BACKSPACE — panic stop all sounds</li><li>ESC — panic stop all sounds</li>" +
    "<li>↑ / ↓ — move standby (unlocked only)</li>" +
    "<li>Ctrl/⌘+Z — undo last GO in Show · undo cue edit elsewhere · Shift for redo</li>" +
    "<li>Tile keys — set per sound in its options</li></ul></div>";

  html += '<div class="card"><h2>Show mode &amp; lock</h2>' +
    check("Lock automatically when I open Show view", "auto-lock", s.autoLockOnShow) +
    check("Keep the standby cue scrolled into view", "auto-scroll", s.autoScrollStandby) +
    check("Ask before deleting a cue", "confirm-delete", s.confirmDeleteCue) +
    (state.locked ? "" : '<button type="button" class="pill standby" data-action="lock-now">' + icon("lock") + ' Lock show now</button>') +
    "</div>";

  html += '<div class="card"><h2>Standalone app</h2>' +
    '<p class="small dim">This same app as a folder of files — no install, ' +
    "no internet needed. Unzip it, open <span class=\"mono\">index.html</span> " +
    "in Chrome, then Choose app folder in Settings so audio and settings " +
    "save as files. Settings, shows, cues, and notes live in " +
    "<span class=\"mono\">settings/app-state.js</span>; audio lives in " +
    "<span class=\"mono\">sounds/</span>.</p>" +
    '<button type="button" class="pill accent" data-action="download-zip">' + icon("download") + ' Download live-cue-board.zip</button></div>';
  html += '<div class="card"><h2>Changelog</h2>' +
    '<p class="mono small dim">Live Cue Board ' + esc(APP_VERSION) + "</p>" +
    CHANGELOG.map(function (entry) {
      return '<h3 class="mono" style="margin:0.75rem 0 0.25rem">' +
        esc(entry.version) + '</h3><ul class="small" style="margin:0">' +
        entry.notes.map(function (note) {
          return "<li>" + esc(note) + "</li>";
        }).join("") + "</ul>";
    }).join("") + "</div>";
  return html + "</div>";
}

function pageOptions(selected) {
  var html = '<option value="">No page</option>';
  state.pages.forEach(function (p) {
    html += '<option value="' + esc(p.id) + '"' + (p.id === selected ? " selected" : "") +
      ">" + esc(p.name) + "</option>";
  });
  return html;
}
function renderAddDialog() {
  var defaultPage = typeof selectedPage === "string" && selectedPage !== "all" && selectedPage !== "unfiled"
    ? selectedPage : "";
  var html = '<div class="overlay" data-action="close-dialog"><div class="dialog" role="dialog" aria-modal="true" aria-label="Add audio">';
  html += '<div class="row"><h2 class="grow">' + icon("upload") + ' Add audio</h2>' +
    '<button type="button" class="icon-btn" data-action="close-dialog" aria-label="Close add audio">' + icon("x") + '</button></div>';
  html += '<label class="field">Put them on page<select id="add-page">' + pageOptions(defaultPage) + "</select></label>";
  html += "<h3>From this device</h3>" +
    '<p class="small dim">Audio (MP3, WAV, M4A, OGG), any size. MP4/MOV/WebM files work too — ' +
    "only their audio track plays. " +
    (folderReady()
      ? "Files are copied into <span class=\"mono\">sounds/</span> in the app folder — no upload, no 25 MB cap, works offline."
      : folderStatus.supported
        ? "Choose the app folder first so files are copied into <span class=\"mono\">sounds/</span> on disk, not browser storage."
        : "This browser has no folder picker, so files are kept in browser storage here. Open the app in Chrome to store them in <span class=\"mono\">sounds/</span>.") +
    "</p>";
  if (folderBlocked()) {
    html += '<div class="row"><button type="button" class="pill standby" data-action="connect-folder">' +
      (folderSyncing ? "Connecting folder…" : folderStatus.name ? "Reconnect app folder" : "Choose app folder") +
      "</button></div>";
    if (folderSyncError) {
      html += '<p class="error" role="alert">' + esc(folderSyncError) + "</p>";
    }
  }
  html += '<div class="dropzone" id="dropzone"><p class="small dim">' + icon("upload") + ' Drag audio files here, or</p>' +
    '<label class="pill accent" style="display:inline-block' +
    (folderBlocked() ? ";opacity:0.45" : "") + '">Choose audio files' +
    '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.mp4,.m4v,.mov" multiple data-action-change="add-local-files" style="display:none" aria-label="Choose audio files from this device"' +
    (folderBlocked() ? " disabled" : "") + "></label></div>";
  if (busy) html += '<p class="busy-line" aria-live="polite">' + esc(busy) + "</p>";
  dialogErrors.forEach(function (err) {
    html += '<p class="error" role="alert">' + esc(err) + "</p>";
  });
  html += '<div style="border-top:1px solid var(--border);margin-top:1rem;padding-top:0.75rem">' +
    '<label class="pill" style="display:inline-flex"> ' + icon("upload") + ' Import show file' +
    '<input type="file" accept=".json,application/json" data-action-change="import-show" style="display:none" aria-label="Import show file"></label>' +
    '<p class="small dim">Or load a whole show from a .cueboard.json file.</p></div>';
  return html + "</div></div>";
}

function renderOptionsDialog(sound) {
  var html = '<div class="overlay" data-action="close-dialog"><div class="dialog" role="dialog" aria-modal="true" aria-label="Options for ' + esc(sound.title) + '">';
  html += '<div class="row"><h2 class="grow">' + icon("sliders") + " " + esc(sound.title) + "</h2>" +
    '<button type="button" class="icon-btn" data-action="close-dialog" aria-label="Close sound options">' + icon("x") + '</button></div>';
  html += '<label class="field">Name<input type="text" id="opt-title" maxlength="120" value="' + esc(sound.title) + '"></label>';
  html += '<label class="field">Note<textarea id="opt-note" rows="3" maxlength="500" ' +
    'aria-label="Note for ' + esc(sound.title) + '" ' +
    'placeholder="Level, source, playback warning…">' + esc(sound.note) +
    "</textarea></label>";
  html += '<label class="field">Volume <span class="mono" data-slider-label="opt-volume">' +
    Math.round(sound.volume * 100) + '%</span><input type="range" min="0" max="100" value="' +
    Math.round(sound.volume * 100) + '" id="opt-volume" data-action-input="opt-volume" style="width:100%"></label>';
  html += '<div class="row"><span class="small"><b>Trigger key</b></span>' +
    (sound.hotkey ? '<kbd class="key">' + esc(sound.hotkey) + "</kbd>"
      : '<span class="small dim">none assigned</span>') +
    '<button type="button" class="pill' + (capturingHotkeyFor === sound.id ? " standby" : "") +
    '" data-action="capture-hotkey" data-id="' + esc(sound.id) + '">' +
    (capturingHotkeyFor === sound.id ? "Press a key… (Esc cancels)" : sound.hotkey ? "Change key" : "Set key") + "</button>" +
    (sound.hotkey ? '<button type="button" class="pill" data-action="clear-hotkey" data-id="' + esc(sound.id) + '">Clear</button>' : "") +
    "</div>" +
    '<p class="small dim">Pressing the key plays or stops this tile. Spacebar (GO) and Backspace (Stop) are reserved.</p>';
  html += '<label class="field">Soundboard page<select id="opt-page">' + pageOptions(sound.pageId) + "</select></label>";
  html += '<p class="small dim"><b style="color:var(--text)">Source:</b> ' + sourceLabel(sound) +
    " · " + esc((sound.sourceType === "file" || sound.sourceType === "project")
      ? "sounds/" + soundFilePath(sound) : sound.fileName) +
    (sound.fileSize != null ? " · " + fmtFileSize(sound.fileSize) : "") +
    (sound.durationSec != null ? " · " + fmtDuration(sound.durationSec) : "") + "</p>";
  if (missingLocal.has(sound.id)) {
    html += '<p class="error" role="alert">This file is not in the sounds folder yet. Re-link it below to copy it in.</p>';
  }
  if (folderBlocked()) {
    html += '<div class="row"><button type="button" class="pill standby" data-action="connect-folder">' +
      (folderSyncing ? "Connecting folder…" : folderStatus.name ? "Reconnect app folder" : "Choose app folder") +
      "</button></div>";
  }
  html += '<div class="row"><label class="pill" style="display:inline-block' +
    (folderBlocked() ? ";opacity:0.45" : "") + '">' +
    (missingLocal.has(sound.id) ? "Re-link file into sounds folder" : "Use file from this device") +
    '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.mp4,.m4v,.mov" data-action-change="replace-local" data-id="' +
    esc(sound.id) + '" style="display:none" aria-label="Choose a local file for ' + esc(sound.title) + '"' +
    (folderBlocked() ? " disabled" : "") + "></label>" +
    '<span class="small dim">Any size — copied into sounds/, plays offline.</span></div>';
  if (busy) html += '<p class="busy-line" aria-live="polite">' + esc(busy) + "</p>";
  dialogErrors.forEach(function (err) {
    html += '<p class="error" role="alert">' + esc(err) + "</p>";
  });
  html += '<div class="row" style="margin-top:1rem">' +
    '<span class="small dim grow">' + icon("check") + ' Saves itself</span>' +
    '<button type="button" class="pill" data-action="sound-add-cue" data-id="' + esc(sound.id) + '">+ Add as cue</button>' +
    '<button type="button" class="pill" data-action="delete-sound" data-id="' + esc(sound.id) + '">' +
    (confirmAction === "delete-sound:" + sound.id ? "Delete sound?" : "Delete") + "</button></div>";
  return html + "</div></div>";
}

var lastStandbyShown = null;
var lastViewShown = null;
function render() {
  var app = $("#app");
  if (!app) return;
  syncCueCountdown();
  // Re-rendering replaces the whole page, so carry the operator's
  // place across it: focus, caret, scroll, typed notes, open
  // panels. Without this every tap feels like the page jumps.
  var kept = {};
  ["log-note", "standby-cue-note", "standby-sound-note"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) kept[id] = el.value;
  });
  var openPanels = {};
  ["standby-notes", "show-log"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) openPanels[id] = el.open;
  });
  var active = document.activeElement;
  var focusKey = null, caret = null;
  if (active && active !== document.body && app.contains(active)) {
    if (active.id) focusKey = "#" + CSS.escape(active.id);
    else if (active.getAttribute("data-action")) {
      focusKey = '[data-action="' + active.getAttribute("data-action") +
        '"][data-id="' + (active.getAttribute("data-id") || "") + '"]';
    } else if (active.getAttribute("data-action-input")) {
      focusKey = '[data-action-input="' +
        active.getAttribute("data-action-input") + '"]';
    }
    try { caret = active.selectionStart; } catch (e) { caret = null; }
  }
  var scrollY = window.scrollY;
  var dialogEl = app.querySelector(".dialog");
  var dialogScroll = dialogEl ? dialogEl.scrollTop : null;
  applyAppearance();
  var html = '<div class="wrap' + (view === "show" ? " show-view" : "") + '">';
  html += renderHeader();
  if (view === "show") html += renderShow();
  else if (view === "board") html += renderBoard();
  else if (view === "setup") html += renderSetup();
  else html += renderSettings();
  html += "</div>";
  if (!state.locked && view === "board" && state.sounds.length) {
    html += '<button type="button" class="add-fab" data-action="open-add" aria-label="Add audio">' + icon("plus") + '</button>';
  }
  if (statusMsg) {
    html += '<div class="toast" role="status"><span class="grow">' + esc(statusMsg) + "</span>" +
      '<button type="button" class="icon-btn" data-action="dismiss-status" aria-label="Dismiss message">' + icon("x") + '</button></div>';
  }
  if (dialog && dialog.type === "add") html += renderAddDialog();
  if (dialog && dialog.type === "options") {
    var sound = soundById(dialog.soundId);
    if (sound) html += renderOptionsDialog(sound);
  }
  if (helpOpen) html += renderHelp();
  app.innerHTML = html;
  Object.keys(kept).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.value = kept[id];
  });
  Object.keys(openPanels).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.open = openPanels[id];
  });
  var dropzone = $("#dropzone");
  if (dropzone) {
    dropzone.addEventListener("dragover", function (e) {
      e.preventDefault();
      dropzone.classList.add("over");
    });
    dropzone.addEventListener("dragleave", function () {
      dropzone.classList.remove("over");
    });
    dropzone.addEventListener("drop", function (e) {
      e.preventDefault();
      dropzone.classList.remove("over");
      var pageId = ($("#add-page") || {}).value || null;
      addLocalFiles(Array.from(e.dataTransfer.files), pageId).then(function (errors) {
        dialogErrors = errors;
        if (!errors.length) dialog = null;
        render();
      });
    });
  }
  if (dialogScroll != null) {
    var newDialog = app.querySelector(".dialog");
    if (newDialog) newDialog.scrollTop = dialogScroll;
  }
  // Restore focus only when the same control still exists and the
  // operator was actually using it (not after a view switch).
  if (focusKey && view === lastViewShown) {
    var target = app.querySelector(focusKey);
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
      if (caret != null && target.setSelectionRange) {
        try { target.setSelectionRange(caret, caret); } catch (e) {}
      }
    }
  }
  if (view === lastViewShown && window.scrollY !== scrollY) {
    window.scrollTo(0, scrollY);
  }
  // Keep standby in view when it moves — not on every render,
  // which used to yank the page back while scrolling the list.
  var standbyNow = view === "show" ? standbyId() : null;
  if (view === "show" && state.settings.autoScrollStandby &&
      (standbyNow !== lastStandbyShown || lastViewShown !== "show")) {
    var row = document.querySelector("li.cue.standby");
    if (row && row.scrollIntoView) {
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
  lastStandbyShown = standbyNow;
  lastViewShown = view;
}
