// The last step of `npm run build:web`: the manifest and the service worker of Viz Pick Web, in dist/.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const NAME = 'Viz Pick Web';
const PATH = '/Viz-pick-shift/web/';   // where GitHub Pages serves it

// an id is read from the root of the address, not from this folder. It has to differ from the Dev
// page's, or a phone takes the two for one app. Never change it: installed apps would lose track.
const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'));
// theme_color is white because Android paints the phone's own button bar with it, and that sits under
// the white tabs. The blue status bar on top comes from the theme-color tag in index.html.
Object.assign(manifest, { name: NAME, short_name: NAME, id: PATH, theme_color: '#ffffff' });
// "maskable" lets Android fill its icon shape with the blue, without a white edge
manifest.icons = manifest.icons.flatMap(i => [i, { ...i, purpose: 'maskable' }]);
writeFileSync('dist/manifest.webmanifest', JSON.stringify(manifest, null, 2));

// every phone that can run this reads .woff2, so the older .woff fonts stay online
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && !f.name.endsWith('.woff') && f.name !== 'sw.js')
  .map(f => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^dist\//, './')).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(f.replace('./', 'dist/')));
const version = hash.digest('hex').slice(0, 12);
const list = files.map(f => f === './index.html' ? './' : f);
writeFileSync('dist/sw.js', readFileSync('tools/web/sw.js', 'utf8')
  .replaceAll('__VERSION__', version).replace('__FILES__', JSON.stringify(list, null, 1)));
console.log(`Viz Pick Web ${version}: ${files.length} files offline`);
