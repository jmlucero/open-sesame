# Open Sesame

Chrome extension that opens each Google Calendar meeting's Meet link a minute
before it starts. Read `ARCHITECTURE.md` first.

## Commands

- End-to-end tests: `npx playwright test` (Chrome, about 2 minutes) and
  `npm run test:firefox` (Firefox, about 1 minute; packages first and installs
  that same zip).
- Package for both stores: `npm run package` → `dist/open-sesame-<version>.zip`
  (needs a Node older than 25 on PATH for Mozilla's linter, or `LINT_NODE`).
  It also rebuilds the local, untracked release checklist
  `store/GUIA-PUBLICAR.html` from `store/listing.md`: follow it to publish.
- README images: `node scripts/demo/make-demo.mjs` (needs `ffmpeg`).
- Try it: `chrome://extensions` → reload "Open Sesame".

## Gotchas

- The secret iCal address is a credential: never print or commit it
  (`.ics-url` is gitignored for local testing).
- `lib/vendor/ical.js` is MPL-2.0: don't edit it; upgrade the whole file.
- Every user-facing string goes in both `_locales/en` and `_locales/es`; a test
  checks they match.
- On macOS, Playwright can't switch Chromium's UI language, so check the
  Spanish UI by hand.
- Alarms only fire while the browser is running.
- Chrome's errors page shows "'background.scripts' requires manifest version
  of 2 or lower" for the unpacked copy: expected, it's Firefox's key in the
  shared manifest. Chrome ignores it; store installs don't show it. AMO's
  validator gives the mirror warning (`service_worker` ignored): also expected.
- Firefox: never navigate to `moz-extension://` from tests; use
  `openExtensionPage()` in `tests/firefox.mjs`.
- Publishing: AMO can be driven from the browser tools; the Chrome Web Store
  dashboard can't (Chrome blocks extensions there), so the owner does it by
  hand. The Web Store reviews one version at a time.
- An unpacked copy that was loaded before a change to `_locales` or the
  manifest shows message keys ("extName") until it's reloaded.

## Current state (2026-12-23)

- 1.0.3 (popup redesign, click a meeting to open it): approved on AMO, pending
  review on the Chrome Web Store. Store screenshots and descriptions updated
  in both.
