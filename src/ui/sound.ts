// Small synthesized sounds (no audio files): a coin ka-ching, a ding for a good sale, a pop when
// a case goes on the shelf, a low buzz when something expires, and a rising chime for a rare
// reveal. Muted with the Sound button on the Book tab; the choice is kept on the device.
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
  coin() { tone(988, 0, 0.08, "square", 0.05); tone(1319, 0.07, 0.22, "square", 0.05); },
  ding() { tone(1568, 0, 0.5, "sine", 0.14); tone(2093, 0.02, 0.4, "sine", 0.06); },
  pop() { tone(420, 0, 0.09, "sine", 0.14, 880); },
  whoosh() { tone(300, 0, 0.12, "triangle", 0.05, 120); },
  buzz() { tone(150, 0, 0.28, "sawtooth", 0.06, 90); },
  shake() { tone(180, 0, 0.05, "triangle", 0.06); tone(160, 0.08, 0.05, "triangle", 0.06); },
  flip() { tone(600, 0, 0.08, "triangle", 0.06, 1200); },
  rare(ri: number) {
    const notes = [523, 659, 784, 1047, 1319].slice(0, 2 + ri);
    notes.forEach((f, k) => tone(f, k * 0.08, 0.35, "triangle", 0.08));
  },
  task() { [784, 988, 1175].forEach((f, k) => tone(f, k * 0.09, 0.25, "sine", 0.1)); },
};
