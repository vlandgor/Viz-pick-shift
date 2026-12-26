import { justFinished } from "../game/game";
import { api } from "../net/api";
import { showFinished } from "./screens";

/** celebrate a finished set, once */
export function checkFinished(): boolean {
  const set = justFinished(); if (set === null) return false;
  showFinished(set); void api.finished(set).catch(() => {});
  return true;
}
