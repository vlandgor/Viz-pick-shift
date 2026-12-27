// The iPhone version is the web page, added to the Home Screen. Safari deletes a page's saved
// data after about a week without a visit, but not a Home Screen app's. The two don't share a
// save either, so the time to add it is before the book is started.
const nav = navigator as Navigator & { standalone?: boolean };

/** opened from the Home Screen, without the browser around it */
export const standalone = () => nav.standalone === true || matchMedia("(display-mode:standalone)").matches;

/** an iPhone or iPad showing the game in a browser, not from the Home Screen */
export const inIosBrowser = () =>
  (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1))
  && nav.standalone !== true;

const UA = nav.userAgent, V = Number(UA.match(/Version\/(\d+)/)?.[1] ?? 0);
/** which steps add the game to the Home Screen here. Apple moves Safari's Share button around: iOS 27 has it in
 *  the page menu left of the address, iOS 26 behind ••• on the right, older ones in the bar. The version is
 *  Safari's own: since iOS 26 the iPhone always says it has iOS 18. "app" = open inside another app, which can't add it */
export function iosSteps(): "app" | "other" | "ipad" | "27" | "26" | "old" {
  if (/FBAN|FBAV|Instagram|\bLine\/|GSA\//.test(UA) || !/Safari\//.test(UA)) return "app";
  if (/CriOS|EdgiOS|FxiOS|OPT\/|DuckDuckGo/.test(UA)) return "other";
  if (!/iPhone|iPod/.test(UA)) return "ipad";
  return V >= 27 ? "27" : V === 26 ? "26" : "old";
}
