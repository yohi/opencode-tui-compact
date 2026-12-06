# Configuration reference

Options belong to the plugin entry's `options` object in the active TUI `cli.json`. Use JSON booleans (not strings). These are the options implemented in the current development revision; consult the selected tag for released behavior.

| Option | Default | Behavior |
| --- | --- | --- |
| `mode` | `"compact"` | `dense`, `compact`, `comfortable`, `native`; invalid explicit value selects native. |
| `compact` | absent | Legacy boolean, only read when mode is absent; true selects compact, other explicit values select native. |
| `metrics` | false | Literal true enables metrics, unless diagnostics or all fields disabled. |
| `adaptive` | false | Literal true adjusts plugin status row/gap by render height. |
| `adaptiveComposer` | false | Literal true adjusts matched active Subagents list/spacing in compacting modes. |
| `statusColors` | false | Literal true enables theme feedback colors. |
| `debug` | false | Literal true adds matcher state to status line. |
| `diagnostics` | false | Literal true requests read-only snapshot; suppresses native mutations, metrics, styling and adaptation. |
| `display.agent` | true | Literal false hides agent. |
| `display.provider` | true | Literal false hides provider; names/IDs may become ambiguous. |
| `display.elapsed` | true | Literal false hides duration and avoids starting its timer. |
| `display.context` | true | Literal false hides recorded usage. |
| `display.variant` | true | Literal false hides variant. |
| `display.model` | `"name"` | `"id"` shows ID; other values use catalog name (fallback ID). |
| `display.metricOrder` | `["elapsed","context","variant"]` | Exact unique permutation of all three fields; invalid or incomplete values use default. Disabled fields omitted after ordering. |

Invalid display objects and non-boolean field values retain defaults; unknown keys are ignored. Explicit mode takes precedence over legacy compact. Native mode disables Composer writes but retains the plugin-owned status, optional metrics, and adaptive status behavior. Diagnostics retains the mode-derived plugin gap and debug marker, ignores display customization and disables both adaptive paths. Status and observed model (or pending) cannot be hidden. All metrics disabled means no second row. Both adaptive options are independent opt-ins.

## Composer and status presets

The native adapter matches the existing active Subagents view; no matching target means no new mutation. Shell/Terminals retain native list heights. The model/status marker has two columns of horizontal padding on each side.

| Mode | Native vertical padding | Native stack gap | Active Subagents cap | Plugin bottom gap |
| --- | --- | --- | --- | --- |
| dense | 0/0 | 0 | 1–5 | 0 |
| compact | 0/0 | 1 | 1–5 | 1 |
| comfortable | 1/1 | 1 | 1–5 | 1 |
| native | unchanged | unchanged | unchanged | 1 |

The actual cap is at least one row and at most the number of visible entries (empty fallback one). The two adaptive options use the accepted renderer height in terminal rows, not pixels or pane count.

| Height | adaptive status bottom gap | adaptive metrics (if enabled) | adaptiveComposer cap | adaptiveComposer spacing |
| --- | --- | --- | --- | --- |
| 21+ | preset | visible | 5 | configured mode |
| 13–20 | 0 | visible | 3 | configured mode |
| 1–12 | 0 | hidden | 1 | dense |
| unknown/invalid | preset | baseline | 5 | configured mode |

Adaptive Composer requires an exact matched active Subagents list and a compacting mode; otherwise baseline behavior applies. Expansion restores configured behavior. These thresholds are heuristics, not guaranteed fit. No selection or scroll commands are injected.

## Metrics semantics

- **Run / Last run:** host busy timestamp to current time while running, or busy to idle when complete; missing, future, inconsistent timestamps yield Run —. Not pane age or session age.
- **Ctx last:** most recent assistant step with recorded token fields selected after completed compaction and before revert; invalid usage on that step is suppressed rather than replaced by older usage. Uses input + output + reasoning + cache read + cache write; percentage uses exact observed provider/model catalog limit, otherwise token count. The latest assistant model without recorded usage may use the preceding same-model record; a different provider/model never inherits it. Invalid usage, missing revert boundary or reverted latest assistant attribution is suppressed. Not cumulative and not live.
- **Var:** explicit variant on latest observed assistant model ref, not prompt-selected variant or inferred reasoning. Missing/reverted attribution shows —.

## Colors

Running = theme success, Idle = muted, Unknown = info. Context = success below 80%, warning from 80% to below 95%, error at 95% and above, muted when usage/limit unavailable. Based on rounded last-recorded percentage, not a forecast or hard limit. Missing theme feedback tokens fall back to muted. Other fields use muted; status text remains available without color.

See [compatibility](compatibility.md) for known host constraints and diagnostic data handling.
