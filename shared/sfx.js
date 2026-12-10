// Tiny synthesized sound effects (no audio files).
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('pc-muted') === '1'; } catch {}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('pc-muted', m ? '1' : '0'); } catch {}
}
export function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
}

function tone(freq, dur = 0.12, type = 'sine', vol = 0.18, delay = 0, slide = 0) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  join: () => { tone(523, 0.1, 'triangle'); tone(784, 0.16, 'triangle', 0.18, 0.08); },
  tick: () => tone(880, 0.05, 'square', 0.06),
  whoosh: () => tone(220, 0.35, 'sawtooth', 0.05, 0, 3),
  reveal: () => { tone(392, 0.1, 'triangle'); tone(523, 0.1, 'triangle', 0.18, 0.1); tone(659, 0.22, 'triangle', 0.18, 0.2); },
  pop: () => tone(660, 0.08, 'sine', 0.15, 0, 1.6),
  boo: () => tone(180, 0.3, 'sawtooth', 0.08, 0, 0.6),
  flash: () => tone(1400, 0.06, 'square', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.12)),
  coin: () => { tone(988, 0.06, 'square', 0.07); tone(1319, 0.12, 'square', 0.07, 0.06); },
};
