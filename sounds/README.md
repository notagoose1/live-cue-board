# sounds/

Project sound files served with the app. Drop audio files in this folder
and list each one in `index.json`:

```json
{
  "sounds": [
    { "file": "big-hit.wav", "title": "Big Hit", "page": "Act 1", "volume": 0.9, "hotkey": "B" }
  ]
}
```

`title`, `page`, `volume` (0..1), and `hotkey` are optional. The app reads
this folder at load, on **⟳ Rescan files**, and by a light poll when
served over http(s), so edits appear live. A project sound that has
loaded once is cached and keeps playing offline.

You can also add a repo sound in the app with **Add sounds → From
GitHub**, pasting its raw link, for example:

`https://raw.githubusercontent.com/<you>/live-cue-board/main/sounds/big-hit.wav`

Notes:

- GitHub repo files must be **100 MB or smaller**. For bigger files, attach
  them to a GitHub **Release** (up to 2 GB per file) or track them with
  **Git LFS**, and paste the Release download / LFS media link instead.
- GitHub sounds stream when played, so they need internet.
- For offline shows, prefer **From this device** in the app: the file is
  stored on the device at any size and plays with no network. Those files
  do not need to live in this folder.
