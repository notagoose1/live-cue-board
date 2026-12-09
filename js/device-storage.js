// Local storage for Live Cue Board.
// - App state (shows, cues, pages, sound metadata, settings): localStorage
// - Sound files picked from the device: IndexedDB, played from there.
//   They are never uploaded, so there is no upload size cap; the only
//   limit is the storage this device/browser actually has.
(function () {
  "use strict";
  var STATE_KEY = "live-cue-board-state-v1";
  var DB_NAME = "live-cue-board-sounds";
  var STORE = "files";
  var dbPromise = null;

  function loadState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {
      // Metadata is small; if this fails the app still runs this session.
    }
  }

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        var request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = function () {
          request.result.createObjectStore(STORE);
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
      " of storage free. Free up space, or host it on GitHub (Release/LFS) and add the link instead."
    );
  }

  function putLocalSound(localKey, file, mimeType, replacingBytes) {
    return storageEstimate().then(function (estimate) {
      if (estimate && file.size > estimate.available + (replacingBytes || 0)) {
        throw tooBig(file, estimate.available + (replacingBytes || 0));
      }
      var persist = navigator.storage && navigator.storage.persist
        ? navigator.storage.persist().catch(function () {})
        : Promise.resolve();
      return persist.then(openDb).then(function (db) {
        return idb(db.transaction(STORE, "readwrite").objectStore(STORE).put({
          blob: file,
          fileName: file.name,
          mimeType: mimeType,
          fileSize: file.size,
          updatedAt: Date.now(),
        }, localKey));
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
    return openDb().then(function (db) {
      return idb(db.transaction(STORE, "readonly").objectStore(STORE).get(localKey));
    }).then(function (record) {
      return record ? record.blob : null;
    }).catch(function () { return null; });
  }

  function deleteLocalSound(localKey) {
    return openDb().then(function (db) {
      return idb(db.transaction(STORE, "readwrite").objectStore(STORE).delete(localKey));
    }).catch(function () {});
  }

  window.LCBStorage = {
    loadState: loadState,
    saveState: saveState,
    putLocalSound: putLocalSound,
    getLocalSound: getLocalSound,
    deleteLocalSound: deleteLocalSound,
    storageEstimate: storageEstimate,
    fmtFileSize: fmtFileSize,
  };
})();
