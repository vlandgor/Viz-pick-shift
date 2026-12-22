export const $ = (id: string) => document.getElementById(id) as HTMLElement;
/** text from a person (names can come from someone else's code) made safe for HTML */
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** small seeded generator, so a label's code looks the same on every draw */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
