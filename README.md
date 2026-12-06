# Viz Pick Shift

A retail backroom game by Playcebo Games. Each shift you work through cases with viz-pick
labels: check the backroom shelf (soonest to expire first), then unload the truck. Sell each
case at today's market price or keep it on the shelf. Labels come in rarities, and some are
collectables: a multi-colour picture instead of the two-block code, which you collect into
one book with a page per set (Flowers, Animals, Fruit, Space). At the end of a
shift you order tomorrow's delivery and buy upgrades.

There is no last shift. You start as a corner store (2 shelves, 5 cases a shift) and grow
toward an enterprise: each store tier has goals (cases sold, total sales, finished book
pages) and an expansion cost. Tap the store name in the header to see the ladder. Corner
store and Grocery are playable; Supercenter, Distribution center and Enterprise are shown
with their goals as "Coming soon". The game saves after every action.

Written in TypeScript and built with Vite, the same stack as Cube Climb. No framework: the
screens are plain HTML and CSS, redrawn from the game state after every action.

## Running it

Needs Node 22.

```
npm ci
npm run dev        # local server with hot reload
npm test           # game rules tests (Vitest)
npm run build      # strict type-check, then a production build into dist/
npm run preview    # serve the production build
```

On a desktop, S sells and K keeps.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The page: top panel (shift, cash, task bar), the four tabs (Shift, Shelf, Market, Book), the label details panel and the dialog. |
| `src/main.ts` | Boot: fonts, styles, hooks between the rules and the screens. |
| `src/config/data.ts` | Every tunable: store tiers and their goals, sheets, upgrades, rarities, departments, products, animals. |
| `src/core/` | Data types and small helpers. |
| `src/game/game.ts` | The rules: rolling cases, selling, keeping, collecting, the market, shifts, orders. No DOM. |
| `src/render/label.ts` | Drawing labels: the two-block pixel code, collectable pictures, the Shift screen card, the full printed label and the mini one. |
| `src/ui/` | Redrawing, taps and swipes (tap the label for details, swipe left to sell, right to keep), tabs, the details panel and dialogs. |
| `src/storage/` | The save (the whole game) in localStorage. |
| `src/platform/` | Capacitor glue: the Android back button, and the dev channel. |
| `src/styles/app.css` | The white and blue retail look. Light only. |
| `tests/` | Vitest tests for the rules. |
| `tools/` | The dev app's setup script and offline page, and the icon generator. |

## Viz Pick Shift Dev

A test app for your phone. It's named **Viz Pick Shift Dev** (`com.playcebo.vizpickshift.dev`),
so it installs alongside the real app. Instead of a bundled copy of the game it loads the
newest build from **https://vlandgor.github.io/Viz-pick-shift/**:

- Every merge to `main` redeploys that page (`.github/workflows/dev-web.yml`). The next
  time the app opens, it runs the new build; no reinstall needed. If it was only in the
  background, it reloads on resume when a newer build is live, but only if the run hasn't
  started yet or is over, so it never throws away a shift.
- To try a branch on the phone before merging: Actions → *Dev web build* → *Run workflow*,
  and pick the branch. The next merge to `main` puts `main` back.
- The header shows `DEV · <branch> · <commit>`, so you can see which build is running.
- Offline, it shows a small "Retry" page instead of the game.

**Install it** from the fixed link
<https://github.com/vlandgor/Viz-pick-shift/releases/download/dev/viz-pick-shift-dev.apk>.
The *Android build* workflow rebuilds it on every merge to `main` and publishes it to the
`dev` pre-release. You only need a new APK when the native side changes (plugins,
permissions, icons).

**One-time setup:** Settings → Pages → Build and deployment → Source: **GitHub Actions**.

How it's built: the `dev` build type in `android/app/build.gradle` sets the name and ID,
and `tools/dev-shell.mjs` writes its Capacitor config (the `server.url`) and offline page
into `android/app/src/dev/assets/` after `cap sync`. Locally: `npm run android:dev`;
`DEV_URL=http://<your-ip>:5173/ npm run android:dev` points it at your `npm run dev`
server instead.

## Android

The game is wrapped for Android with [Capacitor](https://capacitorjs.com). `android/` is
the native project; `capacitor.config.json` holds the app ID (`com.playcebo.vizpickshift`)
and name. Capacitor ships the Vite build in `dist/`, so run `npm run build` before
`npx cap sync` (the `sync` and `android:*` scripts do this for you).

**Builds run on GitHub.** Every merge to `main` and every pull request runs the *Android
build* workflow (`.github/workflows/android.yml`). Download the results from the run's
**Artifacts**:

- `viz-pick-shift-debug-…`: a debug APK you can install straight onto a phone.
- `viz-pick-shift-dev-…`: the Dev app described above.
- `viz-pick-shift-release-…`: a signed AAB for Google Play, plus a signed APK. This
  appears only once the signing secrets below are set.

To build a specific version, open **Actions → Android build → Run workflow** and enter a
version name. The version code goes up automatically with every run, as Play requires.

**Release signing** (optional until Play). Add these under *Settings → Secrets and
variables → Actions*:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | your upload keystore, base64-encoded |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |

Until they're set, the Dev APK is signed with a debug key that changes between runs, so a
new Dev APK may need the old one uninstalled first. The keystore never goes in the
repository; `.gitignore` blocks it.

**Building locally** needs Node 22 and JDK 21: `npm ci`, then `npm run android:debug`.

## Icon

The launcher icon and splash are placeholder art drawn in code by
`python3 tools/icons/make.py` (needs Pillow): a white label with a purple two-block code on
the game's blue. `public/icon.svg` is the web favicon.

## Not done yet

- A run in progress isn't saved: closing the app starts a new run. Only the best score is kept.
- Products, prices, odds and market rules are first guesses to tune.
