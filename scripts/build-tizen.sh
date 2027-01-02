#!/usr/bin/env bash
# ── Build the Streambert Tizen .wgt ───────────────────────────────────────────
# Usage: scripts/build-tizen.sh [path/to/tmdb-token]
# Bakes the TMDB v4 token into js/config.js (default token; users can still
# change it on the TV in Settings), then zips tizen/ -> streambert-tizen.wgt.
set -euo pipefail
cd "$(dirname "$0")/.."

TOKEN="${1:-}"
if [ -z "$TOKEN" ] && [ -f .env ]; then
  TOKEN="$(grep -oP '^TMDB_ACCESS_TOKEN=\K.*' .env || true)"
fi
if [ -z "$TOKEN" ] && [ -f /tmp/cred.txt ]; then
  TOKEN="$(cat /tmp/cred.txt)"
fi

mkdir -p tizen/js
cat > tizen/js/config.js <<EOF
// Baked default token — override per TV in Settings (stored in localStorage).
window.__TMDB_TOKEN__ = "${TOKEN}";
EOF

rm -f streambert-tizen.wgt
(cd tizen && zip -qr ../streambert-tizen.wgt . -x '.*')
echo "built streambert-tizen.wgt ($(du -h streambert-tizen.wgt | cut -f1))"
