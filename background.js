// Background worker: every few minutes it reads the calendar, schedules one
// alarm per meeting at (start - lead minutes) and, when the alarm fires,
// opens the video call link in a new tab.

import { getSettings } from './lib/settings.js';
import { parseICS, emailFromIcsUrl } from './lib/ics.js';
import { t } from './lib/i18n.js';

const REFRESH_ALARM = 'refresh';
const OPEN_PREFIX = 'open:';
const GRACE_MS = 5 * 60 * 1000; // if Chrome starts <5 min into a meeting, still open it

// --- one thing at a time ---------------------------------------------------
// The periodic re-read and an open alarm can fire together; run in parallel,
// both would see the meeting as "not opened yet" and open two tabs.
// Everything goes through this queue.

let queue = Promise.resolve();
function serial(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

// --- lifecycle -------------------------------------------------------------

chrome.runtime.onInstalled.addListener((details) => {
  serial(init);
  // First install: open the settings so the calendar can be connected.
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(() => serial(init));

async function init() {
  const s = await getSettings();
  await chrome.alarms.create(REFRESH_ALARM, { periodInMinutes: Math.max(1, s.refreshMinutes) });
  await sync();
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFRESH_ALARM) {
    serial(sync);
  } else if (alarm.name.startsWith(OPEN_PREFIX)) {
    serial(() => handleOpen(alarm.name.slice(OPEN_PREFIX.length)));
  }
});

// Settings saved: reschedule the periodic re-read and read again.
chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === 'sync') serial(init);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'sync') {
    serial(sync)
      .then((state) => sendResponse({ ok: true, state }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  // Clicked in the popup: open it now; it counts as opened, so the alarm
  // won't open a second tab.
  if (msg?.type === 'open' && msg.id) {
    serial(() => handleOpen(msg.id, true))
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  return false;
});

// --- reading the calendar --------------------------------------------------

function icsUrlList(s) {
  return (s.icsUrls || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
}

async function getEvents(s, windowStart, windowEnd) {
  const all = [];
  let skipped = 0;
  for (const u of icsUrlList(s)) {
    let res;
    try {
      res = await fetch(u, { cache: 'no-store' });
    } catch (e) {
      throw new Error(t('errFetch', e.message || e));
    }
    if (!res.ok) {
      if (res.status === 404 && u.includes('/public/')) throw new Error(t('errPublic'));
      if (res.status === 404) throw new Error(t('err404'));
      throw new Error(t('errHttp', res.status));
    }
    const text = await res.text();
    const email = s.account || emailFromIcsUrl(u);
    const parsed = parseICS(text, s, new Date(windowStart), new Date(windowEnd), email);
    skipped += parsed.skipped || 0;
    for (const ev of parsed) {
      ev.account = email;
      if (!ev.title) ev.title = t('untitled');
      all.push(ev);
    }
  }
  // The same meeting may come from two calendars: open it once.
  const seen = new Set();
  const events = all.filter((ev) => {
    const key = `${ev.start}|${ev.links[0].url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { events, skipped };
}

// --- scheduling ------------------------------------------------------------

async function sync() {
  const s = await getSettings();
  const now = Date.now();
  const windowStart = now - GRACE_MS;
  const windowEnd = now + s.lookaheadHours * 3600 * 1000;

  let events = [];
  let skipped = 0;
  let error = '';
  const needsSetup = icsUrlList(s).length === 0; // not an error: nothing connected yet
  try {
    if (!needsSetup) {
      ({ events, skipped } = await getEvents(s, windowStart, windowEnd));
    }
  } catch (e) {
    error = String(e.message || e);
  }

  const { opened = {} } = await chrome.storage.local.get('opened');
  for (const k of Object.keys(opened)) {
    if (opened[k] < now - 12 * 3600 * 1000) delete opened[k];
  }

  // If reading failed (offline, Google down), keep the alarms already
  // scheduled instead of wiping them.
  if (error && icsUrlList(s).length > 0) {
    await chrome.storage.local.set({ opened, lastSync: now, lastError: error });
    return chrome.storage.local.get(null);
  }

  // Rebuild the alarms from scratch with what was just read.
  for (const a of await chrome.alarms.getAll()) {
    if (a.name.startsWith(OPEN_PREFIX)) await chrome.alarms.clear(a.name);
  }

  const lead = s.leadMinutes * 60 * 1000;
  const pending = {};
  const due = [];

  for (const ev of events) {
    if (opened[ev.id]) continue;
    if (ev.start < now - GRACE_MS) continue;
    const openAt = ev.start - lead;
    const entry = { title: ev.title, links: ev.links, start: ev.start, openAt, account: ev.account };
    pending[ev.id] = entry;
    if (openAt <= now + 2000) {
      due.push(ev.id); // already time (or Chrome was closed): open now
    } else {
      await chrome.alarms.create(OPEN_PREFIX + ev.id, { when: openAt });
    }
  }

  for (const id of due) {
    await openLinks(pending[id], s);
    opened[id] = Date.now();
    delete pending[id];
  }

  const state = { pending, scheduled: toScheduled(pending), opened, skipped, needsSetup, lastSync: now, lastError: error };
  await chrome.storage.local.set(state);
  await updateBadge(state.scheduled.length);
  return state;
}

function toScheduled(pending) {
  return Object.entries(pending)
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => a.openAt - b.openAt);
}

// --- opening ---------------------------------------------------------------

async function handleOpen(id, byHand = false) {
  const { pending = {}, opened = {} } = await chrome.storage.local.get(['pending', 'opened']);
  const entry = pending[id];
  if (!entry || opened[id]) return;
  let s = await getSettings();
  // Opened by hand: bring the tab to the front, no notification.
  if (byHand) s = { ...s, activateTab: true, focusWindow: false, notify: false };
  await openLinks(entry, s);
  opened[id] = Date.now();
  delete pending[id];
  const scheduled = toScheduled(pending);
  await chrome.storage.local.set({ opened, pending, scheduled });
  await updateBadge(scheduled.length);
}

// Meet opens with the Google account that owns the calendar, not with the
// browser's first account.
function withAccount(link, account) {
  if (link.kind !== 'meet' || !account) return link.url;
  try {
    const u = new URL(link.url);
    u.searchParams.set('authuser', account);
    return u.toString();
  } catch {
    return link.url;
  }
}

// Only the first link opens: Google's own video call link
// (X-GOOGLE-CONFERENCE) when there is one, otherwise the first one found in
// the location or description.
async function openLinks(entry, s) {
  const link = entry.links[0];
  if (!link) return;
  let tab;
  try {
    tab = await chrome.tabs.create({ url: withAccount(link, entry.account), active: s.activateTab });
  } catch (e) {
    console.error('Could not open link', link.url, e);
    return;
  }
  if (s.focusWindow && tab?.windowId != null) {
    try {
      await chrome.windows.update(tab.windowId, { focused: true, drawAttention: true });
    } catch {
      /* the window may be gone */
    }
  }
  if (s.notify) {
    try {
      await chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: t('notifyTitle'),
        message: entry.title,
        priority: 2,
      });
    } catch {
      /* notifications unavailable */
    }
  }
}

async function updateBadge(n) {
  try {
    await chrome.action.setBadgeText({ text: n > 0 ? String(n) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#1a73e8' });
  } catch {
    /* no action icon available */
  }
}
