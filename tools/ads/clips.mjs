// Ad clip definitions for capture.mjs. `t` is the `?t=` run-clock skip ("jump to
// moment"), `pre` the seconds played unrecorded after it, `len` the seconds recorded
// (a run that ends sooner stops the clip). `cues` run in the page at `at` seconds
// after the skip with the `__ad` handle (world, pin): e.g.
//   cues: [{ at: 3, run: '(ad) => { ad.pin = { x: 120, y: 300 }; }' }]
// PLACEHOLDER clips: the ad ticket replaces them with the real game's moments.
export const CLIPS = {
  early: { t: 10, pre: 2, len: 12 },
  late: { t: 100, pre: 4, len: 12 },
  // The title screen from its first frame, for the end card (frames only).
  title: { scene: 'TitleScene', len: 6 },
  // Music bed: one song from its first beat, no game sounds (`audio.wav` only).
  bed: { song: 'theme', len: 30 },
};
