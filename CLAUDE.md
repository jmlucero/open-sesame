# Open Sesame

Chrome extension that opens each Google Calendar meeting's Meet link a minute
before it starts. Read `ARCHITECTURE.md` first.

## Commands

- End-to-end tests: `npx playwright test` (about 2 minutes, headless Chromium).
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
- Alarms only fire while Chrome is running.
