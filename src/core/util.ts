export const $ = (id: string) => document.getElementById(id) as HTMLElement;
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
export const money = (v: number) => "$" + v.toFixed(2);
/** whole dollars with thousands separators, for prices on the order screen */
export const dollars = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
/** small seeded generator, so a label's code and bars look the same on every draw */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
