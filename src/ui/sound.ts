// Small synthesized sounds (no audio files): the printer, a chime for a rare label, a pop when a
// label goes in the book, and a little tune for a finished swap. The menu turns them off; the
// choice is kept on the device.
const KEY = "vizpick-sound";
let ctx: AudioContext | null = null;
let on = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } })();

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch (e) { /* private mode */ }
}

function ac() {
  if (!on) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch (e) { return null; }
}

/** one note: frequency (Hz), start delay and length (s), waveform, volume */
function tone(f: number, at: number, len: number, type: OscillatorType = "sine", vol = 0.12, f2?: number) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
}

export const sfx = {
  print() { for (let k = 0; k < 7; k++) tone(k % 2 ? 170 : 210, k * 0.085, 0.06, "square", 0.025); },
  pop() { tone(420, 0, 0.09, "sine", 0.14, 880); },
  rare(ri: number) {
    [523, 659, 784, 1047, 1319].slice(0, 1 + ri).forEach((f, k) => tone(f, k * 0.08, 0.35, "triangle", 0.08));
  },
  swap() { [784, 988, 1175].forEach((f, k) => tone(f, k * 0.09, 0.25, "sine", 0.1)); },
  no() { tone(170, 0, 0.2, "sawtooth", 0.05, 110); },
};
