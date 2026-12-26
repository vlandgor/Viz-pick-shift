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
