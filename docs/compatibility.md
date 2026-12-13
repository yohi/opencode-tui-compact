# Compatibility, safety and acceptance

## Scope

OpenCode version gate is exact: 2.3.2 is the observed supported host, and 2.5.1 is enabled only as an unverified compatibility candidate. The observed owner environment is Linux / OpenCode 2.3.2 / OpenTUI 0.9.12 / Herdr. The pinned OpenCode source revision below declares OpenTUI 0.8.4 in its workspace catalog; this is distinct from the reported runtime 0.9.12. Do not infer that the two distributions have identical dependency graphs. The plugin does not independently detect OpenTUI's version. Other OpenCode versions are not enabled; no claim of compatibility with other OpenTUI versions is made.

The exact host gate allows OpenCode 2.3.2 and the 2.5.1 compatibility candidate only. Other versions, including nearby patch/minor versions and previews, are disabled. Published 2.5.1 package metadata resolves `@opencode/plugin`, `@opencode/client`, and `@opencode/theme` at 2.5.1; its published theme package declares `@opentui/core` 0.9.13, and the published `@opentui/solid` 0.9.13 package declares the same core version and Solid 1.9.17 as a peer. Exact tarball integrity and transitive dependencies are pinned in `typecheck/oc-2.5.1/package-lock.json`.

The public slot and data API are used for status. Composer adaptation also uses a **non-stable renderer tree contract**: exact version, immediate next sibling, pinned nesting and rendered plainText tab fingerprint. No match means no new mutation. Only recognized padding/gap and the exact active Subagents scrollbox maximum height are changed. Restoration uses pinned defaults (padding 1/1, gap 1, maxHeight 5), not a live snapshot, because the setters do not expose originals. Avoid other renderer layout modifiers. On restoration failure restart in native mode or remove the plugin.

The matcher has separate fixed child-count contracts for OpenCode 2.3.2 and 2.5.1. For 2.5.1, the pinned Composer places Subagents, Shell, Scripts, the conditional Terminals branch, and footer in that order after the header. ScriptsTab registers no Scripts tab in a Child Session: its running-script list is empty when `parentID` is set, and its registration effect runs only while that list is non-empty. Its JSX position still produces a hidden layout slot when inactive. The conditional Terminals JSX likewise occupies one slot when its condition is false; when enabled, TerminalsTab registers the tab and its inactive content leaves a hidden slot. Thus both 2.5.1 header variants (`Subagents|Shell|esc` and `Subagents|Shell|Terminals|esc`) have six direct Composer children in the recognized tree: header, Subagents, Shell position, Scripts position, Terminals position, footer.

For both host contracts, only the fixed child immediately after the header can be the Subagents list. It must be the visible ScrollBox, and all tab positions after it must be hidden; the footer must be the visible row box. A recognized Composer with another tab active still permits the existing padding/gap preset, but does not expose any ScrollBox for height changes. An unrecognized header, unexpected child count, or changed sibling placement rejects the Composer target entirely. The 2.3.2 header fingerprints retain their own exact counts and do not accept the 2.5.1 six-child layout. These are source-derived layout contracts and unit-fixture checks, not observations of a live renderer.

Native selection, input, keyboard shortcuts and scroll commands remain host-owned. The pinned SubagentsTab centers selection on movement/mount, not explicitly on every viewport resize. A selected entry can be temporarily off-screen after shrink. Verify its identity before interrupting. Extremely short or narrow panes can still clip content. MCP/authentication toasts are host UI, not this plugin.

## Evidence and remaining checks

### OpenCode 2.5.1 compatibility candidate

| Check | Result | Evidence |
| --- | --- | --- |
| Published OpenCode Plugin / Client / Theme 2.5.1 and OpenTUI 0.9.13 dependency metadata | PASS | Registry metadata and integrity values inspected; independently locked in the 2.5.1 typecheck |
| 2.3.2 typecheck | PASS | `bash scripts/typecheck.sh 2.3.2` |
| 2.5.1 typecheck | PASS | `bash scripts/typecheck.sh 2.5.1` |
| Existing 2.3.2 unit regressions and new 2.5.1 Child Session matcher fixtures | PASS | `npm test` (84 tests) |
| 2.5.1 TUI load, child status/metrics, Root isolation, composer modes, resize, theme, navigation, restoration, cleanup and single runtime | NOT_RUN | Available `opencode` binary is 2.4.2; no approved local/free fixture or isolated 2.5.1 host was available. No host session or model call was started. |
| 2.3.2 live regression after changes | NOT_RUN | No 2.3.2 host runtime available in this environment. Existing owner evidence remains historical and does not cover this revision. |

The exact 2.5.1 version is enabled only as a compatibility candidate so isolated acceptance can be performed; passing published-type checks and unit tests is not runtime certification. Until the runtime rows above are verified, use 2.5.1 only in an isolated evaluation environment. The adoption decision remains with the Human Owner.

Owner screenshots and reports on 2026-12-06 (development revisions prior to this documentation update) show:

| Check | Evidence |
| --- | --- |
| Child model/provider/pending, Running/Idle, metrics and default variant | Observed |
| Single and multiple Child Panes, Root display unaffected | Observed |
| Shell/Terminals switching | Owner-reported on Phase 1; later adaptive interaction not exhaustively retested |
| Adaptive status/Composer at different pane sizes | Observed; selected row/hints visible in several extreme panes |
| Running and low-usage color / neutral unknown usage | Observed |
| More than five entries and native scrolling/selection after shrink | Not confirmed |
| Controlled shrink then expansion of same pane, native layout restoration/unload | Not confirmed |
| Permission/form interaction and exhaustive input non-interference | Not confirmed |
| Theme switch, high-usage warning/error, field customization on actual host | Not confirmed |
| Long-term daily usage stability | Not established |

Unit tests are not live acceptance. A TSX typecheck is also not a runtime or render test. For the remaining high-value host checks, use the isolated environment and a permitted read-only task with an already approved local/free model. Observe selection with more than five entries, resize the same pane smaller and larger, verify navigation/filter/tab behavior and Root input, then disable/unload and relaunch if needed. Record PASS, FAIL or NOT_RUN; stop if a crash, selection/input regression or restore failure occurs. Do not broaden the matcher to make a test pass. No new paid model calls are required.

## Diagnostics

Set `diagnostics: true` in the plugin options and open a visible Child Session. After 1.5 seconds the plugin attempts one bounded JSON snapshot per mounted child to a private temporary directory `opencode-tui-compact-*/composer.json` (file mode 0600), with a toast containing the path. It does not mutate the renderer. `debug: true` alone adds the matcher state without writing a file. "list N/5" means setters returned, not proof of visual fit; "padding set" means padding/gap only; "no match" means no new mutation.

The snapshot serializes nearby node types, visibility, dimensions, axis and a fixed allowlist of UI labels; other text is classified. It does not serialize session/node IDs, arbitrary conversation text, task titles, credentials, environment or arbitrary object fields. Bounded traversal: three ancestors, nearby siblings, six descendant levels, 160 nodes. Dimensions may reveal layout details. Review before sharing. Turn diagnostics off after capture.

```bash
find "${TMPDIR:-/tmp}" -maxdepth 2 -user "$(id -u)" -type f \
  -path '*/opencode-tui-compact-*/composer.json' -printf '%T@ %p\n' |
  sort -nr | head -n 5
```

## Source contracts

OpenCode source: `c0ad18b402eb2827fc1ee71c171b1177b3fc02d1`.
- [Public TUI context](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/plugin/src/tui/context.ts), [CLI config](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/config/index.tsx).
- [Session slot](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/index.tsx), [Composer](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/composer/index.tsx), [SubagentsTab](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/routes/session/composer/subagents-tab.tsx).
- [Session time](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/schema/src/session.ts), [Assistant schema](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/schema/src/session-message.ts), [Context formula](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/src/util/session.ts), [Usage boundaries](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/client/src/solid/usage.ts).
- [Theme](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/theme/src/tui/types.ts), [native plugin loader tests](https://github.com/anomalyco/opencode/blob/c0ad18b402eb2827fc1ee71c171b1177b3fc02d1/packages/tui/test/plugin-source.test.ts).

OpenTUI source: `00c3a441dd50ce33660f73e7515cfabe744bdb0b`.
- [Renderer resize and geometry](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/renderer.ts), [Renderable setters](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/Renderable.ts), [Box](https://github.com/anomalyco/opentui/blob/00c3a441dd50ce33660f73e7515cfabe744bdb0b/packages/core/src/renderables/Box.ts).

OpenCode 2.5.1 source contracts (source structure only; not runtime evidence):
- [Composer tree](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/index.tsx), [ScriptsTab](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/scripts-tab.tsx), [ShellTab](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/shell-tab.tsx), [SubagentsTab](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/subagents-tab.tsx), [TerminalsTab](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/terminals-tab.tsx), [tab registration](https://github.com/anomalyco/opencode/blob/d98c6c183c72d0f9aa66108721b2a27c04936df2/packages/tui/src/routes/session/composer/tabs.ts).

OpenTUI 0.9.13 source contracts (source structure only; not runtime evidence):
- [Solid universal renderer](https://github.com/anomalyco/opentui/blob/81983f305f5300dbd906ccdb05cd4161128acfbe/packages/solid/src/renderer/universal.js) turns an empty dynamic JSX position into a slot node; [slot renderables](https://github.com/anomalyco/opentui/blob/81983f305f5300dbd906ccdb05cd4161128acfbe/packages/solid/src/elements/slot.ts) create an invisible LayoutSlotRenderable for layout parents. This establishes the placeholder contract from source, not from an observed 2.5.1 runtime.
