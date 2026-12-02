// Settings shared by the background worker, the settings page and the popup.

export const DEFAULTS = {
  // Secret iCal (.ics) addresses, one per line.
  icsUrls: '',
  // How many minutes before the start to open the meeting.
  leadMinutes: 1,
  // How many hours ahead meetings get scheduled.
  lookaheadHours: 24,
  // Which kinds of links to open.
  openZoom: true,
  openMeet: true,
  openTeams: false,
  // System notification when a meeting opens.
  notify: true,
  // Bring the Chrome window to the front.
  focusWindow: true,
  // Make the new tab the active one.
  activateTab: true,
  // How often to re-read the calendar (minutes).
  refreshMinutes: 2,
  // Google account to open Meet with. Empty = taken from the iCal address
  // (works for the primary calendar).
  account: '',
};

export async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

export async function setSettings(patch) {
  await chrome.storage.sync.set(patch);
}
