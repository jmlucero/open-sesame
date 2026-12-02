# Open Sesame privacy policy

*Last updated: December 2, 2026*

Open Sesame is a Chrome extension that opens the video call of your next
Google Calendar meeting one minute before it starts.

## What it uses

- **Your calendar's secret iCal address**, which you paste in the settings.
  It's stored in Chrome's extension storage (`chrome.storage.sync`), so it
  follows your Chrome profile like any other extension setting.
- **Your calendar events**, downloaded from that address on
  `calendar.google.com` every few minutes. From them the extension keeps only
  what it needs to schedule the next 24 hours: title, start time and video
  call link of each meeting. That list stays in `chrome.storage.local` on your
  computer.
- **Your email address**, read from the calendar address itself, to skip the
  meetings you declined and to open Meet with the right Google account.

## What it doesn't do

- It doesn't send your data anywhere. The only network requests it makes are
  to `calendar.google.com`, to download your own calendar.
- No servers, analytics, ads, tracking or third-party code.
- It doesn't sell or share your data, and doesn't use it for anything other
  than opening your meetings.

## Removing your data

Clear the address in the settings, or uninstall the extension: Chrome deletes
everything it stored. If you think your secret address leaked, reset it in
Google Calendar (Settings → your calendar → Integrate calendar).

## Contact

Open an issue at https://github.com/jmlucero/open-sesame/issues.
