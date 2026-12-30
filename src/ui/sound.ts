// Small synthesized sounds (no audio files, no music). The game should sound like paper and a
// little label printer on a desk, not like an arcade: short, quiet, rounded off, nothing buzzy.
// Noise is paper and buttons; soft bell notes are kept for a great label, a swap and a full book.
// The menu turns them off; the choice is kept on the device.
import { storageKey } from "../platform/channel";

const KEY = storageKey("sound");
let ctx: AudioContext | null = null;
let soft: AudioNode;
let out: GainNode;
let hiss: AudioBuffer;
let on = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } })();

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch (e) { /* private mode */ }
}

/** every sound goes through `out`, so cut() can end the ones that still play */
function open() { out = ctx!.createGain(); out.connect(soft); }

function ac() {
  if (!on) return null;
  try {
    if (!ctx) {
      // iPhone: respect the silent switch and don't stop the player's own music
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "ambient";
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      // everything goes through one soft low-pass, so nothing is ever sharp
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 5200; lp.Q.value = 0.5; lp.connect(ctx.destination); soft = lp; open();
      hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = hiss.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    }
    // "suspended" before the first tap, "interrupted" after a phone call on an iPhone
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    return ctx;
  } catch (e) { return null; }
}

/** a volume that rises to vol in `rise` seconds and fades out by `len` */
function env(c: AudioContext, t: number, len: number, vol: number, rise: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(out); return g;
}
/** one soft note: frequency (Hz), start delay and length (s), volume */
function note(f: number, at: number, len: number, vol: number, rise = 0.008) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator();
  o.frequency.value = f; o.connect(env(c, t, len, vol, rise)); o.start(t); o.stop(t + len + 0.02);
}
/** a breath of filtered noise around a frequency: paper, or a small click */
function paper(f: number, at: number, len: number, vol: number, rise = 0.004, q = 0.8) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, s = c.createBufferSource(), bp = c.createBiquadFilter();
  s.buffer = hiss; s.loop = true;
  bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
  s.connect(bp).connect(env(c, t, len, vol, rise)); s.start(t, Math.random() * 0.9); s.stop(t + len + 0.02);
}
/** a bell note with a faint octave on top */
function bell(f: number, at: number, vol: number, len = 1) { note(f, at, len, vol); note(f * 2, at, len * 0.4, vol * 0.18); }

export const sfx = {
  /** any button or tab */
  tap() { note(560 + Math.random() * 40, 0, 0.055, 0.045, 0.004); paper(2100, 0, 0.022, 0.05, 0.002); },
  /** a label put in or taken out of the reprint tray */
  slip() { paper(2600 + Math.random() * 300, 0, 0.09, 0.09, 0.025); },
  /** the printer feeds a label: nine small steps, in time with .slide in app.css, over a low hum */
  print() {
    for (let k = 0; k < 9; k++) paper(k % 2 ? 1500 : 1650, k * 0.089, 0.075, 0.075, 0.018);
    note(196, 0, 0.86, 0.022, 0.08); note(392, 0, 0.86, 0.01, 0.08);
  },
  /** a special label: the printer stops after three steps with two soft bumps, and goes on at `again`
   *  (in seconds). in time with .jam in app.css */
  jam(again: number) {
    const step = (at: number) => paper(1600, at, 0.075, 0.075, 0.018);
    for (let k = 0; k < 4; k++) step(k * 0.1);
    note(150, 0.42, 0.13, 0.07, 0.006); paper(700, 0.42, 0.1, 0.07, 0.006); note(132, 0.6, 0.16, 0.055, 0.006);
    for (let k = 0; k < 5; k++) step(again + k * 0.1);
  },
  /** a strip moves through the printer for this many seconds, in small steps */
  feed(s: number) { for (let t = 0; t < s - 0.03; t += 0.085) paper(1500 + Math.random() * 150, t, 0.07, 0.07, 0.018); note(196, 0, s, 0.02, 0.06); },
  /** a label of the strip has stopped */
  land() { paper(1300, 0, 0.06, 0.08, 0.004); note(240, 0, 0.08, 0.05, 0.005); },
  /** the printer stops by itself */
  bump() { note(150, 0, 0.13, 0.07, 0.006); paper(700, 0, 0.1, 0.07, 0.006); },
  /** the stamp of a special label */
  stamp() { note(170, 0, 0.12, 0.1, 0.004); paper(900, 0, 0.07, 0.09, 0.003); },
  /** a twin: the same note for both sides */
  pair() { bell(659, 0, 0.05, 0.7); bell(659, 0.26, 0.05, 0.9); },
  /** the strip is torn off */
  tear() { paper(3000, 0, 0.13, 0.12, 0.02); paper(1700, 0.05, 0.1, 0.08, 0.01); },
  /** end what is playing: the player skipped ahead */
  cut() { if (ctx) { out.gain.setTargetAtTime(0, ctx.currentTime, 0.03); open(); } },
  /** a new label is smoothed into the book */
  book() { paper(1900, 0, 0.16, 0.08, 0.05); note(300, 0.09, 0.1, 0.07, 0.006); },
  /** a Rare (2), Epic (3) or Legendary (4) label: one more note for each */
  rare(r: number) { [523, 659, 784, 1047].slice(0, Math.max(1, r)).forEach((f, k) => bell(f, 0.08 + k * 0.14, 0.07)); },
  /** a swap went through: one for one, two notes */
  swap() { bell(587, 0, 0.065, 0.7); bell(784, 0.16, 0.065, 0.9); },
  /** that didn't work */
  no() { note(330, 0, 0.14, 0.07, 0.012); note(277, 0.13, 0.2, 0.07, 0.012); },
};
