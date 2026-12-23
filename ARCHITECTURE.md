# Architecture

Open Sesame is a Manifest V3 extension for Chrome and Firefox in plain
JavaScript (no build step for Chrome). It opens the video call of each Google Calendar meeting a minute before
it starts.

## Components

- `background.js`: the background service worker. Every 2 minutes it downloads
  the calendar, schedules one Chrome alarm per meeting at (start − lead time)
  and, when an alarm fires, opens the meeting's first video link. Work goes
  through a single queue (`serial`) so a re-read and an alarm can't open two
  tabs at once. Opened meetings are remembered for 12 hours in
  `chrome.storage.local`.
- `lib/ics.js`: parses the `.ics` feed with ical.js. Handles moved instances of
  recurring meetings (RECURRENCE-ID) and skips cancelled, declined
  (PARTSTAT=DECLINED for your email) and all-day events. A malformed event is
  skipped and counted, never stops the rest.
- `lib/links.js`: finds Meet, Zoom and Teams links in Google's
  `X-GOOGLE-CONFERENCE` field, the location and the description, in that order.
- `lib/i18n.js` + `_locales/`: English and Spanish strings, picked by Chrome
  from the browser language.
- `options.html/js`: settings; "Connect calendar" saves the address, runs a
  read and reports whether it works. `popup.html/js`: upcoming openings;
  clicking one asks the worker to open it now (it then counts as opened).

## Where the calendar comes from

Google Calendar's **secret address in iCal format**. No OAuth and no Google
Cloud project. The account email is read from the address itself and used to
(a) detect meetings you declined and (b) open Meet with that account
(`authuser`).

Known limit: Google can take a few minutes to publish new or moved events to
the iCal feed.

## Where it runs

In the user's own Chrome, loaded as an unpacked extension. Nothing runs
anywhere else. Alarms only fire while Chrome is running.

## Chrome and Firefox

One codebase and one package. `manifest.json` carries both browsers' keys:
Chrome runs `background.service_worker` and ignores the Firefox block; Firefox
ignores the service worker and runs `background.scripts` as an event page, and
reads `browser_specific_settings` (add-on id `open-sesame@jmlucero.github.io`,
Firefox 140+, 142+ on Android, and the `data_collection_permissions: none`
declaration addons.mozilla.org requires). `scripts/package.sh` builds
`dist/open-sesame-<version>.zip` for both stores and runs Mozilla's linter on it.

## Shipping a change

Edit, then reload the extension in `chrome://extensions`. Run
`npx playwright test` and `npm run test:firefox` before committing; rebuild the README images with
`node scripts/demo/make-demo.mjs` when the UI changes. To release, bump the
version in `manifest.json`, run `npm run package` and upload the zip to both
stores (manually: neither store's API is set up).

## Dependencies

- ical.js 2.2.1 (MPL-2.0), vendored unmodified in `lib/vendor/`.
- Tests and demo: `@playwright/test` 1.65.2 (Chrome), `selenium-webdriver`
  4.54.0 (Firefox; Selenium Manager downloads Firefox and geckodriver),
  `web-ext` 10.9.0 (Mozilla's linter and packager), and `ffmpeg` for the GIF.

## Decisions

- 2026-12-02: started from `ito-ops/meeting-auto-opener` (MIT). Dropped its
  "Google Calendar API" mode (it needs your own OAuth client in Google Cloud).
  Replaced its hand-written iCal parser with ical.js, which handles moved
  instances and rules like "third Tuesday of the month". Only one link opens
  per meeting.
- 2026-12-02: English and Spanish UI through Chrome's `_locales`, English as
  the default.
- 2026-12-03: Firefox support with the same code and the same package (1.0.1).
  Firefox blocks automation from navigating to extension pages, so its test
  opens them from the browser's privileged side (geckodriver
  `--allow-system-access`). web-ext crashes on Node 25, so `package.sh` runs it
  with an older Node from PATH (or `LINT_NODE`).
- 2026-12-23: popup redesign, and clicking a meeting opens it now through the
  worker's own `handleOpen`, so it counts as opened and never opens twice (1.0.3).
