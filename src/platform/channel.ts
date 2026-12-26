// Which build this is. .env and .env.web set the names; `npm run build:web` picks .env.web.
export const IS_WEB = import.meta.env.VITE_CHANNEL === "web";
export const APP_NAME = String(import.meta.env.VITE_APP_NAME || "Viz Pick");
/** the localStorage key for a thing. Viz Pick Web has its own: it lives on the same web address as
 *  the Dev build, and pages on one address share their storage */
export const storageKey = (name: string) => (IS_WEB ? "vizpickweb-" : "vizpick-") + name;
