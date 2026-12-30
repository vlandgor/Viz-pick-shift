import "@fontsource/nunito-sans/latin-400.css";
import "@fontsource/nunito-sans/latin-600.css";
import "@fontsource/nunito-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-800.css";
import "@fontsource/roboto-condensed/latin-700.css";
import "./styles/app.css";

import { S, blank, hooks, batchDue, setFresh, setState } from "./game/game";
import { loadCopy, saveCopy } from "./storage/save";
import { initDev } from "./platform/dev";
import { initNative } from "./platform/native";
import { initWeb, installWay } from "./platform/web";
import { signedIn } from "./net/api";
import { initInput } from "./ui/input";
import { render, tick } from "./ui/render";
import { initTilt } from "./ui/shine";
import { askInstall, enterIntro } from "./ui/screens";
import { initSync, refresh } from "./ui/sync";

// redraw and keep a copy after every change
hooks.changed = () => { saveCopy(S.name ? S : null); render(); };

initInput(); initTilt(); initNative();
setState(loadCopy() ?? blank());
enterIntro();
void signedIn().catch(() => false).then(async on => {
  if (on) { const was = S.guest; await refresh(); if (!was) enterIntro(); return; }
  setState(blank()); setFresh(true); enterIntro();
  if (["ios", "chrome"].includes(installWay()!)) askInstall(true);
});
initSync(); initDev(); initWeb();
// the game is up: the small script in index.html can stand down
(window as unknown as { __vpBooted: boolean }).__vpBooted = true;
try { sessionStorage.removeItem("vpBootRetry"); } catch (e) { /* ignore */ }

// a new day can start while the app is open. the server gives the new batch
setInterval(() => { if (!document.hidden && S.name && batchDue()) void refresh(); else tick(); }, 30000);
