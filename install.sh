#!/usr/bin/env bash
# Install dependencies and do a first build. Safe to re-run.
#   ./install.sh
set -euo pipefail
cd "$(dirname "$0")"

need_major=20
if ! command -v node >/dev/null 2>&1; then
  echo "✗ Node.js is not installed. Install Node $need_major+ (e.g. 'brew install node') and re-run." >&2
  exit 1
fi
major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt "$need_major" ]; then
  echo "✗ Node $(node -v) is too old; this project needs Node $need_major+." >&2
  exit 1
fi
echo "✓ Node $(node -v)"

echo "→ Installing dependencies…"
if [ -f package-lock.json ]; then npm ci; else npm install; fi

echo "→ Running tests…"
npm test --silent

echo "→ Building…"
npm run build --silent

if command -v firebase >/dev/null 2>&1; then
  echo "✓ Firebase CLI found (needed only for deploys)"
else
  echo "ℹ Firebase CLI not found. Only needed to deploy: npm install -g firebase-tools"
fi

echo
echo "✓ Ready. Start the app with: ./start.sh   (./start.sh --help for options)"
