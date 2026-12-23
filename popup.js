import { t, localize, fmtTime, dayLabel, meetingsCount } from './lib/i18n.js';
import { getSettings } from './lib/settings.js';

const $ = (id) => document.getElementById(id);

const KIND_NAMES = { meet: 'Google Meet', zoom: 'Zoom', teams: 'Teams' };

function opensIn(ts) {
  const min = Math.round((ts - Date.now()) / 60000);
  if (min <= 0) return t('opensNow');
  if (min < 60) return t('opensInMin', min);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? t('opensInHMin', h, m) : t('opensInH', h);
}

function kindEl(ev) {
  const kind = ev.links?.[0]?.kind;
  if (!kind) return null;
  const el = document.createElement('span');
  el.className = `kind ${kind}`;
  el.textContent = KIND_NAMES[kind] || kind;
  return el;
}

// The meeting card and each row open the meeting when clicked.
function makeOpenable(el, ev) {
  el.classList.add('openable');
  el.dataset.id = ev.id;
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.title = t('openNow');
}

async function openMeeting(id) {
  await chrome.runtime.sendMessage({ type: 'open', id });
  window.close();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('.openable');
  if (el) openMeeting(el.dataset.id);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest?.('.openable');
  if (!el) return;
  e.preventDefault();
  openMeeting(el.dataset.id);
});

function renderStatus(state) {
  const status = $('status');
  status.classList.remove('error', 'idle');
  $('error').hidden = true;
  $('setup').hidden = true;

  if (state.needsSetup) {
    status.classList.add('idle');
    $('status-text').textContent = t('statusSetup');
    $('setup').hidden = false;
    return;
  }

  if (state.lastError) {
    status.classList.add('error');
    $('status-text').textContent = t('statusError');
    $('error-text').textContent = state.lastError;
    $('error').hidden = false;
    return;
  }
  if (!state.lastSync) {
    status.classList.add('idle');
    $('status-text').textContent = t('statusIdle');
    return;
  }
  let text = t('statusOk', fmtTime(state.lastSync), meetingsCount((state.scheduled || []).length));
  if (state.skipped) text += ` · ${t('skipped', state.skipped)}`;
  $('status-text').textContent = text;
}

function render(state, settings) {
  state = state || {};
  renderStatus(state);

  const scheduled = (state.scheduled || []).slice().sort((a, b) => a.openAt - b.openAt);
  const later = $('later');
  later.replaceChildren();
  $('next').hidden = scheduled.length === 0;
  $('empty').hidden = scheduled.length > 0 || !!state.lastError || !!state.needsSetup;
  $('empty').textContent = t('emptyList', settings.lookaheadHours);
  if (scheduled.length === 0) return;

  const [first, ...rest] = scheduled;
  makeOpenable($('next'), first);
  $('next-when').textContent = opensIn(first.openAt);
  $('next-title').textContent = first.title;
  const meta = $('next-meta');
  meta.replaceChildren(document.createTextNode(`${dayLabel(first.start)}, ${fmtTime(first.start)}`));
  const k = kindEl(first);
  if (k) meta.appendChild(k);

  let currentDay = '';
  for (const ev of rest) {
    const day = dayLabel(ev.start);
    if (day !== currentDay) {
      currentDay = day;
      const h = document.createElement('p');
      h.className = 'day';
      h.textContent = day;
      later.appendChild(h);
    }
    const row = document.createElement('div');
    row.className = 'row';
    makeOpenable(row, ev);

    const time = document.createElement('span');
    time.className = 'row-time';
    time.textContent = fmtTime(ev.start);

    const body = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = ev.title;
    title.title = ev.title;
    const rowMeta = document.createElement('div');
    rowMeta.className = 'row-meta';
    rowMeta.textContent = opensIn(ev.openAt);
    const rk = kindEl(ev);
    if (rk) rowMeta.appendChild(rk);
    body.append(title, rowMeta);

    row.append(time, body);
    later.appendChild(row);
  }
}

async function load(state) {
  render(state || (await chrome.storage.local.get(null)), await getSettings());
}

$('refresh').addEventListener('click', async () => {
  const btn = $('refresh');
  btn.classList.add('spinning');
  $('status-text').textContent = t('reading');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'sync' });
    await load(res?.state);
  } finally {
    btn.classList.remove('spinning');
  }
});

const openOptions = () => chrome.runtime.openOptionsPage();
$('options').addEventListener('click', openOptions);
$('fix').addEventListener('click', openOptions);
$('setup-btn').addEventListener('click', openOptions);

chrome.storage.onChanged.addListener((_c, area) => {
  if (area === 'local') load();
});

localize();
load();
