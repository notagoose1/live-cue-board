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

Adding sounds in the app is file-only: **Add audio → From this
device** stores the file on that device at any size and plays it with
no network. Those files do not need to live in this folder. This
folder is for project sounds that ship with the app itself.
MP4/MOV/WebM files play just their audio track.
