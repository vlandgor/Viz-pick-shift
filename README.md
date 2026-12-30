# Viz Pick Shift

A small daily card collecting game by Playcebo Games, made for coworkers: 2000s card packs, but
with the labels you print for the produce cooler. In the app it is just called **Viz Pick**.

- **Print.** One free batch of 5 labels a day, a random mix of all collections. Each label
  rolls on its own (60% Common, 25% Uncommon, 12% Rare, 2.5% Epic, 0.5% Legendary), so the best one can
  come out in any place. A batch is never all commons, and after 69 batches in a row without a legendary
  the next one has one. A new book starts with 3 batches: the last of them makes sure there is at least one spare to
  swap. The first open shows only the printer. After the first batch the player gives a name, the book opens and the
  menu and the tabs are there. A batch comes every day, and
  batches that are not printed wait, up to 5. The labels of a batch come out in one strip: *Print* prints one label, *Print all* the
  rest of the batch without stopping. It slows down for a good label and stops for a special one. Then the strip is torn off, and
  everything printed since the app was opened lies there as small labels. Opening the game 3 days in a row gives a free batch on top: the same odds without Epic and
  Legendary, and it leaves the bad luck count alone. Then the count starts again, and also after a missed day.
  With 5 batches waiting already, the free one comes when one is printed.
- **Collect.** Four sets: Produce cooler, Bakery, Meat and Dairy (40, 30, 20 and 25 labels) in
  five colours. The Book tab opens on a shelf with a cover for each set, and a tap opens the set. New labels go in the book, extra copies are spares.
- **Specials.** Very rarely the printer goes wrong and the label is one of a kind: a double print, a bad
  cut or a negative. It is a secret: the game never shows
  the odds or the kinds. The first one adds a Specials page to the menu. In the book it fills the
  place of the ordinary label.
- **Twins.** Just as rarely a Common or Uncommon label has the same block on both sides. That is no mistake,
  only a nice find, like a palindrome on a bus ticket. It is an ordinary label with a small *Twin* tag.
- **Reprint.** Spares of one colour go back in the printer and come out as one random label a colour
  higher, of any set. It takes 5 spares, whatever the colour. All of the same label let you choose it from the set of that label, except for a legendary. The last
  copy in the book can never go in.
- **Swap.** Face to face, one spare for one spare. The phones scan each other's codes; there is
  no account and no server.

There is no store, money or market any more; that version is in the git history up to PR #10.
It is not a work app: it uses no company name, logo or real label data.

Written in TypeScript and built with Vite, the same stack as Cube Climb. No framework: the
screens are plain HTML and CSS, redrawn from the game state after every change.

## Shine and tilt

Every label has its name and rarity on top, a code or picture, and its collection, number and date below. Common and Uncommon have a two-block code, Rare and better one picture: white on
plain blue for Rare, white on glossy purple for Epic. A Legendary is in full color in a gold frame, in front of
its own scene, such as the sea at sunset for the Whale, and the hologram shines over that scene. The scenes
are in `src/render/scenes.ts`; a new Legendary needs one there, by its `id`. The date is the day you got the label (`days` in the save). A label from before that was saved has
the first day of the book instead, and one that only *Unlock everything* shows has today.

In the
big reveal (blue and gold for a Legendary, purple for an Epic), and when a label is opened from the book, it leans up to 12 degrees towards a finger
and the light moves with it. Labels never move by themselves; only
closing the big reveal sends one off to its tab. The numbers are in `src/ui/shine.ts` and the "shine" part of
`src/styles/app.css`.

## Changing the labels

Everything to tune is in `src/config/data.ts`: label names, pictures, odds and special prints. To
rename a label, change its `n`. Never change or reuse an `id`, because saved books and swap codes
point at it. A new set goes at the end of `SETS`, with its labels at the end of `LABELS`. Each set has
room for 50 ids, and ids stop at 255. The number of legendaries decides most how long a set takes. A build that doesn't have a set yet refuses its swap codes.

## Special prints

`PRINTS` in `src/config/data.ts` has the odds: a little under 1 label in 100 is special, by pure luck, with no
limit on bad luck. Saves and swap codes hold the place in that list, so never move or remove an entry.
Faded and crooked labels are not printed any more, but whoever has one keeps it. Special labels are
not spares: they can't be reprinted, and are offered for a swap from the Specials page only. An older
build refuses the swap codes of the kinds it doesn't know.

A twin is in that list too, but it is an ordinary label (`isSpecial`): the book shows it before a clean
copy, extra ones are spares, and *Fill for me* leaves it out of a reprint. Until 2026-12-27 it was a
special one, and `syncFinds` in `src/game/game.ts` takes the twins of an older save off the Specials page.

## How a swap works

1. Ana picks a spare. Her phone shows an *offer* code.
2. Ben scans it, picks what he gives and says yes. His phone shows a *yes* code.
3. Ana scans it, sees the deal and confirms. Her book changes, and her phone shows a *done* code.
4. Ben scans that, and his book changes too.

If someone walks away before step 3, nothing changes. If Ben never scans the last code, Ana can
scan his *yes* code again to bring it back. A code is also 12 letters that can be typed when a
camera won't work. Someone determined can cheat by editing their own save; stopping that needs
accounts and a server.

## Running it

Needs Node 22.

```
npm ci
npm run dev        # local server with hot reload
npm test           # game rules tests (Vitest)
npm run build      # strict type-check, then a production build into dist/
npm run preview    # serve the production build
```

The camera only works on `localhost` or over https.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The page: header, the five tabs (Home, Print, Book, Reprint, Swap), the panel, the reveal and the scanner. |
| `src/main.ts` | Boot: fonts, styles, the save, the new-day check. |
| `src/config/data.ts` | Every tunable: labels, pictures, odds, special prints. |
| `src/core/` | Data types and small helpers. |
| `src/game/game.ts` | The rules: days, printing, book and spares. No DOM. |
| `src/game/reprint.ts` | Reprinting spares into a better label. No DOM. |
| `src/game/swap.ts` | The swap codes and the steps of a swap. No DOM. |
| `src/render/label.ts` | Drawing labels: the two-block code, pictures, special prints. |
| `src/ui/strip.ts` | The strip on the Print tab: how the labels come out, one by one or all of them. |
| `src/ui/` | Drawing the tabs, taps, panels and reveals, the shine and tilt, the QR scanner, sounds, vibration. |
| `src/storage/` | The save (the whole game) in localStorage. |
| `src/platform/` | Capacitor glue: the Android back button, the dev channel, and the iPhone Home Screen check. |
| `src/styles/app.css` | The look. Light only. |
| `tests/` | Vitest tests for the rules and for swaps between two phones. |
| `tools/` | The dev app's setup script and offline page, and the icon generator. |

## Two builds

- **Viz Pick Dev**, for trying things: this branch, `main` (below).
- **Viz Pick Web**, the one players use: <https://vlandgor.github.io/Viz-pick-shift/web/>, built from the
  `web` branch. Its README has the details.

## Dev options

They are in the menu (☰), under Settings. In a build without the dev channel, like `npm run dev`, they are hidden: tap the version line at the
bottom of the menu 5 times and type the code to show them, and tap 5 times more to hide them. Only the
code's SHA-256 is in the repo (`src/platform/dev.ts`). For a new code, put the output of
`printf %s 'newcode' | sha256sum` there, in small letters.

- *Unlock everything* shows a full book. It is only a view: nothing is added, the extra labels
  can't be swapped or reprinted, and switching it off brings the real book back.
- *Get a regular pack* prints a batch on top of the daily ones, with the normal odds. It counts
  for the bad luck limit like a daily one.
- *Get a show pack* has one legendary, always last. It leaves the bad luck limit alone.
- *Get a special pack* has at least one special label, in any place. It leaves the limit alone too.

Labels from these packs are real and stay in the book (or in the test book, when that is open). None of them uses up a waiting batch or moves the
next free one.

### The Test lab

Only in Viz Pick Dev: every other build leaves its code out. It opens from Settings, or from the
yellow *Test book* button in the blue bar.

- *Pack*: choose the five labels one by one, with the rarity and the print, or leave some random.
- *Odds*: change the chances of every rarity and of special prints. Common gets the rest. Print one pack with
  them, or try 1,000 packs without printing. *Keep these odds* uses them for daily batches too.
- *Book*: go to the next day, change the waiting batches and the bad luck count, fill a collection up to its last
  label, or get spares to reprint. These only work on the test book.

The test book is a second save (`vizpick-test`) with the whole game in it, so the real one stays as it is. The
first time the lab opens, it switches to the test book; the switch in the lab goes back. The code is in
`src/ui/lab.ts` and `src/game/lab.ts`.

## Viz Pick Dev

A test app for your phone. It's named **Viz Pick Dev** (`com.playcebo.vizpickshift.dev`),
and there is no copy of the game inside it: it loads the
newest build from **https://vlandgor.github.io/Viz-pick-shift/**:

- Every merge to `main` redeploys that page (`.github/workflows/dev-web.yml`). The next
  time the app opens, it runs the new build; no reinstall needed. If it was only in the
  background, it reloads on resume when a newer build is live. The game saves after every
  change, so a reload loses nothing.
- To try a branch on the phone before merging: Actions → *Dev web build* → *Run workflow*,
  and pick the branch. The next merge to `main` puts `main` back.
- The last line of every menu page shows `Dev build · <branch> · <commit>`, so you can see which build is running.
- Settings in the menu (☰) always shows the dev options (above).
- Offline, it shows a small "Retry" page instead of the game.

**Links to share.** Both work for anyone, with no GitHub login, also when the repo is private
(its own release link then needs one):

- Android: <https://vlandgor.github.io/Viz-pick-shift/viz-pick-shift-dev.apk>
- iPhone: <https://vlandgor.github.io/Viz-pick-shift/>, opened in Safari and added to the Home
  Screen. The game shows the steps on the first start. The Home Screen app and Safari keep
  separate saves, and Safari may delete its own after a week without a visit.

The *Android build* workflow rebuilds the APK on every merge to `main` and publishes it to the
`dev` pre-release; the *Dev web build* copies it from there onto the page. You only need a new
APK when the native side changes (plugins, permissions, icons).

Signing: the dev APK is signed with `android/app/dev.keystore`, which is committed on purpose,
so a new dev APK installs over the old one and keeps the book. It's only for the dev app.

**One-time setup:** Settings → Pages → Build and deployment → Source: **GitHub Actions**.

How it's built: the `dev` build type in `android/app/build.gradle` sets the name and ID,
and `tools/dev-shell.mjs` writes its Capacitor config (the `server.url`) and offline page
into `android/app/src/dev/assets/` after `cap sync`. Locally: `npm run android:dev`;
`DEV_URL=http://<your-ip>:5173/ npm run android:dev` points it at your `npm run dev`
server instead.

## Android

The game is wrapped for Android with [Capacitor](https://capacitorjs.com). `android/` is
the native project; `capacitor.config.json` holds the base app ID (`com.playcebo.vizpickshift`, the
dev build adds `.dev`) and name. Capacitor ships the Vite build in `dist/`, so run `npm run build` before
`npx cap sync` (the `sync` and `android:*` scripts do this for you).

**Builds run on GitHub.** Every merge to `main` and every pull request runs the *Android
build* workflow (`.github/workflows/android.yml`), which builds only Viz Pick Dev. The APK is in the
run's **Artifacts** as `viz-pick-shift-dev-…`. The version code goes up automatically with every run.

**Building locally** needs Node 22 and JDK 21: `npm ci`, then `npm run android:dev`.

## Icon

The icon is the pixel whale from the book on the app's blue. `python3 tools/icons/make.py` (needs
Pillow) draws every size of it: the Android launcher and splash, the web page's Home Screen icons
and the favicon, `public/icon.svg`.
