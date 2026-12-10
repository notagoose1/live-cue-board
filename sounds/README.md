# sounds/

Audio files for the app live in this folder.

Adding sounds in the app copies each file here: connect the app
folder first (**Choose app folder** in Chrome), then use
**Add audio → From this device**. The app also keeps `index.json`
updated as a catalog of the sounds in this folder:

```json
{
  "sounds": [
    { "file": "big-hit.wav", "title": "Big Hit", "page": "Act 1", "volume": 0.9, "hotkey": "B" }
  ]
}
```

You can also drop audio files in this folder yourself and list each
one in `index.json`. `title`, `page`, `volume` (0..1), and `hotkey`
are optional. When served over http(s), the app reads this folder at
load, on **⟳ Rescan files**, and by a light poll, so edits appear
live. Opened as a plain file, sounds play straight from this folder.

Settings, shows, and cues save to `../settings/app-state.js`.
MP4/MOV/WebM files play just their audio track.
