# Changelog

## [0.2.0-alpha.1](https://github.com/yohi/opencode-tui-compact/compare/v0.1.0...v0.2.0-alpha.1) (2026-12-13)


### Features

* OpenCode 2.5.1互換性候補を追加 ([45465e2](https://github.com/yohi/opencode-tui-compact/commit/45465e245cf1e43f08cd5d68c1a487df83c7257b))
* OpenCode 2.5.1互換性候補を追加 ([4993308](https://github.com/yohi/opencode-tui-compact/commit/49933088ecbb7c31e1720729bb43aeb9e396c1bb))


### Bug Fixes

* **ci:** OpenCode 2.5.1型検証用lockfileを整合 ([eaaef15](https://github.com/yohi/opencode-tui-compact/commit/eaaef151828cf6b4ea4e355a224caa2392f65a1f))
* **tui:** OpenCode 2.5.1 Child Composer構造に対応 ([3038377](https://github.com/yohi/opencode-tui-compact/commit/303837785b08724c3818d169e3b9f4e1cebf6a37))

## [0.1.0](https://github.com/yohi/opencode-tui-compact/compare/v0.1.0-alpha.2...v0.1.0) (2026-12-08)


### Features

* adapt child status rows to available render height ([36dfc7e](https://github.com/yohi/opencode-tui-compact/commit/36dfc7ee68efd41f3dd057d4b0219fafcd0d2139))
* adapt child status rows to available render height ([29eed83](https://github.com/yohi/opencode-tui-compact/commit/29eed831eff1c1d8dd39441d284cde366cf72f36))
* adapt matched Subagents composer to short panes ([328e79b](https://github.com/yohi/opencode-tui-compact/commit/328e79bdf714e988ee7268a2756ed05afd6900f4))
* adapt matched Subagents composer to short panes ([923b5ad](https://github.com/yohi/opencode-tui-compact/commit/923b5adb2d0e7651f7ed36ee765d9ed8efa2f021))
* customize child status fields and theme-aware colors ([f7cb00d](https://github.com/yohi/opencode-tui-compact/commit/f7cb00dd4f5be0f44696f28523ca5d99fce18453))
* customize child status fields and theme-aware colors ([a787a9e](https://github.com/yohi/opencode-tui-compact/commit/a787a9e6fba0a412b2c483f852731046fb4834d6))
* distribute tested Compact TUI packages via shared release workflows ([2ee882f](https://github.com/yohi/opencode-tui-compact/commit/2ee882f60e058d09d5c7fb99e843701ee3a65cce))
* publish Compact Native TUI release packages ([e89600b](https://github.com/yohi/opencode-tui-compact/commit/e89600bb8d4c81bb7227a05eb080e9e92238c60f))


### Bug Fixes

* lock isolated typecheck dependencies and install with npm ci ([1cbfd9c](https://github.com/yohi/opencode-tui-compact/commit/1cbfd9c2e5e0b176b79ac561a0ff2ee88fe699f5))
* satisfy keyed Show type contract and align typecheck engine ([08652b4](https://github.com/yohi/opencode-tui-compact/commit/08652b4e336d2bcb65e8e2a0762f9aebd74af07d))

## [0.1.0-alpha.2](https://github.com/yohi/opencode-tui-compact/compare/v0.1.0-alpha.1...v0.1.0-alpha.2) (2026-12-06)


### Features

* show opt-in child execution and observed model metrics ([1160e29](https://github.com/yohi/opencode-tui-compact/commit/1160e297033d1f68d24445f57f008c62bb75917e))
* show opt-in child execution and observed model metrics ([bb3b5cd](https://github.com/yohi/opencode-tui-compact/commit/bb3b5cda9aadf469b6e33063098f7f904155ead9))

## 0.1.0-alpha.1 (initial alpha)

### Features

- Child-only status, agent, observed assistant model and provider in the native TUI slot.
- Version-pinned Composer compaction with dense, compact, comfortable and native presets.
- Variable one-to-five-row Subagents list, status-line inset and opt-in diagnostics.
- Dependency-free Node unit suite and GitHub Actions CI.

### Compatibility and limitations

- Target: OpenCode 2.3.2 / OpenTUI 0.9.12; no host fork or server changes.
- Owner observed main visual goals, simultaneous Subagents, Shell/Terminals switching and Root non-interference.
- More-than-five-entry scrolling, Pane resize, live restoration and TSX type-check remain unverified. Native mode or plugin removal plus TUI restart is the fallback.
- Source-only alpha; package remains private and no package registry publication is intended.
