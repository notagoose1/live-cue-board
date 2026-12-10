// ============================================================
// Live Cue Board — editable configuration
// ------------------------------------------------------------
// This is the main file to tweak. Change a value, save, and
// reload the app. Nothing here needs a build step.
// Settings changed inside the app (Settings tab) are saved to
// settings/app-state.js in this folder (once the app folder is
// connected) and override these starting defaults.
// ============================================================
window.LIVE_CUE_BOARD_CONFIG = {
  // Shown in the browser tab.
  appName: "Live Cue Board",

  // "dark" (backstage-friendly) or "light".
  theme: "dark",

  // Which tab opens first: "show", "board", "setup", or "settings".
  defaultView: "show",

  // Layout: "auto" (touch layout on small screens), "desktop", "mobile".
  layoutMode: "auto",

  // Volumes are 0..1.
  masterVolume: 1,
  defaultSoundVolume: 1,
  defaultCueVolume: 1,
  // true: new sound cues use the sound's saved level.
  defaultCueUseSoundLevel: true,

  // Preload uploaded/linked sounds into memory for offline use.
  preloadSounds: true,

  // Text size and whole-app size multipliers (0.5 .. 1.5).
  fontScale: 1,
  appZoom: 1,

  shortcuts: {
    // Spacebar fires GO in Show view.
    spaceGo: true,
    // Backspace and Escape always panic-stop every sound.
    panicStopKeys: ["Backspace", "Escape"],
  },

  showMode: {
    // Lock editing automatically when the Show tab opens.
    autoLockOnShow: false,
    // Keep the standby cue scrolled into view.
    autoScrollStandby: true,
    // Ask before deleting a cue.
    confirmDeleteCue: false,
  },
};
