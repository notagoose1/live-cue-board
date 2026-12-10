// Live Cue Board — reading settings/sounds/cue-lists/theme from project files.
// ---------- project files (config / sounds / shows on disk) ----------
// When served over http(s) — GitHub Pages, a local server, or an
// installed PWA — the app reads settings/settings.js, theme/theme.css,
// sounds/index.json and cue-lists/index.json at load, on Rescan, and by a
// light poll, so editing those files updates the app live. Opened as a
// plain file:// page, browsers block those fetches, but the saved
// state still loads from settings/app-state.js (a script), audio plays
// from sounds/, and a connected app folder is re-read on Rescan.
function canReadProjectFiles() {
  // The manifest link only exists when this folder itself is served
  // (GitHub Pages, a local server, an installed PWA). On the hosted
  // page these same files run without it, and the app folder on
  // disk is the store instead of relative project files.
  return typeof fetch === "function" &&
    (location.protocol === "http:" || location.protocol === "https:") &&
    !!document.querySelector('link[rel="manifest"]');
}
function fetchText(path) {
  return fetch(path + "?v=" + Date.now(), { cache: "no-store" })
    .then(function (res) { return res.ok ? res.text() : null; })
    .catch(function () { return null; });
}
function applyConfig(newConfig) {
  config = newConfig || {};
  var fresh = configSettings();
  state.settings = Object.assign({}, state.settings, fresh);
  document.title = config.appName || "Live Cue Board";
  applyAppearance();
  // Master volume changes apply to anything already playing.
  instances.forEach(function (inst) {
    inst.el.volume = Math.min(1, inst.level * state.settings.masterVolume);
  });
  save();
}
function applyAppearance() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.style.fontSize = (16 * state.settings.fontScale) + "px";
  document.body.classList.toggle("mobile-layout", isMobileLayout());
  var app = $("#app");
  if (app) app.style.zoom = state.settings.appZoom;
}
function applyProjectSounds(index) {
  var entries = (index && index.sounds) || [];
  var seen = {};
  var chain = Promise.resolve();
  entries.forEach(function (entry) {
    if (!entry || !entry.file) return;
    seen[entry.file] = true;
    // Sounds the app copied into sounds/ are cataloged in index.json
    // too; they are already in the library as file sounds, so the
    // index entry must not create a second project copy.
    var inFolder = state.sounds.some(function (s) {
      return s.sourceType === "file" &&
        (s.filePath === entry.file || s.projectFile === entry.file);
    });
    if (inFolder) return;
    var existing = state.sounds.find(function (s) {
      return s.sourceType === "project" && s.projectFile === entry.file;
    });
    var pageId = null;
    if (entry.page) {
      var page = state.pages.find(function (p) { return p.name === entry.page; });
      if (!page) {
        page = { id: uid("page"), name: entry.page };
        state.pages.push(page);
      }
      pageId = page.id;
    }
    if (existing) {
      existing.title = entry.title || existing.title;
      existing.volume = typeof entry.volume === "number" ? entry.volume : existing.volume;
      existing.hotkey = entry.hotkey || null;
      existing.pageId = pageId;
    } else {
      var sound = {
        id: uid("sound"),
        title: entry.title || titleFromFileName(entry.file.split("/").pop()),
        sourceType: "project", sourceUrl: null, localKey: null,
        projectFile: entry.file, filePath: entry.file,
        fileSize: entry.fileSize || null,
        mimeType: window.LCBFiles.mimeForFileName(entry.file) || "audio/mpeg",
        fileName: entry.file.split("/").pop(), durationSec: null,
        volume: typeof entry.volume === "number" ? entry.volume : state.settings.defaultSoundVolume,
        pageId: pageId, hotkey: entry.hotkey || null, note: entry.note || "",
      };
      state.sounds.push(sound);
      chain = chain.then(function () {
        var src = soundSrc(sound);
        return Promise.all([probeDuration(src, 8000), window.LCBFiles.probeRemoteSize(src)])
          .then(function (r) {
            sound.durationSec = r[0];
            if (r[1]) sound.fileSize = r[1];
          });
      });
    }
  });
  // Project sounds removed from the index leave the library, as do
  // project duplicates of sounds already stored as folder files.
  state.sounds = state.sounds.filter(function (s) {
    if (s.sourceType !== "project") return true;
    if (!seen[s.projectFile]) return false;
    return !state.sounds.some(function (other) {
      return other.sourceType === "file" &&
        (other.filePath === s.projectFile || other.projectFile === s.projectFile);
    });
  });
  return chain;
}
function rescanFolderState() {
  // A newer settings/app-state.js in the connected folder (edited or
  // copied in from another machine) replaces what is in memory.
  if (!folderReady()) return Promise.resolve(false);
  return window.LCBStorage.readStateFile().then(function (record) {
    if (record && (record.savedAt || 0) > stateSavedAt &&
        applyFolderState(record)) {
      save();
      render();
      return true;
    }
    return false;
  }).catch(function () { return false; });
}
function rescanProjectFiles(manual) {
  if (!canReadProjectFiles()) {
    return rescanFolderState().then(function (changed) {
      if (manual) {
        showStatus(changed
          ? "Reloaded settings and shows from settings/app-state.js in the app folder."
          : folderReady()
            ? "App folder checked — settings/app-state.js is up to date. Audio plays from sounds/."
            : "Choose the app folder (Settings → File storage) so audio and settings save into sounds/ and settings/ on disk.");
      }
      return changed;
    });
  }
  var changed = false;
  return Promise.all([
    fetchText("settings/settings.js"),
    fetchText("theme/theme.css"),
    fetchText("sounds/index.json"),
    fetchText("cue-lists/index.json"),
  ]).then(function (texts) {
    var jobs = [rescanFolderState().then(function (folderChanged) {
      if (folderChanged) changed = true;
    })];
    if (texts[0] != null && hashText(texts[0]) !== projectHashes.config) {
      var first = projectHashes.config === undefined;
      projectHashes.config = hashText(texts[0]);
      if (!first) {
        // The project's own config file; evaluating it is the point.
        try {
          new Function(texts[0])();
          applyConfig(window.LIVE_CUE_BOARD_CONFIG);
          changed = true;
        } catch (e) { /* keep running on the last good config */ }
      }
    }
    if (texts[1] != null && hashText(texts[1]) !== projectHashes.theme) {
      var firstTheme = projectHashes.theme === undefined;
      projectHashes.theme = hashText(texts[1]);
      if (!firstTheme) {
        var link = $("#theme-css");
        if (link) link.href = "theme/theme.css?v=" + Date.now();
        changed = true;
      }
    }
    if (texts[2] != null && hashText(texts[2]) !== projectHashes.sounds) {
      projectHashes.sounds = hashText(texts[2]);
      try {
        jobs.push(applyProjectSounds(JSON.parse(texts[2])));
        changed = true;
      } catch (e) {}
    }
    if (texts[3] != null && hashText(texts[3]) !== projectHashes.shows) {
      projectHashes.shows = hashText(texts[3]);
      var files = [];
      try { files = JSON.parse(texts[3]).shows || []; } catch (e) {}
      files.forEach(function (file) {
        jobs.push(fetchText("cue-lists/" + file).then(function (text) {
          if (text == null) return;
          var key = "show:" + file;
          if (hashText(text) === projectHashes[key]) return;
          projectHashes[key] = hashText(text);
          changed = true;
          try { return importBundle(JSON.parse(text), file); } catch (e) {}
        }));
      });
      // Shows removed from the index leave the picker.
      state.shows = state.shows.filter(function (s) {
        return !s.projectFile || files.indexOf(s.projectFile) >= 0;
      });
      if (!show() && state.shows.length) state.selectedShowId = state.shows[0].id;
    }
    return Promise.all(jobs).then(function () {
      save();
      if (changed) {
        render();
        if (manual) showStatus("Project files reloaded — sounds, shows, config, and theme are up to date.");
      } else if (manual) {
        showStatus("Project files checked — nothing changed.");
      }
      return changed;
    });
  });
}
