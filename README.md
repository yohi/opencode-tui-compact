# OpenCode TUI Compact

An OpenCode TUI plugin for compact child-session panes. See the [GitHub releases](https://github.com/yohi/opencode-tui-compact/releases) for published versions.

**Alpha — supported target: OpenCode 2.3.2, observed OpenTUI 0.9.12.** OpenCode 2.5.1 is an explicitly gated compatibility candidate using OpenTUI 0.9.13; runtime acceptance is not yet established. The plugin is experimental; other versions and platforms are not certified. Linux with Herdr is the observed environment, but Herdr is not required by the plugin. See [compatibility and limitations](docs/compatibility.md).

## Features

- Child-only Running / Idle / Unknown, agent, observed model and provider. Pending is explicit; Idle shows the last observed model.
- Four Composer presets, with a native scrollbox cap of one to five visible Subagent rows.
- Optional elapsed time, last recorded context usage and model variant.
- Optional adaptive status and Composer layout for small panes.
- Optional theme-aware status and Context colors and field customization.

No server plugin, provider calls, authentication changes, process management, Herdr integration or application fork. Root Sessions are not targeted.

## Install

### Versioned package

New releases produced by the package publication workflow are distributed through GitHub Packages and as a `.tgz` release asset. Earlier tags (through v0.1.0-alpha.2) remain source-only; do not assume a tag has a registry package. Choose a version confirmed by `npm view @yohi/opencode-tui-compact@VERSION --registry=https://npm.pkg.github.com version`. Configure GitHub Packages access using your own npm configuration and a read-only package credential; do not put credentials in `cli.json` or this repository. Replace `VERSION` with the published version, then register `{"package":"@yohi/opencode-tui-compact@VERSION","options":{"mode":"native"}}` in the active `cli.json` plugins array. Restart the TUI. Registry resolution depends on the host loader honoring the configured registry and authentication; verify this before replacing a working source entry. Never load the same plugin twice.

### Source checkout (older releases or development)

Use an isolated OpenCode 2.3.2 configuration/TUI first. OpenCode 2.5.1 is enabled by the exact-version gate for compatibility evaluation, but is not runtime-certified; use it only in an isolated test environment until the acceptance results below are completed. Choose a **published tag** from [Releases](https://github.com/yohi/opencode-tui-compact/releases), not an unmerged Release PR or a candidate package version.

```sh
git clone https://github.com/yohi/opencode-tui-compact.git
cd opencode-tui-compact
git tag --list
# Example: choose a published tag from the list.
tag=v0.1.0-alpha.2
git switch --detach "$tag"
pwd
```

The example tag is an older release; features and options are version-specific. Read the README at the selected tag. For development only, use the master branch. No npm install/build is required to load the source plugin: OpenCode supplies the runtime. Do not install a second OpenTUI or Solid runtime inside this plugin checkout.

Add the following entry to the existing top-level `plugins` array in the **active TUI's** `cli.json`. Use the absolute checkout path and preserve all other settings and plugins. This full JSON example shows the shape, not a replacement for your configuration.

```json
{
  "plugins": [
    {
      "package": "/absolute/path/opencode-tui-compact",
      "options": {"mode": "native"}
    }
  ]
}
```

Restart only the affected TUI after configuration changes; use your existing launcher and service connection. Open a Child Session to verify the model line. Root Sessions intentionally show no plugin status. Native mode makes no Composer renderer writes.

## Recommended configuration

Once the native check succeeds, this is the full-feature example for the current development revision. Only enable options available in the selected release.

```json
{
  "package": "/absolute/path/opencode-tui-compact",
  "options": {
    "mode": "comfortable",
    "metrics": true,
    "adaptive": true,
    "adaptiveComposer": true,
    "statusColors": true,
    "display": {
      "agent": true,
      "provider": true,
      "elapsed": true,
      "context": true,
      "variant": true
    }
  }
}
```

Example display:

```text
Running · General · Model Name (provider)
Run 29s · Ctx last 2% · Var default
```

On narrow panes the extra metrics row can be hidden automatically. `Ctx last` is the last recorded usage, not a live token count. See the [complete configuration reference](docs/configuration.md) for defaults, precedence, adaptive thresholds, field order and diagnostic behavior.

## Update, rollback and uninstall

For registry packages, stop the affected TUI, change only the pinned version in `cli.json` to a verified published version, and restart. Roll back by restoring the previous package reference. For source installations, record the currently loaded commit/tag and stop the affected TUI before changing the checkout. Do not discard local changes or switch an active host's files mid-session.

```sh
git status --short
git rev-parse HEAD
git fetch --tags origin
# If the checkout is clean, set tag to the desired published version.
tag=v0.1.0-alpha.2
git switch --detach "$tag"
```

Read that tag's README and release notes, retain compatible options, and relaunch the TUI. To roll back, switch back to the previously recorded commit/tag with a clean checkout. For immediate layout fallback, set `mode: "native"` (model/status still present) or remove only this plugin entry and restart the TUI. Removing the entry disables all plugin features. No service restart, credential changes or global configuration reset are required by this plugin.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| No status line | Check exact OpenCode version, active cli.json, absolute plugin path, and that the route is a Child Session. |
| Model pending / Ctx last — | No matching assistant observation / valid usage yet; do not infer a model or force a provider call. |
| Composer does not compact | `debug: true` can report no match; use the diagnostic procedure in [compatibility](docs/compatibility.md), not a wider renderer match. |
| Clipped selection or hints | Enlarge the pane or disable adaptiveComposer; verify the selected entry before interrupting. |
| Restore failure / input regression | Stop using the compact layout; restart in native mode or remove the plugin. |

## Development

`npm test` runs the dependency-free Node logic tests. `npm run typecheck` installs lockfile-pinned development dependencies with npm ci in a disposable directory and checks TSX against published host types; it is not required for plugin installation. See [development and release procedures](docs/development.md).

MIT licensed. Published packages contain TSX and its local JS helper, not a bundled OpenTUI/Solid runtime.
