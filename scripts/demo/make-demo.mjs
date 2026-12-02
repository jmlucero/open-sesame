// Builds docs/demo.gif and docs/popup.png / docs/settings.png for the README.
// 1) Loads the real extension in headless Chromium with a sample calendar and
//    screenshots the popup in two moments ("Opens in 1 min" / "Opens now").
// 2) Plays those screenshots inside stage.html (a generic browser window),
//    records it and turns the video into a GIF with ffmpeg.
// Run: node scripts/demo/make-demo.mjs

import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'docs');
const TMP = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || '/tmp'), 'sesame-demo-'));

const pad = (n) => String(n).padStart(2, '0');
const utc = (ms) => {
  const d = new Date(Math.floor(ms / 1000) * 1000);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};

let firstStartsIn = 120; // seconds
function ics() {
  const now = Date.now();
  const ev = (uid, startSec, title, conf, desc = '') => [
    'BEGIN:VEVENT', `UID:${uid}@demo`, `DTSTART:${utc(now + startSec * 1000)}`,
    `DTEND:${utc(now + (startSec + 1800) * 1000)}`, `SUMMARY:${title}`,
    ...(conf ? [`X-GOOGLE-CONFERENCE:${conf}`] : []), ...(desc ? [`DESCRIPTION:${desc}`] : []), 'END:VEVENT',
  ];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0',
    ...ev('a', firstStartsIn, 'Weekly sync with the design team', 'https://meet.google.com/abc-defg-hij'),
    ...ev('b', 3 * 3600 + 1800, 'Design review', null, 'Join Zoom: https://us02web.zoom.us/j/1234567890'),
    ...ev('c', 5 * 3600, 'Interview: product designer', 'https://meet.google.com/xyz-wxyz-xyz'),
    ...ev('d', 22 * 3600, '1:1 with Sam', 'https://meet.google.com/mno-pqrs-tuv'),
    'END:VCALENDAR',
  ].join('\r\n');
}

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/calendar', 'Access-Control-Allow-Origin': '*' });
  res.end(ics());
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const icsUrl = `http://127.0.0.1:${server.address().port}/calendar/ical/me%40example.com/private-demo/basic.ics`;

// --- 1. real screenshots ---------------------------------------------------
const ctx = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const extId = new URL(sw.url()).host;

const options = await ctx.newPage();
await options.setViewportSize({ width: 900, height: 900 });
await options.goto(`chrome-extension://${extId}/options.html`);
await options.fill('#icsUrls', 'https://calendar.google.com/calendar/ical/you%40gmail.com/private-•••••••/basic.ics');
await options.evaluate((u) => chrome.storage.sync.set({ icsUrls: u }), icsUrl);
await options.evaluate(() => chrome.runtime.sendMessage({ type: 'sync' }));
await options.reload();
await options.fill('#icsUrls', 'https://calendar.google.com/calendar/ical/you%40gmail.com/private-a1b2c3d4e5/basic.ics');
await options.locator('#check-title').waitFor();
await options.locator('main > .card').first().screenshot({ path: path.join(OUT, 'settings.png') });

const popup = await ctx.newPage();
await popup.setViewportSize({ width: 340, height: 600 });
await popup.goto(`chrome-extension://${extId}/popup.html`);
await popup.locator('#next-title').waitFor();
await popup.locator('body').screenshot({ path: path.join(TMP, 'popup-1min.png') });
fs.copyFileSync(path.join(TMP, 'popup-1min.png'), path.join(OUT, 'popup.png'));

firstStartsIn = 75; // rounds to "Opens now"
await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'sync' }));
await popup.reload();
await popup.locator('#next-title').waitFor();
await popup.locator('body').screenshot({ path: path.join(TMP, 'popup-now.png') });
await ctx.close();
server.close();

// --- 2. stage + recording --------------------------------------------------
const stage = fs.readFileSync(path.join(HERE, 'stage.html'), 'utf8')
  .replaceAll('POPUP_1MIN', `file://${path.join(TMP, 'popup-1min.png')}`)
  .replaceAll('POPUP_NOW', `file://${path.join(TMP, 'popup-now.png')}`)
  .replaceAll('ICON_URL', `file://${path.join(ROOT, 'icons/icon48.png')}`);
fs.writeFileSync(path.join(TMP, 'stage.html'), stage);

const W = 960;
const H = 600;
const browser = await chromium.launch({ headless: true });
const rec = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: TMP, size: { width: W, height: H } } });
const page = await rec.newPage();
await page.goto(`file://${path.join(TMP, 'stage.html')}`);
await page.waitForFunction(() => window.demoDone === true, null, { timeout: 30000 });
const video = await page.video().path();
await rec.close();
await browser.close();

// Trim the blank first frames, then a two-pass palette GIF.
const gif = path.join(OUT, 'demo.gif');
const palette = path.join(TMP, 'palette.png');
const filters = 'fps=15,scale=800:-1:flags=lanczos';
execFileSync('ffmpeg', ['-y', '-ss', '0.4', '-i', video, '-vf', `${filters},palettegen=stats_mode=diff`, palette], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-ss', '0.4', '-i', video, '-i', palette, '-lavfi',
  `${filters} [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, gif], { stdio: 'ignore' });
console.log('demo:', gif, Math.round(fs.statSync(gif).size / 1024), 'KB');
