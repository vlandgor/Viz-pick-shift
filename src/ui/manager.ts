// Rosa, the store manager. She sits in the corner of the Shift screen, says a short line when
// something happens (a rare pull, a good flip, a case going bad) and hands out three tasks a
// shift. Tap her for the tasks.
import { $, pick } from "../core/util";

/** her face and shoulders, as an inline SVG */
export const rosaSVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
 <circle cx="32" cy="32" r="32" fill="#eaf1fd"/>
 <path d="M10 64 Q10 46 32 46 Q54 46 54 64Z" fill="#0053e2"/>
 <path d="M26 46 L32 56 L38 46Z" fill="#fff"/>
 <rect x="39" y="52" width="10" height="6" rx="1.5" fill="#ffc220"/>
 <path d="M14 30 Q12 8 32 8 Q52 8 50 30 Q50 40 46 44 L46 28 Q40 20 30 20 Q22 22 18 28 L18 44 Q14 40 14 30Z" fill="#4a2f1f"/>
 <circle cx="32" cy="31" r="14" fill="#e9b48f"/>
 <path d="M18 27 Q22 15 34 16 Q44 17 46 27 Q40 21 30 22 Q23 23 18 27Z" fill="#4a2f1f"/>
 <ellipse cx="26.5" cy="31" rx="1.8" ry="2.3" fill="#1d1d1d"/><ellipse cx="37.5" cy="31" rx="1.8" ry="2.3" fill="#1d1d1d"/>
 <path class="mouth" d="M26 37 Q32 42 38 37" fill="none" stroke="#7a2e1d" stroke-width="2" stroke-linecap="round"/>
 <circle cx="22.5" cy="36" r="2.2" fill="#f08a7a" opacity=".45"/><circle cx="41.5" cy="36" r="2.2" fill="#f08a7a" opacity=".45"/>
</svg>`;

export type Mood = "happy" | "wow" | "worried";

export const LINES = {
  shift: ["Morning! I left you three tasks.", "New shift, new truck. Let's go!", "Check the backroom first, then the truck."],
  epic: ["Ooh, an {r}! Nice pull!", "Now THAT's a label. {r}!", "{r}! Don't sell it too cheap."],
  collectable: ["A picture label! Is it in your book?", "Collectors love these!"],
  flip: ["Nice flip!", "Great price on that one!", "Ka-ching!"],
  cheap: ["Hmm, {d} is cheap today.", "Prices are down in {d}. Could wait?"],
  bad: ["That one's going bad!", "Last shift for this one!"],
  full: ["Shelf's full. Sell something!", "No room in the back!"],
  task: ["Task done! Claim it when you like.", "You did it! That's {r} for you."],
  expired: ["Ugh, we had to toss some stock.", "That smell... something expired."],
};

let timer = 0, last = 0;
/** show a line in her speech bubble for a few seconds. small lines don't push out bigger ones */
export function say(line: string, mood: Mood = "happy", force = false) {
  const now = Date.now();
  if (!force && now - last < 1800) return;
  // only while she's on screen (the Shift tab, during a shift)
  const r = $("mgrBtn").getBoundingClientRect();
  if (!r.width) return;
  last = now;
  const b = $("bubble");
  b.style.right = Math.round(innerWidth - r.left + 6) + "px";
  b.style.bottom = Math.round(innerHeight - r.bottom) + "px";
  // it covers the truck strip next to her, never the buttons above
  b.style.width = Math.round(r.left - $("dock").getBoundingClientRect().left - 6) + "px";
  b.textContent = line;
  b.className = "bubble on " + mood;
  $("mgrBtn").classList.remove("talk"); void $("mgrBtn").offsetWidth; $("mgrBtn").classList.add("talk");
  clearTimeout(timer);
  timer = window.setTimeout(() => { b.classList.remove("on"); $("mgrBtn").classList.remove("talk"); }, 2800);
}

/** a random line of a kind, with {r} (rarity or reward) and {d} (department) filled in */
export function line(kind: keyof typeof LINES, vars: Record<string, string> = {}) {
  return pick(LINES[kind]).replace(/\{(\w)\}/g, (_, k: string) => vars[k] ?? "");
}
