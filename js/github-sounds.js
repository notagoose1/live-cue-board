// GitHub sound links. Only links that serve audio bytes play:
//   raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>     repo files (<=100 MB)
//   media.githubusercontent.com/media/<owner>/<repo>/<ref>/<path>  Git LFS
//   github.com/<owner>/<repo>/releases/download/<tag>/<file>  Release asset (>100 MB)
// A github.com file page (…/blob/…) is converted to its raw URL.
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

  function parseGitHubSoundUrl(raw) {
    var parsed;
    try {
      parsed = new URL(String(raw).trim());
    } catch (e) {
      throw new Error("That is not a valid link. Paste the full GitHub URL.");
    }
    if (parsed.protocol !== "https:") {
      throw new Error("GitHub sound links have to start with https://");
    }
    var parts = parsed.pathname.split("/").filter(Boolean);
    var fileName = parts.length ? decodeURIComponent(parts[parts.length - 1]) : "";
    var mimeType = mimeForFileName(fileName);
    if (!mimeType) {
      throw new Error(
        '"' + (fileName || "That link") + '" does not end in a known audio extension (mp3, wav, m4a, ogg, flac…).'
      );
    }
    var ok =
      (parsed.hostname === "raw.githubusercontent.com" && parts.length >= 4) ||
      (parsed.hostname === "media.githubusercontent.com" && parts[0] === "media" && parts.length >= 5) ||
      (parsed.hostname === "github.com" && parts.length >= 6 &&
        parts[2] === "releases" && parts[3] === "download");
    if (ok) return { url: parsed.toString(), fileName: fileName, mimeType: mimeType };
    if (parsed.hostname === "github.com" && parts.length >= 5 &&
        (parts[2] === "blob" || parts[2] === "raw")) {
      return {
        url: "https://raw.githubusercontent.com/" + parts[0] + "/" + parts[1] +
          "/" + parts.slice(3).join("/"),
        fileName: fileName,
        mimeType: mimeType,
      };
    }
    throw new Error(
      "Paste a GitHub raw link, an LFS media link, or a Release download link — a normal github.com file page will not play."
    );
  }

  function probeRemoteSize(url) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (controller) setTimeout(function () { controller.abort(); }, 4000);
    return fetch(url, { method: "HEAD", signal: controller ? controller.signal : undefined }).then(function (res) {
      var length = Number(res.headers.get("content-length"));
      return res.ok && isFinite(length) && length > 0 ? length : null;
    }).catch(function () { return null; });
  }

  window.LCBGitHub = {
    EXT_MIME: EXT_MIME,
    mimeForFileName: mimeForFileName,
    parseGitHubSoundUrl: parseGitHubSoundUrl,
    probeRemoteSize: probeRemoteSize,
  };
})();
