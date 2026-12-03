// End-to-end test in Firefox: installs the Firefox build in headless Firefox
// through Selenium (Firefox's own remote protocol lets it open the extension's
// pages, which Puppeteer can't), serves a sample calendar and checks which
// tabs open and when.
// Run: npm run test:firefox  (builds the shared package first)

import { Builder } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version;
const XPI = path.join(ROOT, 'dist', `open-sesame-${VERSION}.zip`); // the same package as Chrome's
const ADDON_ID = 'open-sesame@jmlucero.github.io';
const UUID = '0b6f2c1e-5a4d-4e8b-9c3f-1a2b3c4d5e6f'; // fixed so the test knows the extension's URL
const ME = 'me@example.com';

const pad = (n) => String(n).padStart(2, '0');
const utc = (ms) => {
  const d = new Date(Math.floor(ms / 1000) * 1000);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};

const T0 = Date.now();
const s = 1000;
const ev = (lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'];
const ics = [
  'BEGIN:VCALENDAR', 'VERSION:2.0',
  // A: plain Meet, starts at +80 s -> opens at +20 s.
  ...ev([`DTSTART:${utc(T0 + 80 * s)}`, `DTEND:${utc(T0 + 1800 * s)}`, 'UID:a@test', 'SUMMARY:A normal',
    'X-GOOGLE-CONFERENCE:https://meet.google.com/aaa-aaaa-aaa']),
  // B: declined.
  ...ev([`DTSTART:${utc(T0 + 80 * s)}`, `DTEND:${utc(T0 + 1800 * s)}`, 'UID:b@test', 'SUMMARY:B declined',
    'X-GOOGLE-CONFERENCE:https://meet.google.com/bbb-bbbb-bbb', `ATTENDEE;PARTSTAT=DECLINED:mailto:${ME}`]),
  // D: all-day.
  ...ev([`DTSTART;VALUE=DATE:${utc(T0).slice(0, 8)}`, 'UID:d@test', 'SUMMARY:D all day',
    'X-GOOGLE-CONFERENCE:https://meet.google.com/ddd-dddd-ddd']),
  // F: link only in the description, starts at +100 s -> opens at +40 s.
  ...ev([`DTSTART:${utc(T0 + 100 * s)}`, `DTEND:${utc(T0 + 1800 * s)}`, 'UID:f@test', 'SUMMARY:F description',
    'DESCRIPTION:Join: <a href="https://meet.google.com/fff-ffff-fff">link</a>']),
  'END:VCALENDAR',
].join('\r\n');

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/calendar', 'Access-Control-Allow-Origin': '*' });
  res.end(ics);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const icsUrl = `http://127.0.0.1:${server.address().port}/calendar/ical/${encodeURIComponent(ME)}/private-abc/basic.ics`;

const options = new firefox.Options()
  .addArguments('-headless')
  .setPreference('extensions.webextensions.uuids', JSON.stringify({ [ADDON_ID]: UUID }));
const service = new firefox.ServiceBuilder().addArguments('--allow-system-access');
const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(options).setFirefoxService(service).build();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Watches every tab: records the ones that end up on meet.google.com.
const opened = [];
const seen = new Map(); // handle -> resolved?
let main;
async function scanTabs() {
  for (const h of await driver.getAllWindowHandles()) {
    if (h === main || seen.get(h)) continue;
    await driver.switchTo().window(h);
    const url = await driver.getCurrentUrl();
    const m = /meet\.google\.com\/([a-z-]+)/.exec(url);
    if (m) {
      opened.push({ code: m[1], url, at: (Date.now() - T0) / 1000 });
      seen.set(h, true);
    }
  }
  await driver.switchTo().window(main);
}

// Firefox won't let automation navigate to an extension page, so the browser's
// own (privileged) side opens it in a tab, like clicking the extension would,
// and the test then works inside that tab.
async function openExtensionPage(file) {
  const before = new Set(await driver.getAllWindowHandles());
  await driver.setContext('chrome');
  await driver.executeScript(
    `const url = arguments[0];
     gBrowser.selectedTab = gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });`,
    `moz-extension://${UUID}/${file}`);
  await driver.setContext('content');
  for (let i = 0; i < 20; i++) {
    const added = (await driver.getAllWindowHandles()).find((h) => !before.has(h));
    if (added) {
      await driver.switchTo().window(added);
      await sleep(800);
      return added;
    }
    await sleep(250);
  }
  throw new Error(`could not open ${file}`);
}

try {
  await driver.installAddon(XPI, true);
  main = await openExtensionPage('options.html');
  const title = await driver.executeScript("return document.querySelector('h1').textContent");
  assert.equal(title, 'Open Sesame', 'settings page shows real text, not message keys');
  await driver.executeScript(`document.querySelector('#icsUrls').value = ${JSON.stringify(icsUrl)}; document.querySelector('#connect').click();`);
  let check = '';
  for (let i = 0; i < 30 && check !== 'It works'; i++) {
    await sleep(500);
    check = await driver.executeScript("return document.querySelector('#check-title').textContent");
  }
  assert.equal(check, 'It works', 'settings confirm the calendar works');
  const detail = await driver.executeScript("return document.querySelector('#check-detail').textContent");
  console.log('Settings say:', detail);
  assert.match(detail, /Next up: A normal/);

  const optionsTab = main;
  main = await openExtensionPage('popup.html');
  seen.set(optionsTab, true);
  console.log('Popup next meeting:', await driver.executeScript("return document.querySelector('#next-title').textContent"));

  while (Date.now() - T0 < 50 * 1000) {
    await scanTabs();
    await sleep(500);
  }
  // Two extra re-reads must not open anything twice.
  for (let i = 0; i < 2; i++) await driver.executeAsyncScript("chrome.runtime.sendMessage({ type: 'sync' }).then(() => arguments[0]())");
  await sleep(3000);
  await scanTabs();

  console.log('Tabs opened:', opened.map((o) => `${o.code} at ${Math.round(o.at)} s`));
  const count = (c) => opened.filter((o) => o.code === c).length;
  const at = (c) => opened.find((o) => o.code === c)?.at;
  assert.equal(count('aaa-aaaa-aaa'), 1, 'A opens once');
  assert.ok(at('aaa-aaaa-aaa') > 17 && at('aaa-aaaa-aaa') < 28, `A opens around 20 s (was ${at('aaa-aaaa-aaa')})`);
  assert.ok(opened.find((o) => o.code === 'aaa-aaaa-aaa').url.includes('authuser=me%40example.com'), 'Meet opens with the calendar account');
  assert.equal(count('fff-ffff-fff'), 1, 'F opens once');
  assert.ok(at('fff-ffff-fff') > 37, `F opens around 40 s (was ${at('fff-ffff-fff')})`);
  assert.equal(count('bbb-bbbb-bbb'), 0, 'declined never opens');
  assert.equal(count('ddd-dddd-ddd'), 0, 'all-day never opens');
  console.log('Firefox: all checks passed');
} finally {
  await driver.quit();
  server.close();
}
