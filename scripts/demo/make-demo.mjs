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

// Sharp 1920x1080 MP4 for YouTube (the store only takes video as a YouTube link):
// record at 2x (zoomed page), play the scene twice, letterbox 16:10 into 16:9.
const hd = await browser.newContext({
  viewport: { width: W * 2, height: H * 2 },
  recordVideo: { dir: path.join(TMP, 'hd'), size: { width: W * 2, height: H * 2 } },
});
// Video recording ignores deviceScaleFactor, so the scene is zoomed instead.
await hd.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = '2'; });
});
const hp = await hd.newPage();
for (let i = 0; i < 2; i++) {
  await hp.goto(`file://${path.join(TMP, 'stage.html')}`);
  await hp.waitForFunction(() => window.demoDone === true, null, { timeout: 30000 });
}
const hdVideo = await hp.video().path();
await hd.close();
fs.mkdirSync(path.join(ROOT, 'store'), { recursive: true });
const mp4 = path.join(ROOT, 'store', 'promo-video-1920x1080.mp4');
execFileSync('ffmpeg', ['-y', '-ss', '0.4', '-i', hdVideo, '-vf',
  'scale=1728:1080:flags=lanczos,pad=1920:1080:(ow-iw)/2:0:color=0xeef0f3,fps=30',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', mp4], { stdio: 'ignore' });
console.log('video:', mp4, Math.round(fs.statSync(mp4).size / 1024), 'KB');

// --- 3. Chrome Web Store images (1280x800 screenshots, 440x280 tile) -------
const STORE = path.join(ROOT, 'store');
fs.mkdirSync(STORE, { recursive: true });
const still = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1280 / W });
const sp = await still.newPage();
await sp.goto(`file://${path.join(TMP, 'stage.html')}`);
await sp.waitForTimeout(3300);
await sp.screenshot({ path: path.join(STORE, 'screenshot-1-countdown.png') });
await sp.waitForTimeout(4700);
await sp.screenshot({ path: path.join(STORE, 'screenshot-2-opened.png') });

const card = (headline, img, imgWidth) => `<!doctype html><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box} body{width:960px;height:600px;background:#eef0f3;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:26px;font-family:-apple-system,BlinkMacSystemFont,"Inter",system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;color:#1f1f1f} h1{font-size:26px;font-weight:650;letter-spacing:-.01em}
  img{width:${imgWidth}px;border-radius:12px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.08),0 12px 40px rgba(20,30,50,.14)}
</style><h1>${headline}</h1><img src="file://${img}">`;
const shoot = async (html, file) => {
  fs.writeFileSync(path.join(TMP, 'card.html'), html);
  await sp.goto(`file://${path.join(TMP, 'card.html')}`);
  await sp.waitForTimeout(300);
  await sp.screenshot({ path: path.join(STORE, file) });
};
await shoot(card('It tells you right away if your calendar is connected', path.join(OUT, 'settings.png'), 600),
  'screenshot-3-connect.png');
await shoot(card('See which meeting opens next', path.join(OUT, 'popup.png'), 320), 'screenshot-4-popup.png');

const tile = await browser.newContext({ viewport: { width: 440, height: 280 } });
const tp = await tile.newPage();
fs.writeFileSync(path.join(TMP, 'tile.html'), `<!doctype html><meta charset="utf-8"><style>
  *{margin:0} body{width:440px;height:280px;background:#fff;display:flex;align-items:center;gap:22px;padding:0 36px;
  box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Inter",system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:#1f1f1f}
  img{width:96px;height:96px} h1{font-size:30px;font-weight:700;letter-spacing:-.02em} p{margin-top:6px;font-size:15.5px;color:#55555b;line-height:1.35}
</style><img src="file://${path.join(ROOT, 'icons/icon128.png')}"><div><h1>Open Sesame</h1><p>Your Google Meet opens<br>one minute before.</p></div>`);
await tp.goto(`file://${path.join(TMP, 'tile.html')}`);
await tp.screenshot({ path: path.join(STORE, 'promo-small-440x280.png') });
fs.copyFileSync(path.join(ROOT, 'icons/icon128.png'), path.join(STORE, 'icon-128.png'));

const marquee = await browser.newContext({ viewport: { width: 1400, height: 560 } });
const mp = await marquee.newPage();
fs.writeFileSync(path.join(TMP, 'marquee.html'), `<!doctype html><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box} body{width:1400px;height:560px;background:#eef0f3;display:flex;align-items:center;
  justify-content:space-between;padding:0 120px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Inter",system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;color:#1f1f1f}
  .txt img{width:88px;height:88px} h1{margin-top:26px;font-size:56px;font-weight:700;letter-spacing:-.025em}
  p{margin-top:12px;font-size:25px;color:#55555b;line-height:1.35}
  .shot{width:400px;margin-top:150px;border-radius:14px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.08),0 18px 50px rgba(20,30,50,.18)}
</style><div class="txt"><img src="file://${path.join(ROOT, 'icons/icon128.png')}"><h1>Open Sesame</h1>
<p>Your Google Meet opens one minute<br>before every meeting. No sign-in.</p></div>
<img class="shot" src="file://${path.join(OUT, 'popup.png')}">`);
await mp.goto(`file://${path.join(TMP, 'marquee.html')}`);
await mp.waitForTimeout(300);
await mp.screenshot({ path: path.join(STORE, 'promo-marquee-1400x560.png') });
await browser.close();

// Trim the blank first frames, then a two-pass palette GIF.
const gif = path.join(OUT, 'demo.gif');
const palette = path.join(TMP, 'palette.png');
const filters = 'fps=15,scale=800:-1:flags=lanczos';
execFileSync('ffmpeg', ['-y', '-ss', '0.4', '-i', video, '-vf', `${filters},palettegen=stats_mode=diff`, palette], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-ss', '0.4', '-i', video, '-i', palette, '-lavfi',
  `${filters} [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, gif], { stdio: 'ignore' });
console.log('demo:', gif, Math.round(fs.statSync(gif).size / 1024), 'KB');
