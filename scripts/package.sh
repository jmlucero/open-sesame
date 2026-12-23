#!/bin/sh
# Builds dist/open-sesame-<version>.zip: one package for both the Chrome Web
# Store and addons.mozilla.org. Mozilla's linter checks it on the way.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/open-sesame-$VERSION.zip"
node -e "const fs=require('fs'); fs.rmSync('dist/package',{recursive:true,force:true}); fs.rmSync('$OUT',{force:true}); fs.mkdirSync('dist/package',{recursive:true})"
cp -R manifest.json background.js popup.html popup.css popup.js \
  options.html options.css options.js lib _locales icons LICENSE dist/package/
find dist/package -name '.DS_Store' -delete
# web-ext 10.9 crashes with SIGBUS on Node 25 (fine on Node 22). Use the
# first node on PATH older than 25, or LINT_NODE if set.
LINT_NODE=${LINT_NODE:-}
if [ -z "$LINT_NODE" ]; then
  for N in $(which -a node); do
    MAJOR=$("$N" -p "process.versions.node.split('.')[0]")
    if [ "$MAJOR" -lt 25 ]; then LINT_NODE="$N"; break; fi
  done
fi
if [ -z "$LINT_NODE" ]; then
  echo "Mozilla's linter needs Node 24 or older (it crashes on Node 25). Install one or set LINT_NODE." >&2
  exit 1
fi
"$LINT_NODE" ./node_modules/web-ext/bin/web-ext.js lint --source-dir dist/package --output json > dist/lint.json
node -e "const r=JSON.parse(require('fs').readFileSync('dist/lint.json','utf8')); const w=r.warnings.filter(x=>x.code!=='BACKGROUND_SERVICE_WORKER_IGNORED'); console.log('mozilla lint: errors', r.errors.length, '| warnings', w.length); for (const x of [...r.errors, ...w]) console.log(' -', x.code, x.message); if (r.errors.length || w.length) process.exit(1)"
(cd dist/package && zip -qr "../open-sesame-$VERSION.zip" .)
# Local, untracked release checklist (store/make-guide.mjs), when present.
if [ -f store/make-guide.mjs ]; then node store/make-guide.mjs; fi
echo "$OUT"
