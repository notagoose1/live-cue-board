# cue-lists/

Project shows (`.cueboard.json`) that ship with the app. Export a show
from the app (**Settings → Export show**), save the file here, and list
it in `index.json`:

```json
{ "shows": ["example-show.cueboard.json", "follies-2026.cueboard.json"] }
```

The app reads this folder at load, on **⟳ Rescan files**, and by a light
poll when served over http(s), so edits appear live. Project shows
refresh from their file on rescan — duplicate one in Setup → Shows for an
editable local copy.

A show file contains the cue order, levels, pages, and sound references:
GitHub sounds travel as links, device sounds as references (re-link the
file on a new device), and only legacy uploaded sounds are embedded.

`example-show.cueboard.json` is a minimal template showing the format.
