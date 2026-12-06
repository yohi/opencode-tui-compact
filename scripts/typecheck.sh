#!/usr/bin/env bash
# Keep host-owned dependencies out of the plugin checkout.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
cp "$root/typecheck/package.json" "$root/typecheck/tsconfig.json" \
   "$root/tui.tsx" "$root/poc.mjs" "$scratch/"
cd "$scratch"
# No third-party lifecycle scripts; no host service, config or credentials.
# Direct dependencies are exact. Transitive dependencies are not lock-pinned.
npm install --ignore-scripts --no-audit --no-fund --package-lock=false
npm ls @opencode/plugin @opencode/client @opencode/theme @opentui/core @opentui/solid solid-js typescript --depth=0
./node_modules/.bin/tsc --version
./node_modules/.bin/tsc -p tsconfig.json
