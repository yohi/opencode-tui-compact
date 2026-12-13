#!/usr/bin/env bash
# Keep host-owned dependencies out of the plugin checkout.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
host="${1:-2.3.2}"
case "$host" in
  2.3.2) typecheck_dir="$root/typecheck" ;;
  2.5.1) typecheck_dir="$root/typecheck/oc-2.5.1" ;;
  *) printf 'Unsupported typecheck host: %s\n' "$host" >&2; exit 2 ;;
esac
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
cp "$typecheck_dir/package.json" "$typecheck_dir/package-lock.json" "$root/typecheck/tsconfig.json" \
   "$root/tui.tsx" "$root/poc.mjs" "$scratch/"
cd "$scratch"
# No third-party lifecycle scripts; no host service, config or credentials.
# Direct and transitive versions and tarball integrity are locked.
npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
npm ls @opencode/plugin @opencode/client @opencode/theme @opentui/core @opentui/solid solid-js typescript --depth=0
./node_modules/.bin/tsc --version
./node_modules/.bin/tsc -p tsconfig.json
