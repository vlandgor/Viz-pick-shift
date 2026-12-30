# Viz Pick Shift

A small daily card collecting game by Playcebo Games, made for coworkers: 2000s card packs, but
with the labels you print for the produce cooler. In the app it is just called **Viz Pick**.

- **Print.** One free batch of 5 labels a day, a random mix of all collections. Each label
  rolls on its own (60% Common, 25% Uncommon, 12% Rare, 2.5% Epic, 0.5% Legendary), so the best one can
  come out in any place. A batch is never all commons, and after 69 batches in a row without a legendary
  the next one has one. A new book starts with 3 batches: the last of them makes sure there is at least one spare to swap.
  The first open shows only the printer. The first label makes an account with a made-up name (a guest), and after
  the first batch the player gives a name and a password and the book opens. A batch comes every day
  (starting over gives no new ones), and batches that are not printed wait, up to 5. The labels of a batch come out in one strip: *Print* prints
  one label, *Print all* the rest of the batch without stopping. It slows down for a good label and stops for a special one.
  Then the strip is torn off, and everything printed since the app was opened lies there as small labels. Opening the game 3 days in a row gives a free batch on top: the same odds without Epic and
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
- **Swap.** Face to face, one spare for one spare. One phone scans the other's code, both say yes, and
  the server changes both books at once.

There is no store, money or market any more; that version is in the git history up to PR #10.
It is not a work app: it uses no company name, logo or real label data.

Written in TypeScript and built with Vite, the same stack as Cube Climb. No framework: the
screens are plain HTML and CSS, redrawn from the game state after every change.

## Shine and tilt

Every label has its name and rarity on top, a code or picture, and its collection, number and date below. Common and Uncommon have a two-block code, Rare and better one picture: white on
plain blue for Rare, white on glossy purple for Epic. A Legendary is in full color in a gold frame, in front of
its own scene, such as the sea at sunset for the Whale, and the hologram shines over that scene. The scenes
are in `src/render/scenes.ts`; a new Legendary needs one there, by its `id`. The date is the day you got your first
copy (`got_on` in `game.copies` on the server, `days` in its answer). One that only *Unlock everything* shows has today.

In the
big reveal (blue and gold for a Legendary, purple for an Epic), and when a label is opened from the book, it leans up to 12 degrees towards a finger
and the light moves with it. Labels never move by themselves; only
closing the big reveal sends one off to its tab. The numbers are in `src/ui/shine.ts` and the "shine" part of
`src/styles/app.css`.

## Changing the labels

Everything to tune is in `src/config/data.ts`: label names, pictures, odds and special prints. To
rename a label, change its `n`. Never change or reuse an `id`, because saved books
point at it. A new set goes at the end of `SETS`, with its labels at the end of `LABELS`. Each set has
room for 50 ids, and ids stop at 255. The number of legendaries decides most how long a set takes.

## Special prints

`PRINTS` in `src/config/data.ts` has the odds: a little under 1 label in 100 is special, by pure luck, with no
limit on bad luck. Books hold the place in that list, so never move or remove an entry.
Faded and crooked labels are not printed any more, but whoever has one keeps it. Special labels are
not spares: they can't be reprinted, and are offered for a swap from the Specials page only. On the
server `game.finds` has one row for each special copy: that is the page.

A twin is in that list too, but it is an ordinary label (`isSpecial`, and `game.is_special` on the server):
the book shows it before a clean copy, extra ones are spares, and *Fill for me* leaves it out of a reprint.
Until 2026-12-27 it was a special one, so `game.finds` still has old rows of twins. Nothing reads them.

## The server

This branch (Viz Pick Web) has accounts and a server, the [Supabase](https://supabase.com) project
**Viz Pick**. The phone only draws: the server rolls every label, keeps every book and checks every step.

- `supabase/migrations/` is the whole database and all the rules. The tables are in the schema `game`,
  which can't be reached from the web. The functions in `public` are all a phone can call.
- `supabase/functions/join/` makes a new account. A player has a name and a password, no email. Supabase
  wants an email, so each account has a made-up one (`<id>@players.invalid`).
- `src/net/api.ts` is the only file that talks to it. Every answer holds the player's whole state.
- Without internet the book still opens, from the last copy on the phone. Printing, reprinting and
  swapping need a connection. If an answer gets lost, the next tap gets the same label, never a second one.

**A swap:** Ana offers a spare and shows her code (QR, or 6 letters to type). Ben scans it, picks what he
gives and says yes. The deal shows up on Ana's phone, and when she confirms both books change in one step.
Either can walk away before that. Viz Pick Dev can't swap with this version.

**Days in a row:** any call to the server counts as opening the game that day (`game.enter`), so the phone makes none
in the background.

**Changing the rules or labels:** `src/config/data.ts` has them for the screens and the tables
`game.rules` and `game.labels` for the server. Change both, the second with a new migration;
`tests/db.test.ts` fails when they differ.

**Someone forgot their password:** in the Supabase dashboard's SQL editor, with their name in the game:

```sql
update auth.users set encrypted_password = extensions.crypt('new password', extensions.gen_salt('bf'))
where id = public.sign_in_id('Their name');
```

**The dev options code** is not in the repo. `game.secrets` holds its SHA-256 (`printf %s 'newcode' | sha256sum`,
small letters) under the key `dev_code`.

## Running it

Needs Node 22.

```
npm ci
npm run backend    # the server on this computer, empty at every start (dev options code: dev)
npm run dev        # the game with hot reload, using that server
npm test           # tests (Vitest), with the server's rules on a Postgres in memory
npm run build      # strict type-check, then a production build into dist/
npm run preview    # serve the production build
```

The camera only works on `localhost` or over https.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The page: header, the five tabs (Home, Print, Book, Reprint, Swap), the panel, the reveal and the scanner. |
| `src/main.ts` | Boot: fonts, styles, the sign-in, the new-day check. |
| `src/config/data.ts` | Every tunable: labels, pictures, odds, special prints. |
| `src/core/` | Data types and small helpers. |
| `src/net/api.ts` | Talking to the server. |
| `src/game/game.ts` | The book on this phone, as the server sent it. No DOM. |
| `src/game/reprint.ts` | Picking the spares for a reprint. No DOM. |
| `src/game/swap.ts` | Reading and writing swap codes. No DOM. |
| `src/render/label.ts` | Drawing labels: the two-block code, pictures, special prints. |
| `src/ui/strip.ts` | The strip on the Print tab: how the labels come out, one by one or all of them. |
| `src/ui/` | Drawing the tabs, taps, panels and reveals, the shine and tilt, the QR scanner, sounds, vibration. |
| `src/storage/` | The last state from the server, in localStorage, for the book without internet. |
| `src/platform/` | Capacitor glue: the Android back button, the dev channel, the iPhone Home Screen check, and Viz Pick Web. |
| `src/styles/app.css` | The look. Light only. |
| `supabase/` | The database, the rules and the sign-up function. |
| `tests/` | Vitest tests, for the server and the phone. |
| `tools/` | The dev app's setup script and offline page, the web build's offline part, and the icon generator. |

## Dev options

Viz Pick Dev and Viz Pick Web have them in the menu (☰), under Settings. In Viz Pick Web they are hidden: tap the version line at the
bottom of the menu 5 times and type the code to show them, and tap 5 times more to hide them. Only the
code's SHA-256 is in the repo (`src/platform/dev.ts` on `main`; Viz Pick Web's is on the server, see above). For a new code, put the output of
`printf %s 'newcode' | sha256sum` there, in small letters.

- *Unlock everything* shows a full book. It is only a view: nothing is added, the extra labels
  can't be swapped or reprinted, and switching it off brings the real book back.
- *Get a regular pack* prints a batch on top of the daily ones, with the normal odds. It counts
  for the bad luck limit like a daily one.
- *Get a show pack* has one legendary, always last. It leaves the bad luck limit alone.
- *Get a special pack* has at least one special label, in any place. It leaves the limit alone too.

Labels from these packs are real and stay in the book. None of them uses up a waiting batch or moves the
next free one.

## Viz Pick Web

The game as a web page people add to their Home Screen, with nothing to download from unknown
sources: <https://vlandgor.github.io/Viz-pick-shift/web/>. It is built from the **`web`** branch, and
its work stays there. `main` is Viz Pick Dev, where changes are tried first.

- Every push to `web` puts the new version online (`.github/workflows/web.yml`). That starts main's
  *Dev web build*, because GitHub Pages has one site per repository: it holds the Dev page, its APK
  and this in `web/`. Run by hand on a branch without the `web/` steps, that workflow takes this page offline
  until the next deploy.
- It opens offline: `tools/web/sw.js` keeps the game's files on the phone, and the book is a copy. A new version downloads in the background
  and starts the next time the game is opened, or on coming back after a minute away.
- Its data is on the server. The Dev page is on the same web address and shares its storage, so every key
  goes through `storageKey` in `src/platform/channel.ts`.
- The phone's clock counts for nothing: the server says what day it is, when the next batch comes and what time the
  countdown runs on. The phone only says its time zone, and a book moves to a new one after 2 days there, so
  switching zones doesn't bring a batch early. On a short trip the batch comes at midnight at home.
- The dev options are hidden behind the code.
- On iPhone the Home Screen app and Safari keep separate sign-ins, so the game asks to be added before the
  first start. On Android they share one in Chrome, so it asks after. An iPhone has no install button for web pages,
  so the game shows the steps, and Safari's differ by version (`iosSteps` in `src/platform/ios.ts`): check them when a
  new iOS comes out.
- On Android, Chrome allows the game's own *Add* button only after a tap and about 30 seconds on the page. The game
  offers it once, when the button works and nothing is open; Settings has it any time. Other browsers and pages
  open inside another app (a QR scanner, a chat) can't be relied on, so there the game sends people to Chrome
  before they sign up.
- The code button at the top of the menu (☰) fills the screen with a QR code of the game's own web address, for
  coworkers to scan.

`npm run build:web` builds it, and `npm run preview` serves it.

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
