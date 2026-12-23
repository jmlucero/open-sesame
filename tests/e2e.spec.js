// End-to-end test: loads the extension in headless Chromium, serves it a
// sample .ics calendar (in Google's export format) and watches which tabs it
// opens and when. Openings go through Chrome's real alarms, not a test hook.

import { test, expect, chromium } from '@playwright/test';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ME = 'me@example.com';

const pad = (n) => String(n).padStart(2, '0');
function fmtUTC(ms) {
  const d = new Date(Math.floor(ms / 1000) * 1000);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}
// Wall-clock time of an IANA zone at an instant (iCal format, no Z).
function fmtWall(ms, timeZone) {
  const p = {};
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  for (const x of dtf.formatToParts(new Date(Math.floor(ms / 1000) * 1000))) p[x.type] = x.value;
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}
function fmtDate(ms) {
  return fmtUTC(ms).slice(0, 8);
}

function buildIcs(T0, version = 1) {
  const s = 1000;
  const ev = (lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'];
  const ba = 'America/Argentina/Buenos_Aires';
  return [
    'BEGIN:VCALENDAR',
    'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
    'VERSION:2.0',
    'X-WR-TIMEZONE:America/Argentina/Buenos_Aires',
    'BEGIN:VTIMEZONE', `TZID:${ba}`, 'X-LIC-LOCATION:' + ba,
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'DTSTART:19700101T000000', 'END:STANDARD',
    'END:VTIMEZONE',
    // A: plain meeting with Meet added through Google's button.
    ...ev([`DTSTART:${fmtUTC(T0 + 80 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:a@google.com',
      'SUMMARY:A normal', 'X-GOOGLE-CONFERENCE:https://meet.google.com/aaa-aaaa-aaa',
      'DESCRIPTION:Join with Google Meet: https://meet.google.com/aaa-aaaa-aaa\\nOr dial: (AR) +54 11 3986-3700',
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=${ME};X-NUM-GUESTS=0:mailto:${ME}`,
      'STATUS:CONFIRMED']),
    // B: you declined it.
    ...ev([`DTSTART:${fmtUTC(T0 + 80 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:b@google.com',
      'SUMMARY:B declined', 'X-GOOGLE-CONFERENCE:https://meet.google.com/bbb-bbbb-bbb',
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=DECLINED;RSVP=TRUE`,
      ` ;CN=${ME};X-NUM-GUESTS=0:mailto:${ME}`, 'STATUS:CONFIRMED']),
    // C: cancelled.
    ...ev([`DTSTART:${fmtUTC(T0 + 80 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:c@google.com',
      'SUMMARY:C cancelled', 'X-GOOGLE-CONFERENCE:https://meet.google.com/ccc-cccc-ccc', 'STATUS:CANCELLED']),
    // D: all-day.
    ...ev([`DTSTART;VALUE=DATE:${fmtDate(T0)}`, `DTEND;VALUE=DATE:${fmtDate(T0 + 86400 * s)}`, 'UID:d@google.com',
      'SUMMARY:D all day', 'X-GOOGLE-CONFERENCE:https://meet.google.com/ddd-dddd-ddd']),
    // E: daily since yesterday at the time of T0+80s; today's one was moved to T0+140s.
    ...ev([`DTSTART;TZID=${ba}:${fmtWall(T0 + 80 * s - 86400 * s, ba)}`,
      `DTEND;TZID=${ba}:${fmtWall(T0 + 1800 * s - 86400 * s, ba)}`, 'RRULE:FREQ=DAILY;COUNT=10',
      'UID:e@google.com', 'SUMMARY:E recurring', 'X-GOOGLE-CONFERENCE:https://meet.google.com/eee-eeee-eee']),
    ...ev([`DTSTART:${fmtUTC(T0 + 140 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`,
      `RECURRENCE-ID;TZID=${ba}:${fmtWall(T0 + 80 * s, ba)}`, 'UID:e@google.com',
      'SUMMARY:E recurring (moved)', 'X-GOOGLE-CONFERENCE:https://meet.google.com/eee-eeee-eee']),
    // F: the link is only in the description, as HTML.
    ...ev([`DTSTART:${fmtUTC(T0 + 100 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:f@google.com',
      'SUMMARY:F description',
      'DESCRIPTION:Video call link: <a href="https://meet.google.com/fff-ffff-fff">https://meet.google.com/fff-ffff-fff</a><br>More phone numbers: <a href="https://tel.meet/fff-ffff-fff?pin=1">x</a>']),
    // G: Berlin time with no VTIMEZONE declared.
    ...ev([`DTSTART;TZID=Europe/Berlin:${fmtWall(T0 + 110 * s, 'Europe/Berlin')}`,
      `DTEND;TZID=Europe/Berlin:${fmtWall(T0 + 1800 * s, 'Europe/Berlin')}`, 'UID:g@google.com',
      'SUMMARY:G Berlin', 'X-GOOGLE-CONFERENCE:https://meet.google.com/ggg-gggg-ggg']),
    // J: Google's Meet plus a Zoom link in the description: Meet wins.
    ...ev([`DTSTART:${fmtUTC(T0 + 90 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:j@google.com',
      'SUMMARY:J two links', 'X-GOOGLE-CONFERENCE:https://meet.google.com/jjj-jjjj-jjj',
      'DESCRIPTION:Plan B: https://us02web.zoom.us/j/123456789?pwd=abc']),
    // K: starts in 10 minutes; the test opens it by hand from the popup.
    ...ev([`DTSTART:${fmtUTC(T0 + 600 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:k@google.com',
      'SUMMARY:K by hand', 'X-GOOGLE-CONFERENCE:https://meet.google.com/kkk-kkkk-kkk']),
    // H: scheduled in version 1; cancelled in version 2.
    ...ev([`DTSTART:${fmtUTC(T0 + 160 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`, 'UID:h@google.com',
      'SUMMARY:H gets cancelled', 'X-GOOGLE-CONFERENCE:https://meet.google.com/hhh-hhhh-hhh',
      `STATUS:${version === 1 ? 'CONFIRMED' : 'CANCELLED'}`]),
    // I: only appears in version 2.
    ...(version === 1 ? [] : ev([`DTSTART:${fmtUTC(T0 + 150 * s)}Z`, `DTEND:${fmtUTC(T0 + 1800 * s)}Z`,
      'UID:i@google.com', 'SUMMARY:I new', 'X-GOOGLE-CONFERENCE:https://meet.google.com/iii-iiii-iii'])),
    'END:VCALENDAR',
  ].join('\r\n');
}

test('opens each meeting one minute early, exactly once, and skips the ones that should not open', async () => {
  const T0 = Date.now();
  // At 30 s the calendar changes (version 2): only the periodic re-read
  // (every minute) can notice.
  const server = http.createServer((req, res) => {
    const version = Date.now() - T0 < 30 * 1000 ? 1 : 2;
    res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(buildIcs(T0, version));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const icsUrl = `http://127.0.0.1:${server.address().port}/calendar/ical/${encodeURIComponent(ME)}/private-abc123/basic.ics`;

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await context.route('https://meet.google.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Test Meet</title>' })
  );

  const opened = []; // { code, url, at }
  await context.route('https://*.zoom.us/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Test Zoom</title>' })
  );
  context.on('page', (page) => {
    const record = () => {
      const url = page.url();
      const m = /(?:meet\.google\.com\/([a-z-]+))|(zoom\.us)/.exec(url);
      if (m && !opened.some((o) => o.page === page)) opened.push({ code: m[1] || 'zoom', url, at: Date.now() - T0, page });
    };
    page.on('framenavigated', record);
    record();
  });

  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;

  // Configure through the real settings page.
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extId}/options.html`);
  await options.fill('#refreshMinutes', '1');
  await options.locator('#refreshMinutes').dispatchEvent('change');
  await expect(options.locator('#saved')).toHaveText('Changes saved');
  await options.fill('#icsUrls', icsUrl);
  await options.click('#connect');
  // It says right there whether the address works.
  await expect(options.locator('#check-title')).toHaveText('It works', { timeout: 15000 });
  await expect(options.locator('#check-detail')).toContainText('Next up: A normal');

  // The popup shows what is scheduled.
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 380, height: 520 });
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await expect(popup.locator('#next-title')).toBeVisible({ timeout: 15000 });
  await popup.screenshot({ path: 'test-results/popup.png' });
  const titles = [await popup.locator('#next-title').textContent(), ...(await popup.locator('.row-title').allTextContents())];
  console.log('Scheduled:', titles);
  await options.screenshot({ path: 'test-results/options.png', fullPage: true });

  // Clicking a meeting in the popup opens it right away (the popup closes).
  const clicker = await context.newPage();
  await clicker.goto(`chrome-extension://${extId}/popup.html`);
  await clicker.locator('.row', { hasText: 'K by hand' }).click();
  await expect.poll(() => opened.some((o) => o.code === 'kkk-kkkk-kkk'), { timeout: 10000 }).toBe(true);
  await expect(popup.locator('.row', { hasText: 'K by hand' })).toHaveCount(0);

  // Stop the background worker, as Chrome does when it is idle: the alarms
  // have to wake it up.
  const cdp = await context.newCDPSession(popup);
  const transitions = []; // states of the extension's background worker
  cdp.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    for (const v of versions) {
      if (!v.scriptURL.startsWith(`chrome-extension://${extId}/`)) continue;
      const last = transitions[transitions.length - 1];
      if (last?.status !== v.runningStatus) {
        transitions.push({ status: v.runningStatus, at: Math.round((Date.now() - T0) / 1000) });
      }
    }
  });
  await cdp.send('ServiceWorker.enable');
  const stopWorkers = async (label) => {
    await cdp.send('ServiceWorker.stopAllWorkers');
    console.log(`Background worker stopped (${label}) at ${Math.round((Date.now() - T0) / 1000)} s`);
  };
  while (Date.now() - T0 < 12 * 1000) await popup.waitForTimeout(500);
  await stopWorkers('before the first opening');
  while (Date.now() - T0 < 70 * 1000) await popup.waitForTimeout(1000);
  await stopWorkers('after the re-read');

  // Wait until past the last opening (I new: T0+150s - 60s = T0+90s).
  while (Date.now() - T0 < 105 * 1000) await popup.waitForTimeout(1000);
  console.log('Background worker states:', transitions.map((t) => `${t.status}@${t.at}s`).join(' '));
  const stoppedAt = transitions.filter((t) => t.status === 'stopped').map((t) => t.at);
  const runningAt = transitions.filter((t) => t.status === 'running').map((t) => t.at);
  // It was stopped before the first opening and started again on its own.
  expect(stoppedAt.some((t) => t >= 12 && t < 20)).toBe(true);
  expect(runningAt.some((t) => t >= 12 && t <= 21)).toBe(true);

  // Force two extra re-reads: they must not duplicate tabs.
  for (let i = 0; i < 2; i++) {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'sync' }));
  }
  await popup.waitForTimeout(3000);
  await server.close();

  const summary = opened.map((o) => `${o.code} at ${Math.round(o.at / 1000)} s`);
  console.log('Tabs opened:', summary);
  const count = (c) => opened.filter((o) => o.code === c).length;
  const at = (c) => opened.find((o) => o.code === c)?.at / 1000;

  // Opened once, around (start - 60 s).
  expect(count('aaa-aaaa-aaa')).toBe(1);
  expect(at('aaa-aaaa-aaa')).toBeGreaterThan(17);
  expect(at('aaa-aaaa-aaa')).toBeLessThan(28);
  expect(opened.find((o) => o.code === 'aaa-aaaa-aaa').url).toContain('authuser=me%40example.com');
  expect(count('fff-ffff-fff')).toBe(1);
  expect(at('fff-ffff-fff')).toBeGreaterThan(37);
  expect(count('ggg-gggg-ggg')).toBe(1);
  expect(at('ggg-gggg-ggg')).toBeGreaterThan(47);
  expect(at('ggg-gggg-ggg')).toBeLessThan(58);
  // The moved recurring one: once, at the new time, not the old one (T0+20 s).
  expect(count('eee-eeee-eee')).toBe(1);
  expect(at('eee-eeee-eee')).toBeGreaterThan(77);
  // Two links: Google's Meet, never the Zoom.
  expect(count('jjj-jjjj-jjj')).toBe(1);
  expect(count('zoom')).toBe(0);
  // The calendar changed midway: the new one opens, the cancelled one doesn't.
  expect(count('iii-iiii-iii')).toBe(1);
  expect(at('iii-iiii-iii')).toBeGreaterThan(87);
  expect(count('hhh-hhhh-hhh')).toBe(0);
  // Opened by hand: once, never again by its alarm or a re-read.
  expect(count('kkk-kkkk-kkk')).toBe(1);
  // Never: declined, cancelled, all-day.
  expect(count('bbb-bbbb-bbb')).toBe(0);
  expect(count('ccc-cccc-ccc')).toBe(0);
  expect(count('ddd-dddd-ddd')).toBe(0);

  await context.close();
});

// Reads a real public Google calendar (Argentine holidays): proves the
// calendar.google.com permission is enough to fetch it from the extension.
test('reads a real calendar.google.com feed and reports bad addresses', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  // Fresh install: the settings open by themselves, and the popup invites
  // to connect a calendar instead of showing an error.
  await expect.poll(() => context.pages().some((p) => p.url().endsWith('/options.html')), { timeout: 10000 }).toBe(true);
  const fresh = await context.newPage();
  await fresh.goto(`chrome-extension://${extId}/popup.html`);
  await expect(fresh.locator('#setup')).toBeVisible();
  await expect(fresh.locator('#setup .setup-title')).toHaveText('Connect your calendar to start');
  await expect(fresh.locator('#error')).toBeHidden();
  await expect(fresh.locator('#status')).not.toHaveClass(/error/);
  await fresh.screenshot({ path: 'test-results/popup-setup.png' });
  await fresh.close();

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extId}/options.html`);
  await options.fill('#icsUrls',
    'https://calendar.google.com/calendar/ical/es.ar%23holiday%40group.v.calendar.google.com/public/basic.ics');
  await options.click('#connect');
  await expect(options.locator('#check-title')).toHaveText('It works', { timeout: 20000 });
  console.log('With the real calendar:', await options.locator('#check-detail').textContent());
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await expect(popup.locator('#status')).toContainText('Connected');
  await expect(popup.locator('#status')).not.toHaveClass(/error/);

  // A public address of a calendar that isn't public: reported right away.
  await options.fill('#icsUrls',
    'https://calendar.google.com/calendar/ical/nadie.existe.aca.xyz%40gmail.com/public/basic.ics');
  await options.click('#connect');
  await expect(options.locator('#check-title')).toHaveText("It doesn't work", { timeout: 20000 });
  await expect(options.locator('#check-detail')).toContainText('public address');
  await options.screenshot({ path: 'test-results/options-error.png', fullPage: true });
  await popup.reload();
  await expect(popup.locator('#error')).toBeVisible();
  await popup.screenshot({ path: 'test-results/popup-error.png' });
  await context.close();
});

// Every text the extension uses exists in both English and Spanish.
// (Chromium on macOS takes its UI language from the OS, which Playwright
// can't switch, so the Spanish UI itself is checked by hand.)
test('every UI string exists in English and Spanish', async () => {
  const fs = await import('node:fs');
  const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
  const en = JSON.parse(read('_locales/en/messages.json'));
  const es = JSON.parse(read('_locales/es/messages.json'));
  expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  const used = new Set();
  for (const f of ['popup.html', 'options.html']) {
    for (const m of read(f).matchAll(/data-i18n(?:-html|-title|-placeholder)?="([^"]+)"/g)) used.add(m[1]);
  }
  for (const f of ['popup.js', 'options.js', 'background.js', 'lib/i18n.js']) {
    for (const m of read(f).matchAll(/\bt\('([A-Za-z0-9]+)'/g)) used.add(m[1]);
  }
  for (const k of ['meetingsOne', 'meetingsMany', 'videoMeetingsOne', 'videoMeetingsMany']) used.add(k);
  for (const k of used) {
    expect(en[k], `missing English text: ${k}`).toBeTruthy();
    expect(es[k], `missing Spanish text: ${k}`).toBeTruthy();
  }
  console.log(`${used.size} strings checked in both languages`);
});
