import "@fontsource/nunito-sans/latin-400.css";
import "@fontsource/nunito-sans/latin-600.css";
import "@fontsource/nunito-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-800.css";
import "@fontsource/roboto-condensed/latin-700.css";
import "./styles/app.css";
// the game's script ran: index.html's blank-screen retry can stand down
(window as unknown as { __vpBooted: boolean }).__vpBooted = true;
try { sessionStorage.removeItem("vpBootRetry"); } catch (e) { /* ignore */ }

import { S, hooks, loadState, newDay, newGame } from "./game/game";
import { loadGame, saveGame } from "./storage/save";
import { IS_DEV, initDev } from "./platform/dev";
import { inIosBrowser } from "./platform/ios";
import { initNative } from "./platform/native";
import { initInput } from "./ui/input";
import { startLab } from "./ui/lab";
import { render, tick } from "./ui/render";
import { initTilt } from "./ui/shine";
import { askInstall, enterIntro } from "./ui/screens";

// redraw and save after every change
hooks.changed = () => { saveGame(S); render(); };

initInput(); initTilt(); initNative();
if (IS_DEV) startLab();
if (!loadState(loadGame())) newGame();
enterIntro();
if (S.intro && !S.batch?.out && inIosBrowser()) askInstall(true);
initDev();

// a new day can start while the app is open or in the background
const checkDay = () => { const d = S.lastDay; newDay(); if (S.lastDay !== d) hooks.changed(); else tick(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkDay(); });
// not in the background: a day only counts when the player is here
setInterval(() => { if (!document.hidden) checkDay(); }, 30000);
