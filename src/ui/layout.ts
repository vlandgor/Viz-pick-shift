// The header's "Layout" button cycles three Shift screen layouts while we pick one:
// A label + price panel, B swipe card with a price sticker, C up-next strip of queued cases.
import { type Layout, loadLayout, saveLayout } from "../storage/save";

let LAY: Layout = loadLayout();
export const layout = () => LAY;
export function nextLayout() { LAY = ({ a: "b", b: "c", c: "a" } as const)[LAY]; saveLayout(LAY); }
