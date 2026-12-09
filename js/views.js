// Live Cue Board — rendering the show, soundboard, setup, settings, dialogs.
// ---------- rendering ----------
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
function renderHeader() {
  var counts = offlineCounts();
  var tabs = [["show", "▶ Show"], ["board", "▦ Soundboard"],
    ["setup", "🎚 Setup"], ["settings", "⚙ Settings"]];
  var html = '<header class="bar">';
  html += '<span class="app-name">' + esc(config.appName || "Live Cue Board") + "</span>";
  html += '<nav class="tabs" role="group" aria-label="View">';
  tabs.forEach(function (t) {
    var disabled = state.locked && (t[0] === "setup" || t[0] === "settings");
    html += '<button type="button" data-action="view" data-view="' + t[0] +
      '" aria-pressed="' + (view === t[0]) + '"' + (disabled ? " disabled" : "") +
      ">" + t[1] + (disabled ? " 🔒" : "") + "</button>";
  });
  html += "</nav>";
  if (state.shows.length) {
    html += '<select class="pill" data-action-change="select-show" aria-label="Show">';
    state.shows.forEach(function (s) {
      html += '<option value="' + esc(s.id) + '"' +
        (show() && s.id === show().id ? " selected" : "") + ">" + esc(s.name) + "</option>";
    });
    html += "</select>";
  }
  html += '<span class="offline-badge' + (offlineReady ? " ready" : "") +
    '" title="Sounds that play with no network">' +
    (offlineReady ? "● Offline ready" : online ? "○ Online" : "○ Offline") +
    (state.sounds.length
      ? " · " + counts.ready + "/" + counts.total + " sounds" +
        (counts.github ? " · " + counts.github + " GitHub" : "")
      : "") + "</span>";
  html += '<button type="button" class="pill" data-action="rescan" title="Re-read config, sounds, shows, and theme from the project files">⟳ Rescan files</button>';
  if (installPrompt) {
    html += '<button type="button" class="pill accent" data-action="install">Install app</button>';
  }
  html += '<span class="grow"></span>';
  html += '<button type="button" class="icon-btn" data-action="theme" aria-label="Switch theme">' +
    (state.settings.theme === "dark" ? "☀" : "🌙") + "</button>";
  html += '<label class="small dim">Master <input type="range" min="0" max="100" value="' +
    Math.round(state.settings.masterVolume * 100) +
    '" data-action-input="master-volume" aria-label="Master volume"> ' +
    '<span class="mono" data-master-label>' + Math.round(state.settings.masterVolume * 100) + "%</span></label>";
  html += '<button type="button" class="pill danger" data-action="panic" aria-label="Panic stop all sounds (Backspace)">■ Stop all</button>';
  html += "</header>";
  if (busy) html += '<p class="mono small" aria-live="polite" style="color:var(--standby-ink)">' + esc(busy) + "</p>";
  if (playError) html += '<p class="error" role="alert">' + esc(playError) + "</p>";
  return html;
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
  html += '<span class="cue-num">' + (isDone && !playing ? "✓" : esc(cue.number)) + "</span>";
  html += '<span class="grow"><span class="cue-title">' + esc(cue.title) + "</span> ";
  if (isStandby) html += '<span class="tag">' + (cue.kind === "manual" ? "HOLD" : "STANDBY") + "</span> ";
  if (playing) html += '<span class="tag playing">' + (inst.el.paused ? "PAUSED" : "PLAYING") + "</span>";
  html += '<span class="cue-meta" style="display:block">' + kindLabel(cue.kind) +
    " · " + esc(cueTargetLabel(cue));
  if (cue.kind === "sound" && sound) html += " · " + esc(soundMeta(sound));
  if (cue.kind === "sound" && sound && missingLocal.has(sound.id)) {
    html += " · not on this device — re-link in Setup";
  }
  if (cue.kind === "sound") {
    var level = cue.volume != null ? cue.volume : sound ? sound.volume : 1;
    html += " · level " + Math.round(level * 100) + "%" + (cue.loop ? " · loops" : "");
  }
  if (cue.kind === "fade") html += " · " + fmtSec(cue.fadeSec) + " to " + Math.round(cue.fadeToVolume * 100) + "%";
  if (cue.note) html += " · " + esc(cue.note);
  html += "</span></span>";
  html += '<span class="mono small dim">' + followLabel(cue) + "</span></button>";
  if (context === "show" && !state.locked && !isStandby) {
    html += '<button type="button" class="icon-btn" data-action="standby-here" data-id="' + esc(cue.id) +
      '" aria-label="Put standby on cue ' + esc(cue.number) + '" title="Standby here">◎</button>';
  }
  if (context === "setup") {
    html += '<span class="row" style="flex-wrap:nowrap">' +
      '<button type="button" class="icon-btn" data-action="cue-up" data-id="' + esc(cue.id) + '" aria-label="Move cue ' + esc(cue.number) + ' earlier"' + (index === 0 ? " disabled" : "") + ">↑</button>" +
      '<button type="button" class="icon-btn" data-action="cue-down" data-id="' + esc(cue.id) + '" aria-label="Move cue ' + esc(cue.number) + ' later"' + (index === list.length - 1 ? " disabled" : "") + ">↓</button>" +
      "</span>";
  }
  html += "</div>";
  if (playing) {
    html += '<span class="progress"><span data-progress="' + esc(key) + '" style="width:0%"></span></span>';
  }
  return html + "</li>";
}

function renderShow() {
  var list = cues();
  var html = "";
  if (!show() || list.length === 0) {
    html += '<div class="empty"><b>' + (!show() ? "No show yet" : "This cue list is empty") +
      '</b><p>Add your sounds, then build the numbered cue list in Setup. GO fires them in order.</p>' +
      (state.locked ? "" :
        '<button type="button" class="pill accent" data-action="open-add">Add sounds</button> ' +
        '<button type="button" class="pill standby" data-action="view" data-view="setup">Go to Setup</button>') +
      "</div>";
  } else {
    html += '<p class="small dim">' + (state.locked
      ? "Locked for the show. GO and spacebar fire cues in order; tap a sound cue to play or stop it."
      : "Tap a sound cue to play or stop it any time. GO fires the standby cue in your order.") + "</p>";
    html += '<ol class="cues">' + list.map(function (cue, i) {
      return renderCueRow(cue, i, "show");
    }).join("") + "</ol>";
  }
  // Fixed GO / Stop console — big, spaced, hard to hit by accident.
  var sCue = list.find(function (c) { return c.id === standbyId(); });
  var goWord = activeWait ? "SKIP WAIT" : pendingAuto ? "GO NOW" : finished || !sCue ? "END" : "GO";
  var goSub;
  if (!show()) goSub = "Create a show in Setup first";
  else if (!list.length) goSub = "Add cues in Setup first";
  else if (activeWait) goSub = "Skip the rest of the wait · <span data-countdown></span>";
  else if (finished || !sCue) goSub = "End of the cue list — reset to run it again";
  else if (pendingAuto) goSub = "Fire cue " + esc(sCue.number) + " “" + esc(sCue.title) + "” now · <span data-countdown></span>";
  else goSub = "Fire cue " + esc(sCue.number) + " “" + esc(sCue.title) + "”";
  html += '<div class="console"><div class="console-inner">';
  html += '<div class="standby-line">' + (sCue
    ? "STANDBY · CUE <b>" + esc(sCue.number) + "</b> · " + esc(sCue.title) +
      " · " + followLabel(sCue)
    : finished ? "Show finished" : "No standby cue") +
    ' <button type="button" class="pill" data-action="reset-show" style="float:right">↺ Reset</button>' +
    (state.locked
      ? ' <button type="button" class="pill" data-action="unlock-hold" style="float:right;margin-right:0.5rem">Hold to unlock</button>'
      : "") + "</div>";
  html += '<div class="go-row">' +
    '<button type="button" class="go" data-action="go" aria-label="GO — ' + esc(goSub.replace(/<[^>]+>/g, "")) + '">' +
    '<span class="go-word">' + goWord + '</span><span class="go-sub">' + goSub + "</span></button>" +
    '<button type="button" class="stop" data-action="panic" aria-label="Stop all sounds (Backspace)">■ STOP' +
    '<span class="go-sub">⌫ Backspace</span></button></div>';
  html += "</div></div>";
  return html;
}

function renderBoard() {
  var html = '<div class="row" role="group" aria-label="Soundboard pages" style="padding-bottom:0.75rem">';
  var pageTabs = [{ id: "all", name: "All sounds" }]
    .concat(state.pages).concat([{ id: "unfiled", name: "No page" }]);
  pageTabs.forEach(function (p) {
    html += '<button type="button" class="pill' + (selectedPage === p.id ? " standby" : "") +
      '" data-action="page-tab" data-id="' + esc(p.id) + '" aria-pressed="' +
      (selectedPage === p.id) + '">' + esc(p.name) + "</button>";
  });
  html += "</div>";
  var boardSounds = state.sounds.filter(function (s) {
    return selectedPage === "all" ? true
      : selectedPage === "unfiled" ? !s.pageId : s.pageId === selectedPage;
  });
  if (!boardSounds.length) {
    html += '<div class="empty"><b>No sounds here yet</b><p>' +
      (state.sounds.length === 0
        ? "Add sounds with the + button — files stay on this device, any size."
        : "Nothing on this page. Move sounds onto pages in Setup → Sounds.") + "</p></div>";
    return html;
  }
  html += '<div class="tiles">';
  boardSounds.forEach(function (sound) {
    var key = "sound:" + sound.id;
    var playing = instances.has(key);
    html += '<div class="tile-wrap"><button type="button" class="tile' +
      (playing ? " playing" : "") + '" data-action="tile" data-id="' + esc(sound.id) +
      '" aria-label="' + esc((playing ? "Stop " : "Play ") + sound.title) + '">';
    html += '<span class="play-glyph">' + (playing ? "■" : "▶") + "</span>";
    if (sound.hotkey) html += '<kbd class="hotkey mono">' + esc(sound.hotkey) + "</kbd>";
    html += '<span class="tile-title">' + esc(sound.title) + "</span>";
    html += '<span class="tile-meta mono">' + esc(soundMeta(sound)) +
      " · level " + Math.round(sound.volume * 100) + "%" +
      (playing ? " · PLAYING" : "") + "</span>";
    if (missingLocal.has(sound.id)) {
      html += '<span class="missing">Not on this device — re-link in its cogwheel options</span>';
    }
    if (playing) html += '<span class="progress"><span data-progress="' + esc(key) + '" style="width:0%"></span></span>';
    html += "</button>";
    html += '<button type="button" class="cog" data-action="sound-options" data-id="' +
      esc(sound.id) + '" aria-label="Options for ' + esc(sound.title) + '" title="Sound options">⚙</button>';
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
    '<button type="button" class="pill" data-action="undo"' + (undoStack.length ? "" : " disabled") + ">↩ Undo</button>" +
    '<button type="button" class="pill" data-action="redo"' + (redoStack.length ? "" : " disabled") + ">↪ Redo</button></div>";

  if (setupTab === "cues") {
    if (!show()) {
      html += '<div class="card"><h2>Create your first show</h2>' +
        '<label class="field">Show name<input type="text" id="new-show-name" placeholder="Follies 2026"></label>' +
        '<button type="button" class="pill accent" data-action="create-show">Create show</button></div>';
      return html;
    }
    html += '<div class="row" style="padding-bottom:0.75rem">' +
      '<span class="small dim">Add cue:</span>';
    ["sound", "wait", "manual", "fade", "stop", "pause"].forEach(function (kind) {
      html += '<button type="button" class="pill" data-action="add-cue" data-id="' + kind +
        '">+ ' + kindLabel(kind) + "</button>";
    });
    html += '<button type="button" class="pill" data-action="renumber">Renumber 1, 2, 3…</button></div>';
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
    html += '<div class="grid2"><div><h2>Sound library <span class="mono small dim">(' +
      state.sounds.length + ")</span></h2>";
    if (!state.sounds.length) {
      html += '<div class="empty"><b>No sounds yet</b><p>Use the + button. Files stay on this device at any size — no upload cap.</p></div>';
    } else {
      html += '<ul class="plain">';
      state.sounds.forEach(function (sound, index) {
        var playing = instances.has("sound:" + sound.id);
        html += '<li class="sound-row">' +
          '<button type="button" class="icon-btn" data-action="tile" data-id="' + esc(sound.id) +
          '" aria-label="' + esc((playing ? "Stop " : "Preview ") + sound.title) + '">' +
          (playing ? "■" : "▶") + "</button>" +
          '<span class="grow"><b>' + esc(sound.title) + '</b><span class="mono small dim" style="display:block">' +
          esc(soundMeta(sound)) + " · level " + Math.round(sound.volume * 100) + "% · " +
          esc((state.pages.find(function (p) { return p.id === sound.pageId; }) || {}).name || "No page") +
          (sound.hotkey ? " · key " + esc(sound.hotkey) : "") +
          (missingLocal.has(sound.id) ? " · NOT ON THIS DEVICE" : "") + "</span></span>" +
          '<button type="button" class="icon-btn" data-action="sound-up" data-id="' + esc(sound.id) + '" aria-label="Move ' + esc(sound.title) + ' earlier"' + (index === 0 ? " disabled" : "") + ">↑</button>" +
          '<button type="button" class="icon-btn" data-action="sound-down" data-id="' + esc(sound.id) + '" aria-label="Move ' + esc(sound.title) + ' later"' + (index === state.sounds.length - 1 ? " disabled" : "") + ">↓</button>" +
          '<button type="button" class="pill" data-action="sound-add-cue" data-id="' + esc(sound.id) + '">+ Cue</button>' +
          '<button type="button" class="icon-btn" data-action="sound-options" data-id="' + esc(sound.id) +
          '" aria-label="Options for ' + esc(sound.title) + '">⚙</button></li>';
      });
      html += "</ul>";
    }
    html += '</div><div class="card"><h2>Soundboard pages</h2>' +
      '<p class="small dim">Group tiles into pages — one per skit, act, or event.</p><ul class="plain">';
    state.pages.forEach(function (page) {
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
  html += '<div class="card"><h2>Shows</h2><ul class="plain">';
  state.shows.forEach(function (s) {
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
    "GitHub sounds travel as links and device sounds as references (re-link on a new device), " +
    "so big files never bloat the export.</p>" +
    '<div class="row"><button type="button" class="pill accent" data-action="export-show">⬇ Export ' +
    esc(show() ? "“" + show().name + "”" : "show") + "</button>" +
    '<label class="pill" style="display:inline-block">⬆ Import show file' +
    '<input type="file" accept=".json,application/json" data-action-change="import-show" class="hidden" style="display:none" aria-label="Import show file"></label></div></div>';
  return html;
}

function renderCueInspector(cue) {
  var list = cues();
  var html = '<div class="card" style="margin-top:1rem"><h2>Cue ' + esc(cue.number) +
    " · " + kindLabel(cue.kind) + "</h2>";
  html += '<label class="field">Number<input type="text" id="cue-number" value="' + esc(cue.number) + '"></label>';
  html += '<label class="field">Title<input type="text" id="cue-title" value="' + esc(cue.title) + '"></label>';
  html += '<label class="field">Note<input type="text" id="cue-note" value="' + esc(cue.note) + '"></label>';
  if (cue.kind === "sound") {
    html += '<label class="field">Sound<select id="cue-sound">';
    html += '<option value="">No sound</option>';
    state.sounds.forEach(function (s) {
      html += '<option value="' + esc(s.id) + '"' + (s.id === cue.soundId ? " selected" : "") +
        ">" + esc(s.title) + " (" + esc(soundMeta(s)) + ")</option>";
    });
    html += "</select></label>";
    var sound = soundById(cue.soundId);
    var level = cue.volume != null ? cue.volume : sound ? sound.volume : 1;
    html += '<label class="field">Level <span class="mono" data-cue-level-label>' +
      Math.round(level * 100) + '%</span><input type="range" min="0" max="100" value="' +
      Math.round(level * 100) + '" id="cue-volume" data-action-input="cue-volume" style="width:100%"></label>';
    html += '<label class="small"><input type="checkbox" id="cue-use-sound-level"' +
      (cue.volume == null ? " checked" : "") + "> Use the sound's saved level</label>";
    html += '<label class="small" style="display:block;margin-top:0.4rem"><input type="checkbox" id="cue-loop"' +
      (cue.loop ? " checked" : "") + "> Loop until stopped</label>";
  }
  if (cue.kind === "wait") {
    html += '<label class="field">Wait (seconds)<input type="text" inputmode="decimal" id="cue-wait" value="' +
      (cue.waitSec || 1) + '"></label>';
  }
  if (cue.kind === "fade" || cue.kind === "stop" || cue.kind === "pause") {
    html += '<label class="field">Target cue<select id="cue-target">';
    html += '<option value="">' + (cue.kind === "stop" ? "Everything" : "None") + "</option>";
    list.filter(function (c) { return c.id !== cue.id; }).forEach(function (c) {
      html += '<option value="' + esc(c.id) + '"' + (c.id === cue.targetCueId ? " selected" : "") +
        ">Cue " + esc(c.number) + " — " + esc(c.title) + "</option>";
    });
    html += "</select></label>";
  }
  if (cue.kind === "fade") {
    html += '<label class="field">Fade time (seconds)<input type="text" inputmode="decimal" id="cue-fade-sec" value="' + cue.fadeSec + '"></label>';
    html += '<label class="field">Fade to level %<input type="text" inputmode="numeric" id="cue-fade-to" value="' +
      Math.round(cue.fadeToVolume * 100) + '"></label>';
  }
  html += '<label class="field">After this cue<select id="cue-follow">' +
    [["manual", "Next cue waits for GO"], ["continue", "Next cue fires now"],
     ["follow", "Next cue fires when this ends"], ["wait", "Next cue after a timed pause"]]
      .map(function (o) {
        return '<option value="' + o[0] + '"' + (cue.followMode === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></label>";
  html += '<label class="field">Timed pause (seconds)<input type="text" inputmode="decimal" id="cue-follow-wait" value="' +
    cue.followWaitSec + '"></label>';
  html += '<div class="row" style="margin-top:0.75rem">' +
    '<button type="button" class="pill accent" data-action="save-cue" data-id="' + esc(cue.id) + '">Save cue</button>' +
    '<button type="button" class="pill" data-action="delete-cue" data-id="' + esc(cue.id) + '">' +
    (confirmAction === "delete-cue:" + cue.id ? "Delete cue?" : "Delete cue") + "</button></div>";
  return html + "</div>";
}

function renderSettings() {
  var s = state.settings;
  var counts = offlineCounts();
  var localSounds = state.sounds.filter(function (x) { return x.sourceType === "local"; });
  var localBytes = localSounds.reduce(function (sum, x) { return sum + (x.fileSize || 0); }, 0);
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
  html += '<p class="small dim">Settings are remembered on this device. Starting defaults live in ' +
    "<span class=\"mono\">settings/settings.js</span>; colors in <span class=\"mono\">theme/theme.css</span>.</p>";

  html += '<div class="card"><h2>Appearance</h2><div class="row"><span class="small"><b>Theme</b></span>' +
    ["dark", "light"].map(function (t) {
      return '<button type="button" class="pill' + (s.theme === t ? " standby" : "") +
        '" data-action="set-theme" data-id="' + t + '" aria-pressed="' + (s.theme === t) + '">' +
        (t === "dark" ? "🌙 Dark" : "☀ Light") + "</button>";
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
      (counts.github ? " · " + counts.github + " stream from GitHub" : "") : "") + "</p>" +
    '<p class="small dim">Files you pick stay on this device and play from here at any size — ' +
    "never uploaded, no 25 MB cap. The only limit is this device/browser's storage" +
    (storageInfo ? ": " + fmtFileSize(storageInfo.available) + " free of " + fmtFileSize(storageInfo.quota) : "") +
    ". GitHub sounds stream and need internet; over 100 MB use a Release or Git LFS link.</p>" +
    (localSounds.length
      ? '<p class="mono small dim">On this device: ' + localSounds.length + " sounds · " + fmtFileSize(localBytes) + "</p>"
      : "") +
    '<div class="row"><button type="button" class="pill" data-action="rescan">⟳ Rescan project files</button>' +
    (installPrompt ? '<button type="button" class="pill accent" data-action="install">Install app</button>' : "") +
    "</div></div>";

  html += '<div class="card"><h2>Keyboard shortcuts</h2>' +
    check("Spacebar fires GO in Show view", "space-go", s.spaceGo) +
    '<ul class="mono small dim"><li>SPACE — GO</li><li>⌫ BACKSPACE / ESC — panic stop</li>' +
    "<li>↑ / ↓ — move standby (unlocked)</li><li>Ctrl/⌘+Z — undo cue edit</li>" +
    "<li>Tile keys — set per sound in its cogwheel options</li></ul></div>";

  html += '<div class="card"><h2>Show mode &amp; lock</h2>' +
    check("Lock automatically when I open Show view", "auto-lock", s.autoLockOnShow) +
    check("Keep the standby cue scrolled into view", "auto-scroll", s.autoScrollStandby) +
    check("Ask before deleting a cue", "confirm-delete", s.confirmDeleteCue) +
    (state.locked ? "" : '<button type="button" class="pill standby" data-action="lock-now">🔒 Lock show now</button>') +
    "</div>";

  html += '<div class="card"><h2>Show files</h2><div class="row">' +
    '<button type="button" class="pill accent" data-action="export-show">⬇ Export ' +
    esc(show() ? "“" + show().name + "”" : "show") + "</button>" +
    '<label class="pill" style="display:inline-block">⬆ Import show file' +
    '<input type="file" accept=".json,application/json" data-action-change="import-show" style="display:none" aria-label="Import show file"></label>' +
    "</div></div>";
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
  var html = '<div class="overlay" data-action="close-dialog"><div class="dialog" role="dialog" aria-modal="true" aria-label="Add sounds">';
  html += '<div class="row"><h2 class="grow">Add sounds</h2>' +
    '<button type="button" class="icon-btn" data-action="close-dialog" aria-label="Close add sounds">✕</button></div>';
  html += '<label class="field">Put them on page<select id="add-page">' + pageOptions(defaultPage) + "</select></label>";
  html += "<h3>From this device</h3>" +
    '<p class="small dim">MP3, WAV, M4A, OGG and friends, any size. Files stay on this device ' +
    "and play from here — no upload, no 25 MB cap, works offline." +
    (storageInfo ? " " + fmtFileSize(storageInfo.available) + " of browser storage free." : "") + "</p>";
  html += '<div class="dropzone" id="dropzone"><p class="small dim">Drag sound files here, or</p>' +
    '<label class="pill accent" style="display:inline-block">Choose sound files' +
    '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.mp4,.m4v,.mov" multiple data-action-change="add-local-files" style="display:none" aria-label="Choose sound files from this device"></label></div>';
  html += "<h3>From GitHub</h3>" +
    '<p class="small dim">Paste a raw file link from the live-cue-board repo, or — for files over ' +
    "100 MB — a Release download or Git LFS media link. GitHub sounds stream, so they need internet.</p>" +
    '<div class="row"><input type="url" class="text grow" id="add-github-url" placeholder="Paste GitHub raw / LFS / Release link" aria-label="GitHub sound link">' +
    '<button type="button" class="pill standby" data-action="add-github">Add GitHub sound</button></div>';
  if (busy) html += '<p class="mono small" aria-live="polite" style="color:var(--standby-ink)">' + esc(busy) + "</p>";
  dialogErrors.forEach(function (err) {
    html += '<p class="error" role="alert">' + esc(err) + "</p>";
  });
  html += '<div style="border-top:1px solid var(--border);margin-top:1rem;padding-top:0.75rem">' +
    '<label class="pill" style="display:inline-block">⬆ Import show file' +
    '<input type="file" accept=".json,application/json" data-action-change="import-show" style="display:none" aria-label="Import show file"></label>' +
    '<p class="small dim">Or load a whole show from a .cueboard.json file.</p></div>';
  return html + "</div></div>";
}

function renderOptionsDialog(sound) {
  var html = '<div class="overlay" data-action="close-dialog"><div class="dialog" role="dialog" aria-modal="true" aria-label="Options for ' + esc(sound.title) + '">';
  html += '<div class="row"><h2 class="grow">⚙ ' + esc(sound.title) + "</h2>" +
    '<button type="button" class="icon-btn" data-action="close-dialog" aria-label="Close sound options">✕</button></div>';
  html += '<label class="field">Name<input type="text" id="opt-title" value="' + esc(sound.title) + '"></label>';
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
    " · " + esc(sound.fileName) +
    (sound.fileSize != null ? " · " + fmtFileSize(sound.fileSize) : "") +
    (sound.durationSec != null ? " · " + fmtDuration(sound.durationSec) : "") + "</p>";
  if (missingLocal.has(sound.id)) {
    html += '<p class="error" role="alert">This file is not on this device yet. Re-link it below to play it here.</p>';
  }
  if (sound.sourceType === "github" && sound.sourceUrl) {
    html += '<p class="small dim" style="word-break:break-all">' + esc(sound.sourceUrl) + "</p>";
  }
  html += '<div class="row"><label class="pill" style="display:inline-block">' +
    (missingLocal.has(sound.id) ? "Re-link file on this device" : "Use file from this device") +
    '<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.webm,.flac,.opus,.aif,.aiff,.mp4,.m4v,.mov" data-action-change="replace-local" data-id="' +
    esc(sound.id) + '" style="display:none" aria-label="Choose a local file for ' + esc(sound.title) + '"></label>' +
    '<span class="small dim">Any size — stays on this device, plays offline.</span></div>';
  html += '<div class="row" style="margin-top:0.5rem"><input type="url" class="text grow" id="opt-github-url" placeholder="Paste GitHub raw / LFS / Release link" aria-label="GitHub link for ' + esc(sound.title) + '">' +
    '<button type="button" class="pill" data-action="replace-github" data-id="' + esc(sound.id) + '">Use GitHub link</button></div>';
  if (busy) html += '<p class="mono small" aria-live="polite" style="color:var(--standby-ink)">' + esc(busy) + "</p>";
  dialogErrors.forEach(function (err) {
    html += '<p class="error" role="alert">' + esc(err) + "</p>";
  });
  html += '<div class="row" style="margin-top:1rem">' +
    '<button type="button" class="pill accent" data-action="save-sound" data-id="' + esc(sound.id) + '">Save sound</button>' +
    '<button type="button" class="pill" data-action="sound-add-cue" data-id="' + esc(sound.id) + '">+ Add as cue</button>' +
    '<button type="button" class="pill" data-action="delete-sound" data-id="' + esc(sound.id) + '">' +
    (confirmAction === "delete-sound:" + sound.id ? "Delete sound?" : "Delete") + "</button></div>";
  return html + "</div></div>";
}

function render() {
  var app = $("#app");
  if (!app) return;
  applyAppearance();
  var html = '<div class="wrap' + (view === "show" ? " show-view" : "") + '">';
  html += renderHeader();
  if (view === "show") html += renderShow();
  else if (view === "board") html += renderBoard();
  else if (view === "setup") html += renderSetup();
  else html += renderSettings();
  html += "</div>";
  if (!state.locked && view !== "show") {
    html += '<button type="button" class="add-fab" data-action="open-add" aria-label="Add sounds">+</button>';
  }
  if (statusMsg) {
    html += '<div class="toast" role="status"><span class="grow">' + esc(statusMsg) + "</span>" +
      '<button type="button" class="icon-btn" data-action="dismiss-status" aria-label="Dismiss message">✕</button></div>';
  }
  if (dialog && dialog.type === "add") html += renderAddDialog();
  if (dialog && dialog.type === "options") {
    var sound = soundById(dialog.soundId);
    if (sound) html += renderOptionsDialog(sound);
  }
  app.innerHTML = html;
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
  if (view === "show" && state.settings.autoScrollStandby) {
    var row = document.querySelector("li.cue.standby");
    if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
  }
}
