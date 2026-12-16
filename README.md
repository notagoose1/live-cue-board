# Live Cue Board

A soundboard for live shows. Add your sounds, put them in cue order,
and play them during the show.

I built this because I didn't want to pay for anything and nothing was open source, and I was running school plays with nothing cause I was stuck on a Chromebook. Now I've shared the project and I'm updating this every few days to fix and repair the problems. If you have any recommendations let me know!

## Open it

1. Unzip `live-cue-board.zip`.
2. Open `index.html` in Chrome.
3. Tap **Choose folder** and pick the unzipped folder.

Audio saves in the `sounds` folder. Settings save in
`settings/app-state.js`. Keep the folder together. No install needed.
The hosted page, this download, and GitHub all run these same files.

## Main controls

- **Add sounds** adds audio from your device. Search finds it again.
- **GO** (or Spacebar) plays the next cue.
- **Enter** undoes the last GO.
- **Backspace** or **Escape** stops everything.
- Tap a soundboard tile to play it. Tap it again to stop it.
- **Shows** switches shows. **?** opens help.
- **Check show** lists broken cues before the performance.
- Cues can fade in/out, crossfade into the next song, and count down.
  Tap a fade preset or drag the sliders — edits save themselves.
  Notes and a show log live in Show. Changelog is in Settings.

## What's new in v1.0.4

- Cleaner, more modern look: calmer colors, tidier spacing and type,
  and proper icons instead of emoji. Same buttons, same places.
- The standby cue and the next cue stand out more. GO and STOP are
  clearer — STOP only turns solid red while something is playing.
- Cue rows and soundboard tiles are easier to read at a distance.
- Crossfade fixed: pressing GO near the end of a song no longer cuts
  it off. It fades out over the time left while the next cue fades in.
- Fades keep running even if you switch away from the tab mid-fade.
- Nothing moved and nothing was removed. Your shows and sounds are
  untouched.
