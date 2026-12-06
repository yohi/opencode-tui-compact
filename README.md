# OpenCode TUI Compact

**Experimental source-only alpha plugin, not a generally supported product.** Target OpenCode 2.3.2 / OpenTUI 0.9.12. Host observations at initial commit: native TSX loading, model/provider display and Herdr coexistence succeeded; compact mode reported NO MATCH. Owner's diagnostic snapshot identified the cause: the nested boxes matched but header chunks were empty; rendered plainText held the exact labels. The owner then observed a successful four-row dense layout with running model information. The owner subsequently observed compact and comfortable spacing on the host. On 2026-12-06, the owner reported satisfactory status-line spacing after the inset adjustment and supplied a Child Pane screenshot showing Idle, the last observed model/provider, and the empty Subagents view. This is visual acceptance of the UX, not full host compatibility evidence. No Herdr dependency, server plugin, auth handling, new provider request, process management, or application patch.

## Features and compatibility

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

## Optional execution metrics (Phase 2)

Enable one additional non-wrapping line inside the existing child-only status slot:

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"mode": "comfortable", "metrics": true}}
```

Example: `Run 1m 13s · Ctx last 15% · Var high`. The existing model/provider line and all Composer spacing presets remain unchanged; enabling metrics adds one row to the estimated heights above, including dense/native. Default is off (only literal `true` enables it); diagnostics suppresses metrics. Narrow panes may clip the right-hand end of the row. No new dependency, provider request, session mutation, renderer-tree mutation or storage is introduced by metrics.

- **Run / Last run**: current execution elapsed time from the host's `SessionInfo.time.busy`, or last finished execution duration from `time.busy` and `time.idle`. Uses host running/idle status and updates once per second while the child slot is mounted. Missing, future or inconsistent timestamps display `Run —`; time is not measured from pane mount or session creation. A resumed execution has its own host start time.
- **Ctx last**: most recent recorded assistant-step usage after the last completed compaction and before the revert boundary. Mirrors the pinned host sidebar formula (input + output + reasoning + cache read + cache write); percentage uses the matching provider/model's catalog context limit, or token count when the limit is unavailable. Not a live token count or cumulative session usage. A newer model/provider without usage does not inherit the previous model's context percentage. Unknown or invalid usage displays `—`.
- **Var**: explicit variant ID from the latest observed assistant message's model ref, not the prompt's selected model or inferred reasoning effort. Missing values display `—`; after a model switch it remains the last observed value until the next assistant message. Reverted latest assistant attribution is suppressed.

Source contracts (pinned OpenCode 2.3.2 source):
- [Session time fields](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/schema/src/session.ts)
- [Assistant model and usage schema](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/schema/src/session-message.ts)
- [Context usage calculation](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/util/session.ts) and [usage boundary selection](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/client/src/solid/usage.ts).

Owner screenshots on 2026-12-06 confirmed per-child execution-time updates, idle duration display, reported context percentage, default variant and root non-interference. Very short panes clipped some native Composer content. Prolonged idle observation, resize/restore and TSX type checking remain unverified. Disabling metrics restores the original status-line height on reload; the existing renderer restoration limitation is unchanged.

## Optional adaptive status layout

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"mode": "comfortable", "metrics": true, "adaptive": true}}
```

When enabled, the plugin adjusts only its own status slot to the accepted renderer height (rows), retaining the original model/status line at every size. It listens to the public resize event and removes the listener when the child slot unmounts.

| Render height | Status line | Metrics line (if enabled) | Plugin bottom spacing |
| --- | --- | --- | --- |
| 21 or more rows | shown | shown | preset default |
| 13–20 rows | shown | shown | 0 |
| 1–12 rows | shown | hidden | 0 |
| Unknown/invalid height | shown | preset behavior | preset default |

These are initial heuristics, not measured fit guarantees. Compared with comfortable/compact plus metrics, the shortest tier saves two plugin-owned rows; dense saves one. Unless the separate adaptive Composer option below is enabled, the original Composer spacing and five-row list cap remain unchanged. Native scrolling, selection, input and restoration are not replaced. Very short panes may still clip native content. This does not manage Herdr panes or resize them. The adaptive option is off by default and only literal true enables it; diagnostics disables adaptation. It never enables metrics when metrics is off. The row and gap return when space increases without restarting the TUI. Native mode still makes no renderer-tree writes.

Source: pinned [OpenTUI CliRenderer public height and resize event](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/renderer.ts). Verify on the actual host by shrinking and expanding a child pane and checking the original Root, status row, and input behavior. Event listener behavior is unit-tested; actual TSX mount/resize/unmount and screen fit require host evidence.

## Optional adaptive Composer (Phase 2-C)

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {"mode": "comfortable", "metrics": true, "adaptive": true, "adaptiveComposer": true}}
```

The independent `adaptiveComposer: true` option is off by default; it extends only the existing strict active Subagents ScrollBox match. It reuses the existing 250ms layout tick and reads the accepted render height, not the number of panes or the plugin marker's height. No new listeners, renderer search scope, entry removal, selection changes, scroll commands, keybindings, or Herdr operations are introduced.

| Render height | Maximum list rows | Native Composer spacing (matched Subagents only) |
| --- | --- | --- |
| 21+ or invalid/unknown | 5 | configured preset |
| 13–20 | 3 | configured preset |
| 1–12 | 1 | dense (padding 0/0, gap 0) |

The actual cap never exceeds the number of visible entries (minimum 1). Expansion restores the configured preset and ordinary list cap. Shell/Terminals and unmatched lists retain baseline behavior. Native mode and diagnostics do not mutate the renderer. Existing restore-on-target-change, setter failure and cleanup still use pinned native defaults.

These thresholds are initial heuristics, not a fit guarantee. The [pinned native SubagentsTab](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/composer/subagents-tab.tsx) scrolls selection into view when moving or mounting; it does not explicitly re-center on every viewport resize. A selected row may temporarily be off-screen after shrink until native navigation is used. Do not interrupt an off-screen selection without verifying its identity. Check keyboard/mouse navigation, selection visibility, active/inactive filters and Shell/Terminals on the host; if unusable disable adaptiveComposer and restart the TUI. Unit tests do not establish host scrolling or selection behavior. Extremely short panes can still clip the list or hints.

## Optional status styling and display customization (Phase 2-D)

```json
{"package": "/absolute/path/opencode-tui-compact", "options": {
  "mode": "comfortable",
  "metrics": true,
  "adaptive": true,
  "adaptiveComposer": true,
  "statusColors": true,
  "display": {"agent": true, "provider": true, "elapsed": true, "context": true, "variant": true}
}}
```

Default text, rows and muted color remain unchanged. Only literal `statusColors: true` enables semantic color for the status word and recorded Context field. Running uses theme success, Idle muted, Unknown info. Context uses success below 80%, warning at 80–94%, error at 95% or more; unknown usage/limit uses muted. These thresholds are advisory based on the last reported usage, not a prediction of exhaustion. All colors resolve from the active [pinned OpenCode theme](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/theme/src/tui/types.ts) at render time; missing semantic tokens fall back to muted.

The optional `display` object accepts:
- `agent`, `provider`, `elapsed`, `context`, `variant`: only literal false hides the field; otherwise enabled.
- `model: "id"`: use the observed model ID rather than catalog display name. Default is `"name"`; missing catalog names fall back to the ID. With provider disabled, only the name/ID is shown (possible ambiguity is intentional).
- `metricOrder: ["variant", "context", "elapsed"]`: optional exact permutation of the three metric names. Disabled fields are omitted; invalid or incomplete arrays use the default elapsed/context/variant order.

The status and observed model identity (or pending marker) cannot be hidden. `metrics: true` is still required for the second row. If all three metric fields are hidden the second row is absent. The elapsed timer is not started when elapsed is hidden. Adaptive layout still suppresses the metrics row in small panes. Diagnostics ignores styling and display customization and suppresses metrics. No renderer adapter, native selection, Herdr, network or release workflow changes. Live TSX rendering and theme switching are not established by the unit tests.

## Local installation and validation (Linux, user-controlled)

Use the master branch for development or a published release tag for a fixed version. Clone into a separate checkout. Use an **isolated** OpenCode 2.3.2 TUI/config/service (do not alter your existing service or global config). No npm install/build is required for the probe: the native Bun TUI loader supports local TSX and shared host runtime imports in the pinned upstream tests. The initial revision loaded successfully on the owner's OpenCode 2.3.2 host.

```sh
git clone --branch master https://github.com/yohi/opencode-tui-compact.git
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

After checking model-only mode, enable a compacting preset in the isolated config (compact is the default; comfortable is recommended for the owner's preferred spacing):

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

## Phase 1 acceptance and release boundary

Phase 0's primary visual objectives are satisfied by the owner's reported single-child observations. The following checks remain distinct from the dependency-free JavaScript unit suite (`npm test`). The TSX entry point is loaded by the host; the unit suite does not type-check or execute the TSX entry point or prove renderer interaction/restoration. Only the pinned host combination is in scope.

| Host check | Evidence / expected result |
| --- | --- |
| Running and Idle labels, model/provider, one-child layout | Owner-observed; status-line inset accepted visually on 2026-12-06 in Idle. |
| Multiple simultaneous Subagents | PASS (owner report, 2026-12-06). |
| More than five entries / scrolling | NOT_RUN on host; native scrolling is intended. |
| Shell / Terminals switching | PASS (owner report, 2026-12-06); exhaustive keyboard/selection behavior not verified. |
| Root non-interference | PASS (owner report, 2026-12-06). |
| Pane resize | NOT_RUN on host. |
| Navigate away/back, disable/unload | Not yet verified on the host; native defaults are restored when the same target survives. Restart in native mode or remove only this plugin entry if needed. |

Run these as one short user-controlled acceptance session on the isolated OpenCode 2.3.2 host. Record PASS, FAIL, or NOT_RUN per item; stop on a crash, input regression or failed restoration and use native mode or remove the plugin. No new feature, broader renderer matching or paid provider calls are needed for this acceptance. If a test is not feasible, record the limitation rather than marking it passed.

The initial alpha version is `0.1.0-alpha.1`; a version in package.json is not evidence of a published tag. CI must succeed and the owner must approve the initial release. For a fixed checkout after publication, use `git clone --branch v0.1.0-alpha.1 https://github.com/yohi/opencode-tui-compact.git`. Keep the package private; no npm publication is implied. The repository's MIT license remains unchanged.

## Release management

Continuous releases use the pinned [shared Release Please](https://github.com/yohi/.github/blob/39964bc76b175b1376d1daa9726ccf5a72530923/.github/workflows/common-release-please.yml) and [version guard](https://github.com/yohi/.github/blob/39964bc76b175b1376d1daa9726ccf5a72530923/.github/workflows/common-release-version-guard.yml) workflows in label-driven mode. The shared guard requires a comparison tag. The caller therefore remains inactive until the initial alpha tag and its published prerelease exist on master. No npm publication or release asset job is configured.

### One-time bootstrap

After the bootstrap PR is merged and CI passes for its exact master commit, the owner creates the initial GitHub prerelease `v0.1.0-alpha.1` targeting that commit. Before creating it, verify that no tags or releases already exist, that package.json and the root release manifest both contain `0.1.0-alpha.1`, and that the target is the reviewed master HEAD. Use the changelog for release notes. Do not overwrite an existing tag or release. Do not use the shared version guard to bypass the first-tag requirement. The first tag and release are a manual, owner-authorized operation; a later default-branch push activates normal release automation.

### Subsequent releases

Use a same-repository Release Please PR. Choose the desired release channel (for example `release: alpha`) and, when starting a new series, a bump label or `release: version=X.Y.Z`. The shared guard must pass after the label-driven candidate is updated. Never merge an unlabeled or mismatched release PR. Review and merge the Release Please PR to create a GitHub Release; do not publish packages. Keep the required release checks and GitHub Actions PR-creation permissions under owner control. If GitHub suppresses PR events generated by its token, check the actual PR CI and trigger an authorized fresh event before merging; a missing check is not a pass.
