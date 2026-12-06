import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "@fontsource/roboto-condensed/latin-500.css";
import "@fontsource/roboto-condensed/latin-700.css";
import "./styles/app.css";
// the game's script ran: index.html's blank-screen retry can stand down
(window as unknown as { __vpBooted: boolean }).__vpBooted = true;
try { sessionStorage.removeItem("vpBootRetry"); } catch (e) { /* ignore */ }

import { $ } from "./core/util";
import { S, hooks, loadState, newGame } from "./game/game";
import { loadGame, saveGame } from "./storage/save";
import { initDev } from "./platform/dev";
import { initNative } from "./platform/native";
import { initInput } from "./ui/input";
import { render } from "./ui/render";
import { show, showSetComplete, showTierUp, showToast } from "./ui/screens";

// redraw and save after every action
hooks.render = () => { render(); saveGame(S); };
hooks.setComplete = showSetComplete;
hooks.tierUp = showTierUp;
hooks.showPlay = () => show("play");
hooks.toast = showToast;

$("ver").textContent = __APP_VERSION__;
initInput(); initNative();
if (!loadGame() || !loadState(loadGame())) newGame();
initDev();
