#!/usr/bin/env bash
# Package the tested host-owned source; never install a second renderer runtime.
set -euo pipefail
root="$(cd -- "$(dirname -- "$0")/.." && pwd)"
dest="$(realpath "$1")"
cd "$root"
manifest="$(mktemp)"
trap 'rm -f -- "$manifest"' EXIT
npm pack --ignore-scripts --json --pack-destination "$dest" > "$manifest"
file="$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8"))[0].filename' "$manifest")"
[[ "$file" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$ ]]
test -s "$dest/$file"
test ! -L "$dest/$file"
node --input-type=module - "$manifest" <<'NODE'
import fs from "node:fs";
import assert from "node:assert/strict";
const [packed] = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const source = JSON.parse(fs.readFileSync("package.json", "utf8"));
const release = JSON.parse(fs.readFileSync(".release-please-manifest.json", "utf8"));
assert.equal(source.version, release["."]);
assert.equal(packed.name, source.name);
assert.equal(packed.version, source.version);
assert.equal(source.exports["./tui"], "./tui.tsx");
assert.equal(source.private, undefined);
assert.equal(source.publishConfig.registry, "https://npm.pkg.github.com");
assert.equal(Object.keys(source.dependencies ?? {}).length, 0);
const paths = packed.files.map(file => file.path);
for (const required of ["package.json", "tui.tsx", "poc.mjs", "README.md", "LICENSE"]) {
  assert(paths.includes(required), "Missing packed file: " + required);
}
for (const path of paths) {
  assert(["package.json", "tui.tsx", "poc.mjs", "README.md", "LICENSE"].includes(path)
    || path.startsWith("docs/"), "Unexpected packed file: " + path);
}
NODE
# stdout is reserved for the filename consumed by the release workflow.
sha256sum "$dest/$file" >&2
printf '%s\n' "$file"
