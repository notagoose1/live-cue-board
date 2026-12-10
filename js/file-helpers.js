// Audio file helpers. Adding sounds is file-only: files picked
// from this device, or project files in sounds/. MP4/MOV/WebM
// containers are accepted for their audio track only; playback
// is audio-only, with no video shown.
(function () {
  "use strict";
  var EXT_MIME = {
    mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac",
    ogg: "audio/ogg", oga: "audio/ogg", webm: "audio/webm", flac: "audio/flac",
    opus: "audio/opus", aif: "audio/aiff", aiff: "audio/aiff", caf: "audio/x-caf",
    mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime",
  };

  function mimeForFileName(fileName) {
    var ext = (fileName.split(".").pop() || "").toLowerCase();
    return EXT_MIME[ext] || null;
  }

  // Size of a same-origin project sound file, for its tile label.
  function probeRemoteSize(url) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (controller) setTimeout(function () { controller.abort(); }, 4000);
    return fetch(url, { method: "HEAD", signal: controller ? controller.signal : undefined }).then(function (res) {
      var length = Number(res.headers.get("content-length"));
      return res.ok && isFinite(length) && length > 0 ? length : null;
    }).catch(function () { return null; });
  }

  window.LCBFiles = {
    EXT_MIME: EXT_MIME,
    mimeForFileName: mimeForFileName,
    probeRemoteSize: probeRemoteSize,
  };
})();
