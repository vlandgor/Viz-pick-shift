import { justFinished } from "../game/game";
import { api } from "../net/api";
import { showFinished } from "./screens";

/** celebrate a finished set, once. then = what happens when that is closed */
export function checkFinished(then?: () => void): boolean {
  const set = justFinished(); if (set === null) return false;
  showFinished(set, then); void api.finished(set).catch(() => {});
  return true;
}
