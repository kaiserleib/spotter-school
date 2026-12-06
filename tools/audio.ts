import {
  activeVoices,
  currentSong,
  fadeTo,
  getVolume,
  installAudio,
  isMuted,
  playSfx,
  playSong,
  resumeAudio,
  SFX_IDS,
  setMuted,
  setVolume,
  SONG_IDS,
  stopMusic,
  suspendAudio,
  unlockAudio,
  type Bus,
} from '../src/audio';

installAudio();
// Automated checks open every tools page with ?mute, as they do the app.
if (new URLSearchParams(location.search).has('mute')) setMuted(true);

const root = document.getElementById('audio')!;
const stats = document.getElementById('stats')!;

function section(title: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'grid';
  root.append(h, grid);
  return grid;
}

function button(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => {
    unlockAudio();
    onClick();
  });
  parent.append(b);
  return b;
}

function slider(
  parent: HTMLElement,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  onInput: (v: number) => string | undefined,
): HTMLInputElement {
  const l = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  const readout = document.createElement('span');
  const update = (): void => {
    readout.textContent = onInput(Number(input.value)) ?? input.value;
  };
  input.addEventListener('input', () => {
    unlockAudio();
    update();
  });
  l.append(label, input, readout);
  parent.append(l);
  readout.textContent = String(value);
  return input;
}

const mixer = section('Mixer');
for (const bus of ['master', 'sfx', 'music'] as Bus[]) {
  slider(mixer, bus.padEnd(6), 0, 1, 0.05, getVolume(bus), (v) => {
    setVolume(bus, v);
    return undefined;
  });
}
const mute = button(mixer, 'Mute', () => {
  setMuted(!isMuted());
  mute.classList.toggle('on', isMuted());
});
mute.classList.toggle('on', isMuted());
let paused = false;
const pause = button(mixer, 'Game pause', () => {
  paused = !paused;
  if (paused) suspendAudio();
  else resumeAudio();
  pause.classList.toggle('on', paused);
});

// Semitones rather than a raw multiplier, so the slider is even across octaves.
let pitch = 1;
const sfx = section('SFX');
slider(sfx, 'pitch ', -12, 24, 1, 0, (semis) => {
  pitch = Math.pow(2, semis / 12);
  return `${semis >= 0 ? '+' : ''}${semis} st (×${pitch.toFixed(2)})`;
});
let delay = 0;
slider(sfx, 'delay ', 0, 3, 0.1, 0, (s) => {
  delay = s;
  return `${s.toFixed(1)} s`;
});
sfx.append(document.createElement('br'));
for (const id of SFX_IDS) button(sfx, id, () => playSfx(id, { pitch, delay }));

// What a hit at about 550 yards sounds like: the ring arrives after the shot.
const late = section('Late steel');
button(late, 'steel now', () => playSfx('steel', { pitch }));
button(late, 'steel in 1.5 s', () => playSfx('steel', { pitch, delay: 1.5 }));
button(late, 'shot, then steel 1.5 s late', () => {
  playSfx('shot');
  playSfx('steel', { pitch, delay: 1.5 });
});

const pan = section('Pan');
const PAN_ID = SFX_IDS[0]!;
button(pan, `${PAN_ID} left`, () => playSfx(PAN_ID, { pan: -1, pitch }));
button(pan, `${PAN_ID} right`, () => playSfx(PAN_ID, { pan: 1, pitch }));

const songs = section('Songs');
for (const id of SONG_IDS) button(songs, id, () => playSong(id));
for (const id of SONG_IDS) button(songs, `fade → ${id}`, () => fadeTo(id, 2));
button(songs, 'stop', () => stopMusic(0.5));

// Every preset fired far faster than a game would: the limiter should hold this at a
// few voices per id, not climb.
const stress = section('Stress');
let stressTimer = 0;
let stressEnd = 0;
const stressBtn = button(stress, 'Everything at once, 30 s', () => {
  if (stressTimer) {
    clearInterval(stressTimer);
    stressTimer = 0;
    stressBtn.classList.remove('on');
    return;
  }
  stressEnd = performance.now() + 30_000;
  stressBtn.classList.add('on');
  let tick = 0;
  stressTimer = window.setInterval(() => {
    tick++;
    SFX_IDS.forEach((id, i) => {
      if (tick % (2 + i * 3) === 0) playSfx(id, { pan: Math.sin(tick / 10 + i) });
    });
    if (performance.now() > stressEnd) stressBtn.click();
  }, 1000 / 60);
});

let peak = 0;
function updateStats(): void {
  const v = activeVoices();
  peak = Math.max(peak, v);
  stats.textContent = `voices ${v} (peak ${peak}) · song ${currentSong() ?? '—'}`;
  requestAnimationFrame(updateStats);
}
updateStats();
