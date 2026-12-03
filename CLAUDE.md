# Open Sesame

Chrome extension that opens each Google Calendar meeting's Meet link a minute
before it starts. Read `ARCHITECTURE.md` first.

## Commands

- End-to-end tests: `npx playwright test` (Chrome, about 2 minutes) and
  `npm run test:firefox` (Firefox, about 1 minute; lints and packs first).
- Firefox package: `npm run build:firefox` → `dist/open_sesame-<version>.zip`.
- Chrome package: `./scripts/package.sh` → `dist/open-sesame-<version>.zip`.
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
- Firefox: never navigate to `moz-extension://` from tests; use
  `openExtensionPage()` in `tests/firefox.mjs`.
- An unpacked copy that was loaded before a change to `_locales` or the
  manifest shows message keys ("extName") until it's reloaded.
