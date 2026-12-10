// Live Cue Board — sound library, cue editing, show export/import.
// ---------- adding sounds ----------
function addLocalFiles(files, pageId) {
  if (folderBlocked()) {
    return Promise.resolve([
      "Choose the app folder first, so audio is copied into sounds/ " +
      "on disk instead of browser storage.",
    ]);
  }
  var errors = [], done = 0, chain = Promise.resolve();
  files.forEach(function (file, i) {
    chain = chain.then(function () {
      busy = files.length > 1
        ? "Saving " + (i + 1) + " of " + files.length + " into sounds/: " + file.name + " (" + fmtFileSize(file.size) + ")"
        : "Saving " + file.name + " (" + fmtFileSize(file.size) + ") into sounds/…";
      render();
      var mimeType = mimeForFile(file);
      if (!isAudioMime(mimeType)) {
        errors.push(file.name + " does not look like an audio file. MP4/MOV files work too \u2014 only their audio track plays.");
        return;
      }
      return probeDuration(file).then(function (durationSec) {
        if (folderReady()) {
          return window.LCBStorage.writeAudioFile(file, file.name)
            .then(function (fileName) {
              fileUrls.set(fileName, URL.createObjectURL(file));
              state.sounds.push({
                id: uid("sound"), title: titleFromFileName(file.name),
                sourceType: "file", sourceUrl: null, localKey: null,
                projectFile: fileName, filePath: fileName,
                fileSize: file.size, mimeType: mimeType,
                fileName: fileName, durationSec: durationSec,
                volume: state.settings.defaultSoundVolume,
                pageId: pageId || null, hotkey: null, note: "",
              });
              done++;
            });
        }
        // Browser-storage fallback for browsers with no folder picker.
        var localKey = uid("local");
        return window.LCBStorage.putLocalSound(localKey, file, mimeType, 0)
          .then(function () {
            localUrls.set(localKey, URL.createObjectURL(file));
            state.sounds.push({
              id: uid("sound"), title: titleFromFileName(file.name),
              sourceType: "local", sourceUrl: null, localKey: localKey,
              projectFile: null, filePath: null, fileSize: file.size,
              mimeType: mimeType, fileName: file.name,
              durationSec: durationSec,
              volume: state.settings.defaultSoundVolume,
              pageId: pageId || null, hotkey: null, note: "",
            });
            done++;
          });
      }).catch(function (err) {
        errors.push(err && err.message ? err.message : "Could not add " + file.name + ".");
      });
    });
  });
  return chain.then(function () {
    busy = null;
    save();
    refreshStorage();
    if (done) {
      showStatus(folderReady()
        ? "Added " + done + " sound" + (done === 1 ? "" : "s") + " into the sounds folder. No upload, no size cap."
        : "Added " + done + " sound" + (done === 1 ? "" : "s") + " in browser storage. Connect the app folder in Chrome to move them into sounds/.");
    } else render();
    return errors;
  });
}
function refreshStorage() {
  window.LCBStorage.storageEstimate().then(function (info) {
    storageInfo = info;
    if (view === "settings" || dialog) render();
  });
}

// ---------- cue edits (undoable) ----------
function pushUndo() {
  undoStack.push(JSON.stringify(state.cues));
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];
}
function applyUndo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(state.cues));
  state.cues = JSON.parse(undoStack.pop());
  save(); render();
}
function applyRedo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(state.cues));
  state.cues = JSON.parse(redoStack.pop());
  save(); render();
}
function nextCueNumber() {
  var nums = cues().map(function (c) { return Number(c.number); }).filter(isFinite);
  return String((nums.length ? Math.max.apply(null, nums) : 0) + 1);
}
function addCue(kind, sound) {
  var s = show();
  if (!s) return;
  var lastSoundCue = cues().slice().reverse().find(function (c) { return c.kind === "sound"; });
  var defaults = {
    sound: { title: sound ? sound.title : "Sound", soundId: sound ? sound.id : null },
    wait: { title: "Wait", waitSec: 3 },
    manual: { title: "Manual hold" },
    fade: { title: "Fade out", targetCueId: lastSoundCue ? lastSoundCue.id : null, fadeSec: 2, fadeToVolume: 0 },
    stop: { title: "Stop", targetCueId: lastSoundCue ? lastSoundCue.id : null },
    pause: { title: "Pause", targetCueId: lastSoundCue ? lastSoundCue.id : null },
  };
  var d = defaults[kind] || {};
  pushUndo();
  var cue = {
    id: uid("cue"), showId: s.id, number: nextCueNumber(), kind: kind,
    title: d.title || kind, note: "",
    soundId: d.soundId || null, targetCueId: d.targetCueId || null,
    waitSec: d.waitSec != null ? d.waitSec : null,
    volume: kind === "sound" && !state.settings.defaultCueUseSoundLevel
      ? state.settings.defaultCueVolume : null,
    loop: false, followMode: kind === "wait" ? "continue" : "manual",
    followWaitSec: 3, fadeSec: d.fadeSec || 2, fadeToVolume: d.fadeToVolume || 0,
    countdownEnabled: false, countdownSec: 10, countdownAutoRun: false,
    fadeInSec: 0, fadeOutSec: 0, crossfadeSec: 0,
  };
  state.cues.push(cue);
  selectedCueId = cue.id;
  save(); render();
  showStatus("Cue added.");
}
function moveCue(id, delta) {
  var list = cues();
  var idx = list.findIndex(function (c) { return c.id === id; });
  var target = idx + delta;
  if (idx < 0 || target < 0 || target >= list.length) return;
  pushUndo();
  var a = state.cues.indexOf(list[idx]), b = state.cues.indexOf(list[target]);
  var tmp = state.cues[a]; state.cues[a] = state.cues[b]; state.cues[b] = tmp;
  save(); render();
}
function deleteCue(id) {
  pushUndo();
  state.cues = state.cues.filter(function (c) { return c.id !== id; });
  if (selectedCueId === id) selectedCueId = null;
  save(); render();
  showStatus("Cue deleted. Ctrl/⌘+Z undoes it.");
}

// ---------- export / import show files ----------
function exportShow() {
  var s = show();
  if (!s) return;
  var bundle = {
    format: "cue-soundboard-show",
    version: 2,
    exportedAt: new Date().toISOString(),
    show: { name: s.name },
    pages: state.pages.map(function (p) { return { name: p.name }; }),
    sounds: state.sounds.map(function (sound) {
      return {
        key: sound.id, title: sound.title, fileName: sound.fileName,
        mimeType: sound.mimeType, durationSec: sound.durationSec,
        volume: sound.volume,
        pageName: (state.pages.find(function (p) { return p.id === sound.pageId; }) || {}).name || null,
        hotkey: sound.hotkey, note: sound.note || "",
        sourceType: sound.sourceType,
        sourceUrl: sound.sourceUrl, localKey: sound.localKey,
        projectFile: sound.projectFile, filePath: sound.filePath || null,
        fileSize: sound.fileSize,
        dataBase64: "",
      };
    }),
    cues: cues().map(function (cue, index) {
      var copy = Object.assign({}, cue);
      delete copy.id; delete copy.showId;
      copy.soundKey = cue.soundId;
      copy.targetIndex = cue.targetCueId
        ? cues().findIndex(function (c) { return c.id === cue.targetCueId; }) : null;
      copy.order = index;
      return copy;
    }),
    log: logEntries().slice().reverse().map(function (entry) {
      return {
        kind: entry.kind, message: entry.message,
        cueNumber: entry.cueNumber, cueTitle: entry.cueTitle,
        note: entry.note || "", timecodeMs: entry.timecodeMs,
        occurredAt: entry.occurredAt,
      };
    }),
  };
  var blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = (s.name.replace(/[^\w\- ]+/g, "").trim() || "show") + ".cueboard.json";
  a.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  showStatus("Exported “" + s.name + "” with " + bundle.sounds.length + " sounds and " + bundle.cues.length + " cues.");
}

// Imports a bundle as a new show (or refreshes a project show in place
// when projectFile is given). Returns {showId, missingLocal}.
function importBundle(bundle, projectFile) {
  if (!bundle || bundle.format !== "cue-soundboard-show" || !bundle.show || !bundle.show.name) {
    throw new Error("That is not a show file from this app (.cueboard.json).");
  }
  (bundle.pages || []).forEach(function (page) {
    if (!state.pages.some(function (p) { return p.name === page.name; })) {
      state.pages.push({ id: uid("page"), name: page.name });
    }
  });
  function pageIdByName(name) {
    var p = state.pages.find(function (x) { return x.name === name; });
    return p ? p.id : null;
  }
  var soundIdByKey = {};
  var missing = 0;
  var chain = Promise.resolve();
  (bundle.sounds || []).forEach(function (bs) {
    chain = chain.then(function () {
      var existing = state.sounds.find(function (x) {
        return (bs.localKey && x.localKey === bs.localKey) ||
          (bs.sourceUrl && x.sourceUrl === bs.sourceUrl) ||
          (bs.projectFile && (x.projectFile === bs.projectFile ||
            x.filePath === bs.projectFile)) ||
          (bs.filePath && (x.filePath === bs.filePath ||
            x.projectFile === bs.filePath)) ||
          (x.title === bs.title && x.fileName === bs.fileName && x.durationSec === bs.durationSec);
      });
      if (existing) {
        if (bs.note && !existing.note) existing.note = bs.note;
        soundIdByKey[bs.key] = existing.id;
        return;
      }
      var sound = {
        id: uid("sound"), title: bs.title,
        sourceType: bs.sourceType || "local",
        sourceUrl: bs.sourceUrl || null, localKey: bs.localKey || null,
        projectFile: bs.projectFile || bs.filePath || null,
        filePath: bs.filePath || bs.projectFile || null,
        fileSize: bs.fileSize || null,
        mimeType: bs.mimeType || "audio/mpeg", fileName: bs.fileName,
        durationSec: bs.durationSec != null ? bs.durationSec : null,
        volume: typeof bs.volume === "number" ? bs.volume : 1,
        pageId: pageIdByName(bs.pageName), hotkey: bs.hotkey || null,
        note: bs.note || "",
      };
      if (bs.dataBase64) {
        // Embedded sound from an older export: copy it into sounds/
        // when the folder is connected, else browser storage for now.
        var binary = atob(bs.dataBase64);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        var blob = new Blob([bytes], { type: sound.mimeType });
        sound.fileSize = blob.size;
        state.sounds.push(sound);
        soundIdByKey[bs.key] = sound.id;
        if (folderReady()) {
          return window.LCBStorage.writeAudioFile(blob, sound.fileName)
            .then(function (fileName) {
              sound.sourceType = "file";
              sound.localKey = null;
              sound.projectFile = fileName;
              sound.filePath = fileName;
              sound.fileName = fileName;
            });
        }
        sound.sourceType = "local";
        sound.localKey = uid("local");
        localUrls.set(sound.localKey, URL.createObjectURL(blob));
        return window.LCBStorage.putLocalSound(
          sound.localKey,
          new File([blob], sound.fileName, { type: sound.mimeType }),
          sound.mimeType, 0);
      }
      if (sound.sourceType === "github") {
        // File-only import: an older GitHub-linked entry becomes a
        // local reference to re-link from a file on this device.
        sound.sourceType = "local";
        sound.sourceUrl = null;
        sound.localKey = uid("local");
        // Counted as missing by the local check below.
      }
      state.sounds.push(sound);
      soundIdByKey[bs.key] = sound.id;
      if (sound.sourceType === "file" || sound.sourceType === "project") {
        if (folderReady()) {
          return window.LCBStorage.audioFileExists(soundFilePath(sound))
            .then(function (exists) { if (!exists) missing++; });
        }
        return;
      }
      if (sound.sourceType === "local" && sound.localKey) {
        return window.LCBStorage.getLocalSound(sound.localKey).then(function (blob) {
          if (blob) return;
          // The file may already sit in sounds/ under its file name.
          if (!folderReady()) { missing++; return; }
          return window.LCBStorage.audioFileExists(sound.fileName)
            .then(function (exists) {
              if (!exists) { missing++; return; }
              sound.sourceType = "file";
              sound.localKey = null;
              sound.projectFile = sound.fileName;
              sound.filePath = sound.fileName;
            });
        });
      }
    });
  });
  return chain.then(function () {
    var target = null;
    if (projectFile) {
      target = state.shows.find(function (x) { return x.projectFile === projectFile; });
    }
    if (!target) {
      var name = bundle.show.name;
      if (!projectFile && state.shows.some(function (x) { return x.name === name; })) {
        name += " (imported)";
      }
      target = { id: uid("show"), name: name, projectFile: projectFile || null };
      state.shows.push(target);
    } else {
      target.name = bundle.show.name;
    }
    state.cues = state.cues.filter(function (c) { return c.showId !== target.id; });
    var newCues = (bundle.cues || []).map(function (bc) {
      return {
        id: uid("cue"), showId: target.id,
        number: String(bc.number || "1"), kind: bc.kind === "video" ? "sound" : (bc.kind || "sound"),
        title: bc.title || "Cue", note: bc.note || "",
        soundId: bc.soundKey != null ? (soundIdByKey[bc.soundKey] || null) : null,
        targetCueId: null,
        waitSec: bc.waitSec != null ? bc.waitSec : null,
        volume: bc.volume != null ? bc.volume : null,
        loop: !!bc.loop, followMode: bc.followMode || "manual",
        followWaitSec: bc.followWaitSec || 3,
        fadeSec: bc.fadeSec || 2, fadeToVolume: bc.fadeToVolume || 0,
        countdownEnabled: !!bc.countdownEnabled,
        countdownSec: typeof bc.countdownSec === "number" ? bc.countdownSec : 10,
        countdownAutoRun: !!bc.countdownAutoRun,
        fadeInSec: typeof bc.fadeInSec === "number" ? bc.fadeInSec : 0,
        fadeOutSec: typeof bc.fadeOutSec === "number" ? bc.fadeOutSec : 0,
        crossfadeSec: typeof bc.crossfadeSec === "number" ? bc.crossfadeSec : 0,
        _targetIndex: bc.targetIndex,
      };
    });
    newCues.forEach(function (cue) {
      if (cue._targetIndex != null && newCues[cue._targetIndex]) {
        cue.targetCueId = newCues[cue._targetIndex].id;
      }
      delete cue._targetIndex;
      state.cues.push(cue);
    });
    if (Array.isArray(bundle.log)) {
      state.logEntries = state.logEntries.filter(function (entry) {
        return entry.showId !== target.id;
      });
      bundle.log.forEach(function (entry) {
        if (!entry || !entry.message) return;
        state.logEntries.push({
          id: uid("log"), showId: target.id,
          kind: entry.kind || "note", message: entry.message,
          cueNumber: entry.cueNumber || null,
          cueTitle: entry.cueTitle || null,
          note: entry.note || "",
          timecodeMs: entry.timecodeMs != null ? entry.timecodeMs : null,
          occurredAt: entry.occurredAt || Date.now(),
        });
      });
    }
    save();
    resolveLocalSounds();
    return { showId: target.id, missingLocal: missing };
  });
}
function importShowFile(file) {
  busy = "Importing " + file.name + "…";
  render();
  file.text().then(function (text) {
    return importBundle(JSON.parse(text), null);
  }).then(function (result) {
    busy = null;
    clearShowRuntime();
    state.selectedShowId = result.showId;
    save();
    view = "setup"; setupTab = "cues";
    showStatus("Imported show — cues ready in Setup." +
      (result.missingLocal
        ? " " + result.missingLocal + " sound file(s) are missing — re-link them in Setup so they copy into sounds/."
        : ""));
  }).catch(function (err) {
    busy = null;
    showStatus(err && err.message ? err.message : "Import failed. Try again.");
  });
}

// Add one file and cue it in the same step (Setup → Cue list).
function addFileAndCue(file) {
  var before = state.sounds.length;
  return addLocalFiles([file], null).then(function (errors) {
    if (errors.length) { showStatus(errors[0]); return errors; }
    var sound = state.sounds[state.sounds.length - 1];
    if (sound && state.sounds.length > before) addCue("sound", sound);
    return errors;
  });
}
// Add one file and attach it to an existing cue (cue inspector).
function addFileForCue(file, cueId) {
  var before = state.sounds.length;
  return addLocalFiles([file], null).then(function (errors) {
    if (errors.length) return errors;
    var sound = state.sounds[state.sounds.length - 1];
    var cue = cues().find(function (c) { return c.id === cueId; });
    if (sound && cue && state.sounds.length > before) {
      pushUndo();
      cue.soundId = sound.id;
      if (!cue.title.trim() || /^(Audio|Sound) cue$/.test(cue.title.trim())) {
        cue.title = sound.title;
      }
      save(); render();
      showStatus("Cue " + cue.number + " now plays “" + sound.title + "”.");
    }
    return errors;
  });
}

// ---------- download the app itself (.zip) ----------
// The same grouped files, zipped in the browser. Served over
// http(s) the app fetches its own files; on the hosted page the
// wrapper hands it a ready-made zip URL (window.LCB_ZIP_URL).
// Opened as a plain file, browsers block those fetches — but then
// the folder on disk already is the app.
var APP_FILES = [
  "index.html", "manifest.webmanifest", "sw.js", "README.md", "LICENSE",
  ".gitignore", "settings/settings.js", "settings/app-state.js",
  "theme/theme.css", "css/app.css", "js/device-storage.js",
  "js/file-helpers.js", "js/app-state.js", "js/playback.js",
  "js/library-and-cues.js", "js/project-files.js", "js/views.js",
  "js/controls.js", "sounds/README.md", "sounds/index.json",
  "sounds/.gitkeep", "cue-lists/README.md", "cue-lists/index.json",
  "cue-lists/example-show.cueboard.json", "icons/icon.svg",
];
var CRC_TABLE = (function () {
  var table = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  var crc = 0xffffffff;
  for (var i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zipStore(files) {
  var encoder = new TextEncoder();
  var chunks = [], central = [], offset = 0;
  var now = new Date();
  var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) |
    Math.floor(now.getSeconds() / 2);
  var dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
    ((now.getMonth() + 1) << 5) | now.getDate();
  files.forEach(function (file) {
    var nameBytes = encoder.encode(file.name);
    var crc = crc32(file.bytes);
    var local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, file.bytes.length, true);
    local.setUint32(22, file.bytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, file.bytes);
    var entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(12, dosTime, true);
    entry.setUint16(14, dosDate, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, file.bytes.length, true);
    entry.setUint32(24, file.bytes.length, true);
    entry.setUint16(28, nameBytes.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), nameBytes);
    offset += 30 + nameBytes.length + file.bytes.length;
  });
  var centralSize = central.reduce(function (sum, c) { return sum + c.length; }, 0);
  var end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob(
    chunks.concat(central, [new Uint8Array(end.buffer)]),
    { type: "application/zip" });
}
function iconPngBytes(size) {
  var canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  var ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(new Uint8Array());
  ctx.fillStyle = "#0b0b0f";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#2ee06f";
  ctx.beginPath();
  ctx.moveTo(size * 0.34, size * 0.24);
  ctx.lineTo(size * 0.34, size * 0.76);
  ctx.lineTo(size * 0.78, size * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f5b301";
  ctx.beginPath();
  ctx.arc(size * 0.24, size * 0.5, size * 0.055, 0, Math.PI * 2);
  ctx.fill();
  return new Promise(function (resolve) {
    canvas.toBlob(function (blob) {
      if (!blob) { resolve(new Uint8Array()); return; }
      blob.arrayBuffer().then(function (buf) {
        resolve(new Uint8Array(buf));
      });
    }, "image/png");
  });
}
function downloadAppZip() {
  if (window.LCB_ZIP_URL) {
    var link = document.createElement("a");
    link.href = window.LCB_ZIP_URL;
    link.download = "live-cue-board.zip";
    document.body.appendChild(link);
    link.click();
    link.remove();
    showStatus("Downloading live-cue-board.zip — unzip it and open index.html in Chrome.");
    return;
  }
  if (!canReadProjectFiles()) {
    showStatus("This copy already is the app folder. The ZIP is the " +
      "live-cue-board download on GitHub (Releases).");
    return;
  }
  busy = "Building live-cue-board.zip…";
  render();
  Promise.all(APP_FILES.map(function (path) {
    return fetch(path, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("Could not read " + path);
      return res.arrayBuffer();
    }).then(function (buf) {
      return { name: "live-cue-board/" + path, bytes: new Uint8Array(buf) };
    }).catch(function () {
      // sounds/.gitkeep and friends may not be served; keep the zip
      // complete with an empty placeholder instead of failing.
      return { name: "live-cue-board/" + path, bytes: new Uint8Array() };
    });
  })).then(function (files) {
    return Promise.all([iconPngBytes(192), iconPngBytes(512)])
      .then(function (icons) {
        files.push(
          { name: "live-cue-board/icons/icon-192.png", bytes: icons[0] },
          { name: "live-cue-board/icons/icon-512.png", bytes: icons[1] });
        return zipStore(files);
      });
  }).then(function (blob) {
    busy = null;
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "live-cue-board.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    showStatus("Downloading live-cue-board.zip — unzip it and open index.html in Chrome.");
  }).catch(function (err) {
    busy = null;
    showStatus(err && err.message ? err.message : "The ZIP could not be built here.");
  });
}
