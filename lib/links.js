// Extracts conference (Zoom / Meet / Teams) links from arbitrary text such as an
// event description, location field or Google Calendar conferenceData.

const PATTERNS = {
  zoom: /https:\/\/[a-z0-9.-]*zoom\.us\/[^\s<>"'`\\)\]}]+/gi,
  meet: /https:\/\/meet\.google\.com\/[a-z0-9-]+(?:\?[^\s<>"'`\\)\]}]*)?/gi,
  teams: /https:\/\/teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)\/[^\s<>"'`\\)\]}]+/gi,
};

// Trim trailing punctuation that commonly clings to URLs in prose, and un-escape
// the couple of HTML entities Google sometimes leaves in descriptions.
function clean(url) {
  return url
    .replace(/&amp;/g, '&')
    .replace(/[.,;:!?]+$/, '');
}

// text: string to scan. opts: { openZoom, openMeet, openTeams }.
// Returns a de-duplicated array of { kind, url }, in the order the links
// appear in the text (callers put the event's own conference field first).
export function extractLinks(text, opts) {
  if (!text) return [];
  const found = [];
  const scan = (kind, enabled) => {
    if (!enabled) return;
    const re = PATTERNS[kind];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      found.push({ kind, url: clean(m[0]), at: m.index });
    }
  };
  scan('zoom', opts.openZoom);
  scan('meet', opts.openMeet);
  scan('teams', opts.openTeams);
  found.sort((a, b) => a.at - b.at);
  for (const l of found) delete l.at;

  const seen = new Set();
  return found.filter((l) => {
    if (seen.has(l.url)) return false;
    seen.add(l.url);
    return true;
  });
}
