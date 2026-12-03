// Tiny wrapper over chrome.i18n. Strings live in _locales/<lang>/messages.json;
// Chrome picks the language of the browser (Spanish or English, English otherwise).

export function t(key, ...subs) {
  return chrome.i18n.getMessage(key, subs.map(String)) || key;
}

export const lang = () => chrome.i18n.getUILanguage();

// Builds a message that may contain <em> and <strong> as DOM nodes; any other
// markup stays plain text. (No innerHTML: store reviewers flag it.)
function setRichText(el, message) {
  el.replaceChildren();
  let parent = el;
  for (const part of message.split(/(<\/?(?:em|strong)>)/)) {
    const open = /^<(em|strong)>$/.exec(part);
    if (open) {
      const node = document.createElement(open[1]);
      el.appendChild(node);
      parent = node;
    } else if (/^<\/(em|strong)>$/.test(part)) {
      parent = el;
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  }
}

// Fills elements marked with data-i18n (text), data-i18n-html (text with
// <em>/<strong>), data-i18n-title and data-i18n-placeholder.
export function localize(root = document) {
  document.documentElement.lang = lang();
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) setRichText(el, t(el.dataset.i18nHtml));
  for (const el of root.querySelectorAll('[data-i18n-title]')) {
    el.title = t(el.dataset.i18nTitle);
    el.setAttribute('aria-label', el.title);
  }
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
}

export function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

// "Today" / "Tomorrow" / "Thursday, December 3". lower=true for use mid-sentence.
export function dayLabel(ts, lower = false) {
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return t(lower ? 'todayLower' : 'today');
  if (d.toDateString() === new Date(today.getTime() + 86400000).toDateString()) {
    return t(lower ? 'tomorrowLower' : 'tomorrow');
  }
  const s = d.toLocaleDateString(lang(), { weekday: 'long', day: 'numeric', month: 'long' });
  if (lower) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function meetingsCount(n, video = false) {
  const base = video ? 'videoMeetings' : 'meetings';
  return n === 1 ? t(`${base}One`) : t(`${base}Many`, n);
}
