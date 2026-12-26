import "@fontsource/nunito-sans/latin-400.css";
import "@fontsource/nunito-sans/latin-600.css";
import "@fontsource/nunito-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-800.css";
import "@fontsource/roboto-condensed/latin-700.css";
import "./styles/app.css";
// the game's script ran: index.html's blank-screen retry can stand down
(window as unknown as { __vpBooted: boolean }).__vpBooted = true;
try { sessionStorage.removeItem("vpBootRetry"); } catch (e) { /* ignore */ }

import { S, blank, hooks, setState, today } from "./game/game";
import { loadCopy, saveCopy } from "./storage/save";
import { initDev } from "./platform/dev";
import { inIosBrowser } from "./platform/ios";
import { initNative } from "./platform/native";
import { initWeb } from "./platform/web";
import { signedIn } from "./net/api";
import { initInput } from "./ui/input";
import { render, tick } from "./ui/render";
import { initTilt } from "./ui/shine";
import { askInstall, welcome } from "./ui/screens";
import { initSync, refresh } from "./ui/sync";

// redraw and keep a copy after every change
hooks.changed = () => { saveCopy(S.name ? S : null); render(); };

initInput(); initTilt(); initNative();
setState(loadCopy() ?? blank());
void signedIn().then(on => { if (on) void refresh(); else if (inIosBrowser()) askInstall(true); else welcome(); });
initSync(); initDev(); initWeb();

// a new day can start while the app is open. the server gives the new batch
setInterval(() => { if (!document.hidden && S.name && today() > S.lastDay) void refresh(); else tick(); }, 30000);
