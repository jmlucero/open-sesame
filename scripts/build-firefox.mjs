// Builds dist/firefox/: the same extension with a Firefox manifest.
// Chrome keeps manifest.json untouched; Firefox needs an event page instead of
// a service worker, its own add-on id and the data collection declaration
// that addons.mozilla.org requires for new extensions.
// Run: node scripts/build-firefox.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist', 'firefox');
const FILES = ['background.js', 'popup.html', 'popup.css', 'popup.js', 'options.html', 'options.css',
  'options.js', 'lib', '_locales', 'icons', 'LICENSE'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of FILES) fs.cpSync(path.join(ROOT, f), path.join(OUT, f), { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
delete manifest.minimum_chrome_version;
manifest.background = { scripts: ['background.js'], type: 'module' };
manifest.browser_specific_settings = {
  gecko: {
    id: 'open-sesame@jmlucero.github.io',
    strict_min_version: '140.0',
    // Nothing is sent to the developer or third parties: the extension only
    // downloads the user's own calendar from Google.
    data_collection_permissions: { required: ['none'] },
  },
  // The data collection declaration exists on Android from Firefox 142.
  gecko_android: { strict_min_version: '142.0' },
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(OUT);
