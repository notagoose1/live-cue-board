// File-system storage for Live Cue Board.
//
// The real store is the app folder the operator picks in Chrome:
//   sounds/                 audio files added in the app
//   sounds/index.json       catalog of those audio files
//   settings/app-state.js   settings, shows, cues, pages, sound metadata
//   settings/app-state.json same state, as plain JSON
//
// app-state.js is a script (not fetched JSON) so opening index.html as a
// plain file can load it back. Browsers cannot write to a folder until
// the operator picks it and grants access, so localStorage/IndexedDB
// remain only as a mirror/fallback: unsaved work survives, older
// browser-stored sounds migrate into sounds/ when the folder connects,
// and browsers without a folder picker still run.
(function () {
  "use strict";
  var STATE_KEY = "live-cue-board-state-v1";
  var DB_NAME = "live-cue-board-sounds";
  var STORE = "files";
  var HANDLE_STORE = "handles";
  var HANDLE_KEY = "app-folder";
  var dbPromise = null;

  var folder = {
    supported: typeof window.showDirectoryPicker === "function",
    handle: null,
    name: null,
    permission: typeof window.showDirectoryPicker === "function"
      ? "none" : "unsupported",
    error: null,
    lastSavedAt: null,
    pendingSave: false,
    writesEnabled: false,
  };
  var folderListeners = [];
  var pendingState = null; // {savedAt, stateText, jsonText, indexText}
  var stateWriteTimer = null;
  var writeChain = Promise.resolve();

  function folderStatus() {
    return {
      supported: folder.supported,
      name: folder.name,
      permission: folder.permission,
      connected: folder.permission === "granted" && !!folder.handle,
      error: folder.error,
      lastSavedAt: folder.lastSavedAt,
      pendingSave: folder.pendingSave,
    };
  }
  function emitFolderStatus() {
    var status = folderStatus();
    folderListeners.forEach(function (listener) {
      try { listener(status); } catch (e) { /* listener errors stay local */ }
    });
  }
  function onFolderStatus(listener) {
    folderListeners.push(listener);
  }
  function setFolderError(err) {
    folder.error = err && err.message ? err.message : String(err || "");
    emitFolderStatus();
  }

  // ---------- browser mirror / fallback state ----------
  function loadStateRecord() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.state && Array.isArray(parsed.state.shows)) {
        return { state: parsed.state, savedAt: parsed.savedAt || 0 };
      }
      if (parsed && Array.isArray(parsed.shows)) {
        return { state: parsed, savedAt: 0 }; // legacy unwrapped state
      }
    } catch (e) { /* fall through to the file/default state */ }
    return null;
  }
  function loadState() {
    var record = loadStateRecord();
    return record ? record.state : null;
  }
  function saveStateMirror(state, savedAt) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        savedAt: savedAt || 0,
        state: state,
      }));
    } catch (e) {
      // The folder file is the real store once connected; if the mirror
      // fails the app still runs this session.
    }
  }
  function saveState(state, savedAt) {
    saveStateMirror(state, savedAt);
    scheduleStateFileWrite(state, savedAt);
  }

  // ---------- IndexedDB (fallback sounds + remembered folder handle) ----------
  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        var request = indexedDB.open(DB_NAME, 2);
        request.onupgradeneeded = function () {
          var db = request.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE);
          }
          if (!db.objectStoreNames.contains(HANDLE_STORE)) {
            db.createObjectStore(HANDLE_STORE);
          }
        };
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () {
          reject(request.error || new Error("Local storage is unavailable."));
        };
      });
    }
    return dbPromise;
  }
  function idb(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        reject(request.error || new Error("Local storage failed."));
      };
    });
  }
  function idbGet(store, key) {
    return openDb().then(function (db) {
      return idb(db.transaction(store, "readonly").objectStore(store).get(key));
    });
  }
  function idbPut(store, key, value) {
    return openDb().then(function (db) {
      return idb(db.transaction(store, "readwrite").objectStore(store).put(value, key));
    });
  }
  function idbDelete(store, key) {
    return openDb().then(function (db) {
      return idb(db.transaction(store, "readwrite").objectStore(store).delete(key));
    });
  }

  function fmtFileSize(bytes) {
    if (bytes == null || !isFinite(bytes) || bytes < 0) return "";
    if (bytes < 1024) return bytes + " B";
    var units = ["KB", "MB", "GB", "TB"];
    var value = bytes / 1024;
    var unit = units[0];
    for (var i = 1; i < units.length && value >= 1024; i++) {
      value /= 1024;
      unit = units[i];
    }
    return (value >= 100 ? value.toFixed(0) : value.toFixed(1)) + " " + unit;
  }

  function storageEstimate() {
    if (!navigator.storage || !navigator.storage.estimate) {
      return Promise.resolve(null);
    }
    return navigator.storage.estimate().then(function (est) {
      if (!est.quota) return null;
      return {
        usage: est.usage || 0,
        quota: est.quota,
        available: Math.max(0, est.quota - (est.usage || 0)),
      };
    }).catch(function () { return null; });
  }

  function tooBig(file, available) {
    return new Error(
      file.name + " is " + fmtFileSize(file.size) +
      ", but this device/browser only has " + fmtFileSize(available) +
      " of storage free. Free up space on this device, then add the file again."
    );
  }

  // Fallback only: used before a folder is connected, in browsers with
  // no folder picker, and for sounds stored by older versions. Those
  // sounds are copied into sounds/ when the app folder connects.
  function putLocalSound(localKey, file, mimeType, replacingBytes) {
    return storageEstimate().then(function (estimate) {
      if (estimate && file.size > estimate.available + (replacingBytes || 0)) {
        throw tooBig(file, estimate.available + (replacingBytes || 0));
      }
      var persist = navigator.storage && navigator.storage.persist
        ? navigator.storage.persist().catch(function () {})
        : Promise.resolve();
      return persist.then(function () {
        return idbPut(STORE, localKey, {
          blob: file,
          fileName: file.name,
          mimeType: mimeType,
          fileSize: file.size,
          updatedAt: Date.now(),
        });
      }).catch(function (err) {
        if (err && err.name === "QuotaExceededError") {
          return storageEstimate().then(function (fresh) {
            throw tooBig(file, fresh ? fresh.available : 0);
          });
        }
        throw err;
      });
    });
  }

  function getLocalSound(localKey) {
    return idbGet(STORE, localKey).then(function (record) {
      return record ? record.blob : null;
    }).catch(function () { return null; });
  }

  function deleteLocalSound(localKey) {
    return idbDelete(STORE, localKey).catch(function () {});
  }

  // ---------- app folder (File System Access API) ----------
  function queryFolderPermission(handle) {
    if (!handle || typeof handle.queryPermission !== "function") {
      return Promise.resolve("granted");
    }
    return handle.queryPermission({ mode: "readwrite" });
  }
  function requestFolderPermission(handle) {
    if (!handle || typeof handle.requestPermission !== "function") {
      return Promise.resolve("granted");
    }
    return handle.requestPermission({ mode: "readwrite" });
  }
  function ensureFolderDirs(handle) {
    return Promise.all([
      handle.getDirectoryHandle("sounds", { create: true }),
      handle.getDirectoryHandle("settings", { create: true }),
    ]).then(function (dirs) {
      return { sounds: dirs[0], settings: dirs[1] };
    });
  }
  function validateAppFolder(handle) {
    // Audio plays by relative path (sounds/…), so the picked folder has
    // to be the app folder itself — the one containing index.html.
    return handle.getFileHandle("index.html").then(function () {
      return ensureFolderDirs(handle);
    }).catch(function () {
      throw new Error(
        "That folder does not contain index.html. Choose the live-cue-board " +
        "folder you unzipped — the one with index.html in it."
      );
    });
  }
  function adoptFolder(handle, permission) {
    folder.handle = handle;
    folder.name = handle ? handle.name : null;
    folder.permission = permission;
    folder.error = null;
    folder.writesEnabled = false; // app enables after comparing state files
    emitFolderStatus();
    return folderStatus();
  }

  function initFolder() {
    if (!folder.supported) return Promise.resolve(folderStatus());
    return idbGet(HANDLE_STORE, HANDLE_KEY).then(function (handle) {
      if (!handle) return folderStatus();
      return queryFolderPermission(handle).then(function (permission) {
        return adoptFolder(handle, permission);
      });
    }).catch(function () {
      return folderStatus();
    });
  }

  function chooseFolder() {
    if (!folder.supported) {
      return Promise.reject(new Error(
        "This browser cannot write to a folder. Open the app in Chrome " +
        "to store audio and settings in the app folder."
      ));
    }
    return window.showDirectoryPicker({
      id: "live-cue-board",
      mode: "readwrite",
    }).then(function (handle) {
      return validateAppFolder(handle).then(function () {
        return queryFolderPermission(handle).then(function (permission) {
          if (permission !== "granted") {
            return requestFolderPermission(handle);
          }
          return permission;
        }).then(function (permission) {
          if (permission !== "granted") {
            throw new Error(
              "Folder access was not granted, so audio and settings " +
              "cannot be saved into the app folder yet."
            );
          }
          return idbPut(HANDLE_STORE, HANDLE_KEY, handle)
            .catch(function () { /* handle memory is best-effort */ })
            .then(function () { return adoptFolder(handle, permission); });
        });
      });
    });
  }

  function reconnectFolder() {
    if (!folder.handle) return chooseFolder();
    return requestFolderPermission(folder.handle).then(function (permission) {
      if (permission !== "granted") {
        folder.permission = permission;
        emitFolderStatus();
        throw new Error(
          "Folder access was not granted, so audio and settings " +
          "cannot be saved into the app folder yet."
        );
      }
      return validateAppFolder(folder.handle).then(function () {
        return adoptFolder(folder.handle, permission);
      });
    });
  }

  function disconnectFolder() {
    folder.handle = null;
    folder.name = null;
    folder.permission = folder.supported ? "none" : "unsupported";
    folder.error = null;
    folder.writesEnabled = false;
    emitFolderStatus();
    return idbDelete(HANDLE_STORE, HANDLE_KEY).catch(function () {})
      .then(function () { return folderStatus(); });
  }

  function requireFolder() {
    if (!folder.handle || folder.permission !== "granted") {
      throw new Error(
        "Choose the app folder first so this can be saved into sounds/ " +
        "and settings/ on disk."
      );
    }
    return folder.handle;
  }
  function enqueueWrite(job) {
    var run = writeChain.then(job);
    writeChain = run.catch(function () {});
    return run;
  }
  function writeFile(dirHandle, name, data) {
    return dirHandle.getFileHandle(name, { create: true }).then(function (fileHandle) {
      return fileHandle.createWritable().then(function (writable) {
        return writable.write(data).then(function () {
          return writable.close();
        });
      });
    });
  }

  function soundsIndexText(state) {
    var pageName = {};
    (state.pages || []).forEach(function (page) { pageName[page.id] = page.name; });
    var seen = {};
    var sounds = [];
    (state.sounds || []).forEach(function (sound) {
      if (sound.sourceType !== "file" && sound.sourceType !== "project") return;
      var file = sound.filePath || sound.projectFile || sound.fileName;
      if (!file || seen[file]) return;
      seen[file] = true;
      sounds.push({
        file: file,
        title: sound.title,
        page: sound.pageId ? (pageName[sound.pageId] || null) : null,
        volume: sound.volume,
        hotkey: sound.hotkey || null,
      });
    });
    return JSON.stringify({ sounds: sounds }, null, 2) + "\n";
  }

  function scheduleStateFileWrite(state, savedAt) {
    var wrapper = { version: 1, savedAt: savedAt || 0, state: state };
    var json = JSON.stringify(wrapper, null, 2);
    pendingState = {
      savedAt: savedAt || 0,
      stateText:
        "// Live Cue Board saved settings, shows, cues, and sound list.\n" +
        "// Written by the app when its folder is connected. Audio files\n" +
        "// live in ../sounds/. Edit settings.js for starting defaults.\n" +
        "window.LIVE_CUE_BOARD_SAVED_STATE = " +
        json.replace(/</g, "\\u003c") + ";\n",
      jsonText: json + "\n",
      indexText: soundsIndexText(state),
    };
    folder.pendingSave = true;
    emitFolderStatus();
    if (stateWriteTimer) clearTimeout(stateWriteTimer);
    stateWriteTimer = setTimeout(function () {
      stateWriteTimer = null;
      flushFolderWrites();
    }, 250);
  }

  function flushFolderWrites() {
    if (!pendingState || !folder.writesEnabled ||
        !folder.handle || folder.permission !== "granted") {
      return Promise.resolve(false);
    }
    var pending = pendingState;
    pendingState = null;
    return enqueueWrite(function () {
      return ensureFolderDirs(folder.handle).then(function (dirs) {
        return writeFile(dirs.settings, "app-state.js", pending.stateText)
          .then(function () {
            return writeFile(dirs.settings, "app-state.json", pending.jsonText);
          })
          .then(function () {
            return writeFile(dirs.sounds, "index.json", pending.indexText);
          });
      });
    }).then(function () {
      folder.lastSavedAt = pending.savedAt;
      folder.pendingSave = !!pendingState;
      folder.error = null;
      emitFolderStatus();
      return true;
    }).catch(function (err) {
      // Keep the newest unsaved state queued for the next attempt; the
      // localStorage mirror already has it either way.
      if (!pendingState) pendingState = pending;
      folder.pendingSave = true;
      setFolderError(new Error(
        "Could not save settings into the app folder: " +
        (err && err.message ? err.message : err)
      ));
      return false;
    });
  }

  function setFolderWritesEnabled(enabled) {
    folder.writesEnabled = !!enabled;
    if (enabled) return flushFolderWrites();
    return Promise.resolve(false);
  }

  function parseStateRecord(text) {
    var trimmed = String(text || "").trim();
    if (!trimmed) return null;
    var jsonText = trimmed;
    var marker = trimmed.indexOf("window.LIVE_CUE_BOARD_SAVED_STATE");
    if (marker >= 0) {
      var equals = trimmed.indexOf("=", marker);
      if (equals >= 0) {
        jsonText = trimmed.slice(equals + 1).trim().replace(/;\s*$/, "");
      }
    }
    var parsed = JSON.parse(jsonText);
    if (!parsed) return null;
    if (parsed.state && Array.isArray(parsed.state.shows)) {
      return { state: parsed.state, savedAt: parsed.savedAt || 0 };
    }
    if (Array.isArray(parsed.shows)) return { state: parsed, savedAt: 0 };
    throw new Error("settings/app-state.js does not contain a saved show state.");
  }

  function readStateFile() {
    var handle = requireFolder();
    return handle.getDirectoryHandle("settings").then(function (settingsDir) {
      return settingsDir.getFileHandle("app-state.js").then(function (fileHandle) {
        return fileHandle.getFile();
      }).then(function (file) {
        return file.text();
      }).then(parseStateRecord).catch(function (err) {
        if (err && err.name === "NotFoundError") {
          return settingsDir.getFileHandle("app-state.json")
            .then(function (fileHandle) { return fileHandle.getFile(); })
            .then(function (file) { return file.text(); })
            .then(parseStateRecord)
            .catch(function (jsonErr) {
              if (jsonErr && jsonErr.name === "NotFoundError") return null;
              throw jsonErr;
            });
        }
        throw err;
      });
    }).catch(function (err) {
      if (err && err.name === "NotFoundError") return null;
      throw new Error(
        "Could not read settings/app-state.js in the app folder: " +
        (err && err.message ? err.message : err)
      );
    });
  }

  function safeAudioFileName(fileName) {
    var clean = String(fileName || "sound")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
    return clean || "sound";
  }
  function uniqueAudioName(soundsDir, fileName) {
    var clean = safeAudioFileName(fileName);
    var dot = clean.lastIndexOf(".");
    var base = dot > 0 ? clean.slice(0, dot) : clean;
    var ext = dot > 0 ? clean.slice(dot) : "";
    function attempt(name, n) {
      return soundsDir.getFileHandle(name).then(function () {
        return attempt(base + " (" + n + ")" + ext, n + 1);
      }).catch(function (err) {
        if (err && err.name === "NotFoundError") return name;
        throw err;
      });
    }
    return attempt(clean, 2);
  }

  // Copies an audio file into sounds/ and returns its file name there.
  function writeAudioFile(file, fileName) {
    var handle = requireFolder();
    return enqueueWrite(function () {
      return handle.getDirectoryHandle("sounds", { create: true })
        .then(function (soundsDir) {
          return uniqueAudioName(soundsDir, fileName || file.name)
            .then(function (name) {
              return writeFile(soundsDir, name, file).then(function () {
                return name;
              });
            });
        });
    }).catch(function (err) {
      setFolderError(err);
      throw err;
    });
  }

  function audioFileExists(fileName) {
    if (!folder.handle || folder.permission !== "granted" || !fileName) {
      return Promise.resolve(false);
    }
    var parts = String(fileName).split("/").filter(Boolean);
    var name = parts.pop();
    var dirPromise = folder.handle.getDirectoryHandle("sounds");
    parts.forEach(function (part) {
      dirPromise = dirPromise.then(function (dir) {
        return dir.getDirectoryHandle(part);
      });
    });
    return dirPromise.then(function (dir) {
      return dir.getFileHandle(name);
    }).then(function () { return true; })
      .catch(function () { return false; });
  }

  // Reads an audio file out of sounds/ so it can play from memory.
  // This is how folder audio plays on the hosted page too, where a
  // relative sounds/ path does not exist.
  function getAudioFile(fileName) {
    if (!folder.handle || folder.permission !== "granted" || !fileName) {
      return Promise.resolve(null);
    }
    var parts = String(fileName).split("/").filter(Boolean);
    var name = parts.pop();
    var dirPromise = folder.handle.getDirectoryHandle("sounds");
    parts.forEach(function (part) {
      dirPromise = dirPromise.then(function (dir) {
        return dir.getDirectoryHandle(part);
      });
    });
    return dirPromise.then(function (dir) {
      return dir.getFileHandle(name);
    }).then(function (fileHandle) {
      return fileHandle.getFile();
    }).catch(function () { return null; });
  }

  function deleteAudioFile(fileName) {
    if (!folder.handle || folder.permission !== "granted" || !fileName) {
      return Promise.resolve(false);
    }
    var parts = String(fileName).split("/").filter(Boolean);
    var name = parts.pop();
    return enqueueWrite(function () {
      var dirPromise = folder.handle.getDirectoryHandle("sounds");
      parts.forEach(function (part) {
        dirPromise = dirPromise.then(function (dir) {
          return dir.getDirectoryHandle(part);
        });
      });
      return dirPromise.then(function (dir) {
        return dir.removeEntry(name);
      }).then(function () { return true; });
    }).catch(function () { return false; });
  }

  window.LCBStorage = {
    loadState: loadState,
    loadStateRecord: loadStateRecord,
    saveState: saveState,
    saveStateMirror: saveStateMirror,
    putLocalSound: putLocalSound,
    getLocalSound: getLocalSound,
    deleteLocalSound: deleteLocalSound,
    storageEstimate: storageEstimate,
    fmtFileSize: fmtFileSize,
    folderStatus: folderStatus,
    onFolderStatus: onFolderStatus,
    initFolder: initFolder,
    chooseFolder: chooseFolder,
    reconnectFolder: reconnectFolder,
    disconnectFolder: disconnectFolder,
    readStateFile: readStateFile,
    setFolderWritesEnabled: setFolderWritesEnabled,
    flushFolderWrites: flushFolderWrites,
    writeAudioFile: writeAudioFile,
    getAudioFile: getAudioFile,
    audioFileExists: audioFileExists,
    deleteAudioFile: deleteAudioFile,
  };
})();
