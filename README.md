# Live Cue Board

A local-first cue soundboard for live shows — numbered cues, a big GO
button, soundboard tiles with hotkeys, and sounds that **stay on your
device at any size**. No upload, no 25 MB cap, and it keeps working with
no network after the first load.

Open source (MIT). Plain HTML/CSS/JavaScript in grouped, readable files —
**no build step**. Edit the source directly, reload, and it runs.

## Download and run

### Option A — ZIP (simplest)

1. On GitHub, open the **Releases** page and download `live-cue-board.zip`
   (or use **Code → Download ZIP**).
2. Unzip it. The unzipped `live-cue-board` folder **is** the app — keep
   its folders together.
3. Open `index.html` in Chrome:
   - **Chromebook:** Files app → right-click the ZIP → *Extract all* →
     open the folder → right-click `index.html` → *Open with → Chrome*.
   - **Windows:** right-click the ZIP → *Extract All* → open the folder →
     right-click `index.html` → *Open with → Google Chrome*.
   - **Mac:** double-click the ZIP → open the folder → right-click
     `index.html` → *Open With → Google Chrome*.
4. Add sounds with the **+** button. Files you pick are stored on that
   device and play from there, offline, at any size.

### On a phone / iPad

Do **not** unzip the ZIP on the phone and open `index.html` from the
Files app — phone file viewers block the app's other files, so it opens
blank or does nothing. Instead:

1. Open the app's **GitHub Pages link** in Chrome (Android) or Safari
   (iPhone/iPad). The repo owner enables it once: repo **Settings →
   Pages → Deploy from a branch → `main` / root**. On a free GitHub
   account the repo has to be **public** for Pages to serve it.
2. Android Chrome: tap **Install app** (in the app header or the ⋮
   menu). iPhone/iPad Safari: **Share → Add to Home Screen**.
3. Open it from the home-screen icon. After that first load it runs
   offline, and sounds you add stay on the phone.

No Pages link yet? Use the Muse **Follies Soundboard** app on the
phone — same cue board, nothing to install.

### Option B — install as an app (offline + home-screen icon)

Browsers only offer **Install app** when the folder is served over
https or localhost (a plain `file://` page runs fine, but cannot install
or cache itself for offline reopening). Either:

- **GitHub Pages:** push this folder to the `live-cue-board` repo, enable
  Pages (Settings → Pages → deploy from branch), open the Pages URL in
  Chrome, then use the install icon in the address bar (or the in-app
  **Install app** button when it appears).
- **Local server:** in the unzipped folder run
  `python3 -m http.server 8000` (Mac/Chromebook Linux) or
  `py -m http.server 8000` (Windows), open `http://localhost:8000` in
  Chrome, then install from the address bar.

After that first load the app opens and plays with or without network:
the app shell is cached by the service worker, your shows/cues/settings
live on the device, and device sounds play from local storage. The badge
in the header shows **● Offline ready** and how many sounds play offline.

## Using it

- **Shows** (top corner) — switch, create, or delete shows from
  anywhere. Deleting a show removes its cue list; library sounds stay.
- **? Help** (top corner) — a step-by-step walkthrough of the app;
  each step opens the part it describes.
- **Show** — GO (or Spacebar) fires the standby cue in order.
  **Enter** undoes the last GO if a cue fires by accident.
  **Backspace / Escape** panic-stops everything. The cue-control
  panel shows the show **timecode** (starts on the first GO;
  **Reset TC** zeroes just the clock). Lock the show so editing
  can't be tapped mid-performance; hold to unlock.
- **Soundboard** — tap tiles to play/stop. Each tile's **⚙ cogwheel**
  sets its name, volume, page, trigger key, and source.
- **Setup** — build the cue list (sound, wait, manual hold, fade, stop,
  pause; follow modes: next on GO / now / at end / after a pause),
  manage the sound library, pages, and shows.
- **Settings** — theme, layout (computer/mobile), font and app size,
  volumes, shortcuts, storage/offline status, export/import.

### Big sounds

Adding sounds is **file-only**. **From this device**: any size, stored
in the browser on that device, plays offline. The only limit is the
device/browser storage actually free — the app shows it and warns
only then. MP4/MOV/WebM files work too — only their audio track
plays; the app is audio-only.

## Editing the files (no rebuild)

The app re-reads its project files at load, when you press
**⟳ Rescan files**, and by a light poll while served over http(s) — so
edits appear live. Grouped layout, one clear job per folder/file:

| Path | What it controls | Safe to edit? |
| --- | --- | --- |
| `settings/settings.js` | App name, starting theme/layout, volumes, font/app size, shortcuts, show-mode defaults | Yes — main tweak file |
| `theme/theme.css` | All colors (dark + light) | Yes |
| `sounds/` | Project sound files served with the app; list them in `sounds/index.json` (`file`, `title`, `page`, `volume`, `hotkey`) | Yes |
| `cue-lists/` | Project shows (`.cueboard.json`); list them in `cue-lists/index.json` | Yes |
| `css/app.css` | Layout and component styles | Yes, if you know CSS |
| `index.html` | Page shell; loads the files above | Carefully |
| `js/app-state.js` | State, settings, shared helpers | App code |
| `js/playback.js` | GO / cue playback engine | App code |
| `js/library-and-cues.js` | Adding sounds, cue edits, export/import | App code |
| `js/project-files.js` | Live re-reading of settings/sounds/cue-lists/theme | App code |
| `js/views.js` | Rendering show/board/setup/settings/dialogs | App code |
| `js/controls.js` | Buttons, keyboard, startup | App code |
| `js/device-storage.js` | On-device storage (IndexedDB + localStorage) | App code |
| `js/file-helpers.js` | Audio file types (MP4/MOV/WebM = audio only) | App code |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installable PWA + offline caching | Bump `CACHE_VERSION` in `sw.js` after changing app code |

Notes:

- In-app Settings changes are stored on the device and override
  `settings/settings.js` starting defaults; editing that file while the
  app is open (served over http) applies the new values live.
- Project shows from `cue-lists/` refresh from their file on rescan.
  Duplicate one in Setup → Shows if you want an editable local copy.
- Exported show files (`.cueboard.json`) can be dropped into
  `cue-lists/` and listed in `cue-lists/index.json` to ship with the app.

## License

MIT — see `LICENSE`. Use it, change it, ship your version.
