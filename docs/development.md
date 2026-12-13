# Development and release

## Structure and verification

| Path | Responsibility |
| --- | --- |
| tui.tsx | Native plugin slot, reactive data, timers, cleanup and renderer adapter lifecycle |
| poc.mjs | Dependency-free model/metric formatting, layout policy, bounded matching, diagnostic and restore helpers |
| test/poc.test.mjs | Node logic and fixture tests |
| typecheck/ | Isolated 2.3.2 and 2.5.1 development dependency manifests, committed npm lockfiles and shared TypeScript configuration |
| scripts/typecheck.sh | Disposable typecheck workspace; does not install dependencies in the plugin checkout |

The historical helper filename and plugin ID `yohi.opencode-tui-compact.poc` remain unchanged to avoid unnecessary compatibility changes. User-facing descriptions no longer call the project a probe. Alpha status remains explicit.

Use Node.js 22 for the dependency-free CI unit tests (package engine >=20). Use Node.js 26.4 or newer within the 26 series and npm on Linux for the isolated typechecks, matching OpenTUI’s declared Node engine. Run:

```sh
npm test
npm run typecheck
npm run typecheck -- 2.5.1
```

Typecheck needs registry access. It copies the current TSX and JS helper into a temporary directory, uses npm ci with the selected committed lockfile to install published OpenCode plugin/client/theme types (2.3.2 or 2.5.1), OpenTUI core/solid (0.9.12 or 0.9.13) and supporting compiler/runtime types, disables dependency lifecycle scripts and runs strict no-emit TypeScript. OpenTUI/Solid overrides keep one intended version family in the check. The temporary directory is removed on exit. The lockfile fixes direct and transitive dependency versions, registry tarball locations and integrity hashes. The install still depends on the runner platform, Node/npm and registry availability; it is not a claim of byte-identical runtime builds. Update the lock only when intentionally changing development dependencies (from typecheck/, run npm install --package-lock-only --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org with the typecheck Node/npm environment), and review the resulting diff before committing. The compiler package is pinned to npm:@typescript/typescript6@6.0.2 (the installed executable reported 6.0.3 in the initial CI run). The actual package registry and CI results are authoritative for resolution and compiler identity. No replacement ambient host declarations or `any` shim are used. External declaration internals are skipped (`skipLibCheck`); application TSX is checked. JS helpers are imported with inferred types but not independently typechecked (`checkJs: false`); the Node tests cover their behavior. This is a published-type API check, not proof of equivalence to a locally bundled runtime or validation of the internal renderer tree.

CI runs unit tests and both host typechecks with read-only contents permissions. A skipped or failed typecheck is not a pass. The version-pinned host runtime still requires the [acceptance checks](compatibility.md). Do not install these development dependencies into a live source plugin checkout.

## Release management

The first bootstrap release v0.1.0-alpha.1 is already published; do not recreate it. The current caller checks that this tag is an ancestor of master and its GitHub prerelease is published. Release Please and Version Guard are reused from [yohi/.github](https://github.com/yohi/.github), currently pinned by the actual workflow files; do not independently change package and manifest versions for a feature PR. New releases use the shared GitHub Packages publication and release-assets workflows. The master push runs tests, isolated typecheck and `scripts/pack-release.sh` before release creation; only a newly created release can publish the tested tarball. CI also checks package contents. Pre-release packages use the `next` dist-tag. The two historical source-only tags are not republished.

1. Merge approved feature/maintenance PRs after CI.
2. Use the same-repository Release Please PR and choose the channel/bump or explicit version labels per the shared contract.
3. Confirm the actual candidate package/manifest and exact PR HEAD CI plus Version Guard. Bot-generated runs may require Owner approval. A missing check, startup_failure or action_required is not a pass.
4. Merge only the verified Release PR and confirm the expected tag, successful package publication and uploaded tarball.

The historical label-trigger startup failure and approval behavior are tracked in [shared issue #15](https://github.com/yohi/.github/issues/15). The updated caller uses master push and workflow_dispatch; dispatch handles label-driven Release PR creation only, not package publication. Consult the shared issue and current pin if the release PR is not created. Do not disable the Guard or broaden policy to force a release. Owner manages Actions permissions and approves publication.

## Stability boundary

Do not describe an alpha as stable solely because unit tests or typecheck pass. Remaining live selection/scroll, resize/restore and daily-use evidence must be evaluated by the Owner before promotion. Keep the known limitations visible. No mandatory extra review cycle is introduced.
