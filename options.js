import { DEFAULTS, getSettings, setSettings } from './lib/settings.js';
import { t, localize, fmtTime, dayLabel, meetingsCount } from './lib/i18n.js';

const $ = (id) => document.getElementById(id);

const NUMBERS = {
  leadMinutes: [0, 60],
  lookaheadHours: [1, 168],
  refreshMinutes: [1, 120],
};
const CHECKS = ['openMeet', 'openZoom', 'openTeams', 'activateTab', 'focusWindow', 'notify'];

// --- connection result -----------------------------------------------------

function showCheck(kind, title, detail = '') {
  const box = $('check');
  box.hidden = false;
  box.className = `check ${kind}`;
  $('check-title').textContent = title;
  $('check-detail').textContent = detail;
}

function showState(state, hours) {
  if (state.lastError) {
    showCheck('bad', t('broken'), state.lastError);
    return;
  }
  if (!state.lastSync) return;
  const list = (state.scheduled || []).slice().sort((a, b) => a.start - b.start);
  if (list.length === 0) {
    showCheck('ok', t('works'), t('worksNone', hours));
    return;
  }
  const first = list[0];
  showCheck('ok', t('works'), t('worksSome', meetingsCount(list.length, true), hours, first.title,
    dayLabel(first.start, true), fmtTime(first.start)));
}

$('connect').addEventListener('click', async () => {
  const icsUrls = $('icsUrls').value.trim();
  if (!icsUrls) {
    showCheck('bad', t('missingTitle'), t('missingDetail'));
    return;
  }
  const btn = $('connect');
  btn.disabled = true;
  btn.textContent = t('testing');
  showCheck('busy', t('checking'));
  try {
    await setSettings({ icsUrls });
    const res = await chrome.runtime.sendMessage({ type: 'sync' });
    const s = await getSettings();
    if (res?.state) showState(res.state, s.lookaheadHours);
    else showCheck('bad', t('broken'), res?.error || t('cantTest'));
  } finally {
    btn.disabled = false;
    btn.textContent = t('connect');
  }
});

// --- everything else saves itself ------------------------------------------

let savedTimer;
function flashSaved() {
  $('saved').textContent = t('saved');
  $('saved').classList.add('show');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => $('saved').classList.remove('show'), 1600);
}

function clamp(n, min, max, fallback) {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

for (const [key, [min, max]] of Object.entries(NUMBERS)) {
  $(key).addEventListener('change', async () => {
    const v = clamp(+$(key).value, min, max, DEFAULTS[key]);
    $(key).value = v;
    await setSettings({ [key]: v });
    flashSaved();
  });
}
for (const key of CHECKS) {
  $(key).addEventListener('change', async () => {
    await setSettings({ [key]: $(key).checked });
    flashSaved();
  });
}
$('account').addEventListener('change', async () => {
  await setSettings({ account: $('account').value.trim() });
  flashSaved();
});

async function load() {
  const s = await getSettings();
  $('icsUrls').value = s.icsUrls;
  $('account').value = s.account;
  for (const key of Object.keys(NUMBERS)) $(key).value = s[key];
  for (const key of CHECKS) $(key).checked = s[key];
  if (s.icsUrls) showState(await chrome.storage.local.get(null), s.lookaheadHours);
}

localize();
load();
