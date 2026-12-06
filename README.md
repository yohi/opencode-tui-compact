# OpenCode TUI Compact — Phase 0

**Experimental source-only PoC, not a release.** Target OpenCode 2.3.2 / OpenTUI 0.9.12. Host observations at initial commit: native TSX loading, model/provider display and Herdr coexistence succeeded; compact mode reported NO MATCH. Owner's diagnostic snapshot identified the cause: the nested boxes matched but header chunks were empty; rendered plainText held the exact labels. The owner then observed a successful four-row dense layout with running model information. The owner subsequently observed compact and comfortable spacing on the host. The status-line inset adjustment below has not yet been host-verified. No Herdr dependency, server plugin, auth handling, new provider request, process management, or application patch.

## What it probes

- In the public `session.composer.top` slot, a child-only status line reads the latest **observed assistant message** and its provider/model from the child session, not the root's selected model. Session status (Running/Idle/Unknown), agent when known, and model are shown concisely. Pending is explicit; Running shows the latest observed model, even between assistant messages; Idle prefixes the model with Last:. Normal display omits probe state; debug or diagnostic mode retains it. Catalog lookup uses the child location. No prediction before the assistant message appears.
- The default `compact` mode removes vertical padding but keeps one row of separation between Composer elements. All three compacting presets cap the uniquely identified active Subagents scrollbox to its visible entry count (1–5 rows). Shell/Terminals retain their original list height. No composer replacement, hint removal, selection/key changes or permission/form UI mutation. Native scrolling remains in place; interaction still requires live validation.
- Adapter identifies only the immediate next sibling of the plugin's own marker, on the exact host version, with pinned nested box layout and exact rendered plainText header fingerprint (no stale chunks fallback). No match means no mutation. Restoration uses the pinned host defaults (padding 1/1, gap 1, Subagents maxHeight 5), not live snapshots: these OpenTUI setters have no public getters. Do not enable the experiment alongside other renderer layout modifiers. The renderer-tree match is **not** a stable public OpenCode contract. If rollback fails, exit/restart the test TUI. Explicit native mode disables renderer mutation. Diagnostics always takes precedence over every preset.

## Display presets

The plugin-owned model/status line has two columns of padding on each side, aligned with the native Composer's inner content, and one blank row below it (except dense mode). This separates the status text from the Composer frame without changing native horizontal padding or the selection bar. The original marker remains the direct sibling used by the matcher.

| mode | top/bottom padding | stack gap | Subagents list | total rows (one entry, incl. model) |
| --- | --- | --- | --- | --- |
| dense | 0/0 | 0 | 1–5 | 4 |
| compact (default) | 0/0 | 1 | 1–5 | 7 |
| comfortable | 1/1 | 1 | 1–5 | 9 |
| native | unchanged | unchanged | unchanged | 13 |

Row counts include the status-line inset and are estimates at the same terminal size. Before the inset adjustment, the owner observed 4-row dense, 6-row compact and 8-row comfortable layouts. `mode` overrides the old Boolean `compact` option; `compact:true` now selects compact, `compact:false` selects native. Missing both defaults to compact; invalid explicit values fall back to native. `debug:true` enables probe state text without creating a diagnostic file. `diagnostics:true` enables a read-only diagnostic snapshot and suppresses renderer changes.

## Local probe (Linux, user-controlled)

Clone the feature branch into a separate checkout. Use an **isolated** OpenCode 2.3.2 TUI/config/service (do not alter your existing service or global config). No npm install/build is required for the probe: the native Bun TUI loader supports local TSX and shared host runtime imports in the pinned upstream tests. The initial revision loaded successfully on the owner's OpenCode 2.3.2 host.

```sh
git clone --branch feature/phase-0-tui-compact-poc https://github.com/yohi/opencode-tui-compact.git
cd opencode-tui-compact
npm test
```

Append to the isolated `cli.json` existing plugins array, preserving all other entries; use an absolute checkout path. First test model-only, with no renderer mutation:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"mode": "native"}}
```

Optional **read-only diagnostic mode** (not required for the resolved header mismatch):

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"compact": false, "diagnostics": true}}
```

Diagnostics takes precedence over compact mode even if both are true. In a visible Child Session, after 1.5 seconds it writes one bounded JSON snapshot per mounted probe to a private temporary directory (`opencode-tui-compact-*/composer.json`, mode 0600 file). The toast displays the exact path. No session ID, node ID, conversation text, task title, model credentials, environment or arbitrary object fields are serialized. Text is classified into a fixed allowlist of UI labels; all other text becomes "other"/"empty"/"unavailable". The snapshot reports the exact matcher stage, nearby node types/dimensions and whether chunk labels differ from rendered plain text. Padding setters do not expose readable originals; no inferred padding values are reported. Traversal is limited to three ancestors, nearby siblings, six levels and 160 nodes. No network or renderer mutation. Turn diagnostics off after obtaining the report. To find the latest report:

```bash
find "${TMPDIR:-/tmp}" -maxdepth 2 -user "$(id -u)" -type f \
  -path '*/opencode-tui-compact-*/composer.json' -printf '%T@ %p\n' |
  sort -nr | head -n 5
```

The header mismatch is now understood; enable compact mode in the isolated config:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"mode": "compact", "diagnostics": false}}
```

Use a permitted read-only subagent task with an existing approved local/free model; no additional paid model calls are required by the plugin. Observe the child from before the first assistant message until completion. Verify root unchanged, child model matches the actual message, pending/last labels and readability, normal tab navigation/scroll, permissions/forms, and no interference with Herdr passive attach. With debug:true only, check compact status: "list N/5" means padding/gap and list cap setters returned; "padding set" means only padding/gap changed. Neither is visual acceptance. Verify one row, changing counts, more than five entries, scrolling, and tab switching. "no match" means untouched. Capture before/after row counts at the same terminal dimensions and same UI state. Exercise disable/unload and navigate away/back; verify the original layout returns. If no match, crash, input regression, or no net saving, stop and record that observation; do not broaden renderer matching automatically.

Remove only this plugin entry (or set mode to native for model-only) and restart the isolated test TUI. Do not stop or modify the existing production service.

## Source basis

- [OpenCode pinned TUI API](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/plugin/src/tui/context.ts)
- [Session slot adjacent to Composer](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/index.tsx#L1604)
- [Pinned Composer markup](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/composer/index.tsx)
- [Native TSX loader tests](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/test/plugin-source.test.ts)
- [OpenTUI Renderable setters](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/Renderable.ts) and [Box gap setters](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/renderables/Box.ts).

## Stop condition

Phase 0 status-line inset refinement: the matcher and spacing presets have been visually observed in single-subagent use; the new status-line inset and full interaction/restoration are not yet host-verified. Visual reduction, restore, and input behavior must be measured before considering MVP. No publication, merge, CI setup, or Phase 1 is authorized by this PoC.
