# OpenCode TUI Compact — Phase 0

**Experimental source-only PoC, not a release.** Target OpenCode 2.3.2 / OpenTUI 0.9.12. Host observations at initial commit: native TSX loading, model/provider display and Herdr coexistence succeeded; compact mode reported NO MATCH. This diagnostic revision has not been run on the host. No Herdr dependency, server plugin, auth handling, new provider request, process management, or application patch.

## What it probes

- In the public `session.composer.top` slot, a child-only status line reads the latest **observed assistant message** and its provider/model from the child session, not the root's selected model. Session status (Running/Idle/Unknown) is separate from the model label. Pending is explicit; Running shows the latest observed model, even between assistant messages; Idle shows Last model. Catalog lookup uses the child location. No prediction before the assistant message appears.
- Optional `compact: true` attempts to remove two vertical padding rows and the composer stack gap using OpenTUI setters. It does not hide/replace the composer, change maxHeight, remove hints, alter focus/keys, or change permission/form UI. The one added status row may offset savings; actual net height must be measured.
- Adapter identifies only the immediate next sibling of the plugin's own marker, on the exact host version, with pinned nested box layout and header text fingerprint. No match means no mutation. Restoration uses the pinned host defaults (1/1/1), not live snapshots: these OpenTUI setters have no public getters. Do not enable the experiment alongside other renderer layout modifiers. The renderer-tree match is **not** a stable public OpenCode contract. If rollback fails, exit/restart the test TUI. No renderer mutation by default.

## Local probe (Linux, user-controlled)

Clone the feature branch into a separate checkout. Use an **isolated** OpenCode 2.3.2 TUI/config/service (do not alter your existing service or global config). No npm install/build is required for the probe: the native Bun TUI loader supports local TSX and shared host runtime imports in the pinned upstream tests. The initial revision loaded successfully on the owner's OpenCode 2.3.2 host.

```sh
git clone --branch feature/phase-0-tui-compact-poc https://github.com/yohi/opencode-tui-compact.git
cd opencode-tui-compact
npm test
```

Append to the isolated `cli.json` existing plugins array, preserving all other entries; use an absolute checkout path. First test model-only, with no renderer mutation:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"compact": false}}
```

For the current NO MATCH investigation, use **read-only diagnostic mode** first:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"compact": false, "diagnostics": true}}
```

Diagnostics takes precedence over compact mode even if both are true. In a visible Child Session, after 1.5 seconds it writes one bounded JSON snapshot per mounted probe to a private temporary directory (`opencode-tui-compact-*/composer.json`, mode 0600 file). The toast displays the exact path. No session ID, node ID, conversation text, task title, model credentials, environment or arbitrary object fields are serialized. Text is classified into a fixed allowlist of UI labels; all other text becomes "other"/"empty"/"unavailable". The snapshot reports the exact matcher stage, nearby node types/dimensions and whether chunk labels differ from rendered plain text. Padding setters do not expose readable originals; no inferred padding values are reported. Traversal is limited to three ancestors, nearby siblings, six levels and 160 nodes. No network or renderer mutation. Turn diagnostics off after obtaining the report. To find the latest report:

```bash
find "${TMPDIR:-/tmp}" -maxdepth 2 -user "$(id -u)" -type f \
  -path '*/opencode-tui-compact-*/composer.json' -printf '%T@ %p\n' |
  sort -nr | head -n 5
```

Only after the live tree is understood, consider the experimental padding change in the isolated config:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"compact": true}}
```

Use a permitted read-only subagent task with an existing approved local/free model; no additional paid model calls are required by the plugin. Observe the child from before the first assistant message until completion. Verify root unchanged, child model matches the actual message, pending/last labels, normal tab navigation/scroll, permissions/forms, and no interference with Herdr passive attach. Check compact status: "padding set" means setters returned, **not** visual acceptance. "no match" means untouched. Capture before/after row counts at the same terminal dimensions and same UI state. Exercise disable/unload and navigate away/back; verify the original layout returns. If no match, crash, input regression, or no net saving, stop and record that observation; do not broaden renderer matching automatically.

Remove only this plugin entry (or set compact false for model-only) and restart the isolated test TUI. Do not stop or modify the existing production service.

## Source basis

- [OpenCode pinned TUI API](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/plugin/src/tui/context.ts)
- [Session slot adjacent to Composer](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/index.tsx#L1604)
- [Pinned Composer markup](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/composer/index.tsx)
- [Native TSX loader tests](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/test/plugin-source.test.ts)
- [OpenTUI Renderable setters](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/Renderable.ts) and [Box gap setters](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/renderables/Box.ts).

## Stop condition

Phase 0 diagnostic revision: live tree evidence is needed before changing the match predicate. Visual reduction, restore, and input behavior must be measured before considering MVP. No publication, merge, CI setup, or Phase 1 is authorized by this PoC.
