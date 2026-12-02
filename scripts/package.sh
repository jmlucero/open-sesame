#!/bin/sh
# Builds dist/open-sesame-<version>.zip with only the files the extension
# needs, ready to upload to the Chrome Web Store.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/open-sesame-$VERSION.zip"
mkdir -p dist
rm -f "$OUT"
zip -qr "$OUT" manifest.json background.js popup.html popup.css popup.js \
  options.html options.css options.js lib _locales icons LICENSE -x '*.DS_Store'
echo "$OUT"
