<p align="center">
  <img src="icons/icon128.png" width="72" alt="" />
</p>

<h1 align="center">Open Sesame</h1>

<p align="center">
  A Chrome and Firefox extension that opens your Google Meet one minute before every meeting.<br />
  No sign-in, no Google Cloud project, nothing sent anywhere.
</p>

<p align="center"><a href="README.es.md">Leer en español</a></p>

<p align="center">
  <img src="docs/demo.gif" width="800" alt="Open Sesame shows the next meeting counting down, then opens the Meet tab by itself one minute before the start" />
</p>

## Why

Most "auto-join" extensions ask you to sign in with Google and then quietly
never open anything: the sign-in breaks, the OAuth app sits "under review", or
they only look for links pasted in the event description, while Google keeps
the Meet link in a separate field.

Open Sesame reads your calendar through its **secret iCal address**, the private
read-only link Google Calendar gives every calendar. It finds the video link
where Google actually puts it, schedules a Chrome alarm per meeting and, one
minute before the start, opens the call in a new tab and brings Chrome to the
front.

- Google Meet, Zoom and (optionally) Microsoft Teams.
- Recurring meetings, including single occurrences you moved.
- Skips meetings you declined, cancelled ones and all-day events.
- Opens Meet with the Google account that owns the calendar, even if you have
  several accounts in Chrome.
- Never opens the same meeting twice.
- English and Spanish, following your browser's language.

## Install

**Chrome:** [install Open Sesame from the Chrome Web Store](https://chromewebstore.google.com/detail/jindobagogpllamdjchbkhbhfkpjcodd), then pin it:
click the puzzle piece next to the address bar, then the pin next to Open
Sesame. Its icon is a white clock on a blue square. The settings open by
themselves after installing.

**Firefox** (140 or later): the addons.mozilla.org listing is waiting for
Mozilla's review. Until then you can try it: download this repository
(**Code → Download ZIP**), unzip it, open `about:debugging#/runtime/this-firefox`,
click **Load Temporary Add-on** and pick the `manifest.json` in that folder.
Temporary add-ons are removed when Firefox closes.

<details>
<summary>Install from source in Chrome</summary>

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it.
2. In Chrome, go to `chrome://extensions` and turn on **Developer mode**
   (top right).
3. Click **Load unpacked** and choose the unzipped folder.

</details>

## Connect your calendar

1. In [Google Calendar](https://calendar.google.com), open **Settings**, pick
   your calendar on the left and scroll down to **Integrate calendar**.
2. Copy the **Secret address in iCal format**. Not the public address: that one
   only works if your calendar is public.
3. Click the Open Sesame icon → **Settings**, paste the address and click
   **Connect calendar**. It tells you right there whether it works and which
   meeting comes next.

<p align="center">
  <img src="docs/settings.png" width="560" alt="The settings page confirming the calendar works and showing the next meeting" />
</p>

From then on there's nothing to do. Click the icon any time to see what's coming:

<p align="center">
  <img src="docs/popup.png" width="300" alt="The popup with the next meeting highlighted and the rest grouped by day" />
</p>

## Privacy

- The secret address works like a read-only password for your calendar. Open
  Sesame stores it in Chrome's extension storage and only ever sends it to
  `calendar.google.com` to download your calendar.
- There is no server, analytics or tracking. The only permission over websites
  is `calendar.google.com`.
- If the address leaks, you can reset it in Google Calendar (same **Integrate
  calendar** section) and paste the new one.

## Good to know

- **Chrome has to be running.** If Chrome starts less than five minutes into a
  meeting, the meeting still opens.
- **Last-minute meetings.** Google can take a few minutes to publish new or
  moved events to the iCal address, so a meeting created two minutes before it
  starts may not open by itself.
- **Teams** is off by default; turn it on in Settings.
- **Several calendars:** paste one address per line.

## Development

The extension is plain JavaScript with no build step. Calendar parsing and
recurrence expansion use [ical.js](https://github.com/kewisch/ical.js) 2.2.1,
included unmodified in `lib/vendor/`.

```
npm install
npx playwright test             # Chrome end-to-end tests, about 2 minutes
npm run test:firefox            # Firefox end-to-end test, about 1 minute
npm run package                 # one zip for both stores, in dist/
node scripts/demo/make-demo.mjs # rebuilds the GIF and screenshots in docs/
```

The tests load the extension in headless Chromium, serve it a sample calendar
and check which tabs open and when, through Chrome's real alarms, including
after Chrome puts the extension to sleep.

## Credits and license

Open Sesame started from
[ito-ops/meeting-auto-opener](https://github.com/ito-ops/meeting-auto-opener)
(MIT). It's released under the [MIT license](LICENSE). ical.js is distributed
under the Mozilla Public License 2.0; its notice is kept in
`lib/vendor/ical.js`.
