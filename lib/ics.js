// Reads an .ics calendar (Google Calendar's "secret address in iCal format")
// and returns the meetings with a video call link that start inside the
// requested window.
//
// Parsing and recurrence expansion are done by ical.js (Mozilla, MPL-2.0,
// unmodified, in lib/vendor/). What is handled here is Google-specific:
//  - a moved instance of a recurring meeting arrives as a separate VEVENT with
//    the same UID and a RECURRENCE-ID: the moved one counts, not the original;
//  - cancelled meetings (STATUS:CANCELLED) and the ones you declined
//    (ATTENDEE ... PARTSTAT=DECLINED with your email) are not opened;
//  - all-day events are not opened.

import ICAL from './vendor/ical.js';
import { extractLinks } from './links.js';

const MAX_OCCURRENCES = 20000; // guard against odd recurrence rules
const DAY_MS = 24 * 3600 * 1000;

// Offset (ms) between an IANA zone and UTC at a given instant. One formatter
// per zone, created once: creating it is the expensive part.
const formatters = new Map();
function tzOffsetMs(timeZone, date) {
  let dtf = formatters.get(timeZone);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(timeZone, dtf);
  }
  const p = {};
  for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - date.getTime();
}

// Wall-clock time in an IANA zone -> UTC instant (DST-aware).
function wallTimeToMs(t, timeZone) {
  const guess = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const off = tzOffsetMs(timeZone, new Date(guess));
  let ms = guess - off;
  const off2 = tzOffsetMs(timeZone, new Date(ms));
  if (off2 !== off) ms = guess - off2;
  return ms;
}

// ICAL.Time -> milliseconds. If the zone is declared in the file (VTIMEZONE)
// or is UTC, ical.js resolves it; an undeclared TZID is resolved with the
// browser's own time zone database.
function toMs(time, tzid) {
  const zone = time.zone;
  const known = zone && zone !== ICAL.Timezone.localTimezone && zone.tzid !== 'floating';
  if (known || !tzid) return time.toJSDate().getTime();
  try {
    return wallTimeToMs(time, tzid);
  } catch {
    return time.toJSDate().getTime(); // unknown zone: local time
  }
}

function startTzid(vevent) {
  const p = vevent.getFirstProperty('dtstart');
  return p ? p.getParameter('tzid') : null;
}

function isCancelled(vevent) {
  return String(vevent.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED';
}

function declinedBy(vevent, selfEmail) {
  if (!selfEmail) return false;
  const me = selfEmail.toLowerCase();
  return vevent.getAllProperties('attendee').some((a) => {
    const who = String(a.getFirstValue() || '').replace(/^mailto:/i, '').toLowerCase();
    return who === me && String(a.getParameter('partstat') || '').toUpperCase() === 'DECLINED';
  });
}

function linksOf(vevent, opts) {
  const fields = ['x-google-conference', 'location', 'url', 'description'];
  const text = fields.map((f) => String(vevent.getFirstPropertyValue(f) || '')).join('\n');
  return extractLinks(text, opts);
}

// Builds the entry for one occurrence, or null if it should not open.
function toEntry(vevent, startMs, opts, selfEmail) {
  if (isCancelled(vevent) || declinedBy(vevent, selfEmail)) return null;
  const links = linksOf(vevent, opts);
  if (links.length === 0) return null;
  const uid = String(vevent.getFirstPropertyValue('uid') || '');
  const title = String(vevent.getFirstPropertyValue('summary') || '');
  return { id: `${uid}@${startMs}`, title, start: startMs, links, source: 'ics' };
}

// text: .ics content. opts: { openZoom, openMeet, openTeams }.
// windowStart / windowEnd: Date. selfEmail: your email (to know what you declined).
export function parseICS(text, opts, windowStart, windowEnd, selfEmail = '') {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) {
    ICAL.TimezoneService.register(tz);
  }

  const from = windowStart.getTime();
  const to = windowEnd.getTime();
  const out = [];
  const vevents = root.getAllSubcomponents('vevent');

  // Moved or edited instances: treated as standalone events with their own
  // date, and remembered so the original occurrence is skipped.
  const overridden = new Set(); // `${uid}@${RECURRENCE-ID in ms}`
  let skipped = 0;
  for (const ve of vevents) {
    const rid = ve.getFirstProperty('recurrence-id');
    if (!rid) continue;
    try {
      const uid = String(ve.getFirstPropertyValue('uid') || '');
      overridden.add(`${uid}@${toMs(rid.getFirstValue(), rid.getParameter('tzid'))}`);
      const dtstart = ve.getFirstPropertyValue('dtstart');
      if (!dtstart || dtstart.isDate) continue;
      const startMs = toMs(dtstart, startTzid(ve));
      if (startMs < from || startMs > to) continue;
      const entry = toEntry(ve, startMs, opts, selfEmail);
      if (entry) out.push(entry);
    } catch (e) {
      skipped++; // one malformed event doesn't stop the rest
      console.warn('Skipped event', e);
    }
  }

  for (const ve of vevents) {
    if (ve.hasProperty('recurrence-id')) continue;
    try {
      const dtstart = ve.getFirstPropertyValue('dtstart');
      if (!dtstart || dtstart.isDate) continue; // all-day
      const tzid = startTzid(ve);
      const uid = String(ve.getFirstPropertyValue('uid') || '');

      if (!ve.hasProperty('rrule')) {
        const startMs = toMs(dtstart, tzid);
        if (startMs < from || startMs > to) continue;
        const entry = toEntry(ve, startMs, opts, selfEmail);
        if (entry) out.push(entry);
        continue;
      }

      // Recurring meeting: ical.js applies RRULE, RDATE and EXDATE.
      const event = new ICAL.Event(ve, { exceptions: [] });
      const it = event.iterator();
      let next;
      let n = 0;
      while ((next = it.next()) && n++ < MAX_OCCURRENCES) {
        // Cheap filter on wall-clock time (off by at most ~14 h per zone)
        // before the exact conversion, which is the expensive part.
        const rough = Date.UTC(next.year, next.month - 1, next.day, next.hour, next.minute, next.second);
        if (rough < from - 2 * DAY_MS) continue;
        if (rough > to + 2 * DAY_MS) break;
        const startMs = toMs(next, tzid);
        if (startMs > to) break;
        if (startMs < from) continue;
        if (overridden.has(`${uid}@${startMs}`)) continue;
        const entry = toEntry(ve, startMs, opts, selfEmail);
        if (entry) out.push(entry);
      }
    } catch (e) {
      skipped++;
      console.warn('Skipped event', e);
    }
  }

  out.sort((a, b) => a.start - b.start);
  out.skipped = skipped;
  return out;
}

// Gets your email out of Google's secret address:
// .../calendar/ical/<encoded email>/private-.../basic.ics
export function emailFromIcsUrl(url) {
  const m = /\/calendar\/ical\/([^/]+)\//.exec(url || '');
  if (!m) return '';
  const id = decodeURIComponent(m[1]);
  return id.includes('@') && !id.endsWith('calendar.google.com') ? id : '';
}
