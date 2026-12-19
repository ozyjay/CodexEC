# Conatus structure hardening

## Goal

Reduce composition-root and documentation load in Conatus so the enforced architecture is as readable as it is testable.

## Milestones

- [x] M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines
- [x] M2 - Every cross-wiring assignment in `activate()` replaced by constructor or factory arguments, verified by `test/dependencies.test.cjs`
- [x] M3 - `docs/architecture.md` restructured with a scannable section per concern and a stable summary table at the top; no factual content lost
- [x] M4 - `README.md` split so install steps, provider setup and benchmark procedures are separately reachable
- [x] M5 - `CHANGELOG.md` `## Unreleased` regrouped into Added / Changed / Fixed with the closing prose moved to the release section
- [x] M6 - `docs/plans/` given a status index distinguishing active from completed plans
- [x] M7 - Build artifacts confirmed ignored or relocated out of the repository root

## Decisions and dependencies

## Next action

Plan complete

## Activity

### Work · 2026-12-18T15:36:59.790Z

<!-- conatus-work:649e75c148a8671a7e03d834c08b01fdd84ff565eabdeb048dd5fe7457680a9a -->

Milestone · M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines

HEAD at recording · ffa2c3ce791077e05df18c3b0c2387e88397f1c3

> Codex task · interrupted
> No completed file changes recorded.
> Commands · 16 succeeded, 0 failed, 0 unconfirmed.
> Verification · No recognised test result.
> Outstanding · Review incomplete work or failures in Codex.

### Verification · M1

- Verified · M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines
- Evidence · activate() is 36 lines. Named factories construct services and bind the sidebar and account actions. npm run check passed type checking and all 392 tests on Node.js 24.15.0. npm run bundle passed.
- Documentation · The architecture milestone documents the new composition files.

### Verification · M2

- Verified · M2 - Every cross-wiring assignment in `activate()` replaced by constructor or factory arguments, verified by `test/dependencies.test.cjs`
- Evidence · The activation and service factories pass session configuration, metrics and Handover callbacks at construction. All six dependency tests passed, including fixtures that reject property assignments and prohibited imports.
- Documentation · The architecture milestone documents the construction check.

### Verification · M3

- Verified · M3 - `docs/architecture.md` restructured with a scannable section per concern and a stable summary table at the top; no factual content lost
- Evidence · The summary table links to the main concerns. A paragraph comparison against the previous document verified that every original body paragraph and table survived the move before updating the two composition descriptions.
- Documentation · Updated docs/architecture.md and verified its local links and anchors.

### Verification · M4

- Verified · M4 - `README.md` split so install steps, provider setup and benchmark procedures are separately reachable
- Evidence · Installation, provider setup and benchmarks each have a dedicated guide linked from Get started. A content comparison confirmed the original README body survives across the four files. Local links and anchors resolved, and all four goal benchmark tests passed.
- Documentation · Updated README.md and added docs/installation.md, docs/providers.md and docs/benchmarks.md.

### Development host verification · M1

Milestone · M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines

VS Code 1.151.0 loaded the rebuilt repository extension in an isolated Extension Development Host. The smoke test activated Conatus, checked all seven contributed commands and focused, hid and reopened the sidebar. The host exited successfully.

### Verification · M5

- Verified · M5 - `CHANGELOG.md` `## Unreleased` regrouped into Added / Changed / Fixed with the closing prose moved to the release section
- Evidence · All original Unreleased bullets appear once under Added, Changed or Fixed. Git history identifies the runtime and logo prose with 1.2.0 and the rename with 1.1.0.
- Documentation · Updated CHANGELOG.md.

### Verification · M6

- Verified · M6 - `docs/plans/` given a status index distinguishing active from completed plans
- Evidence · The index links every existing plan under Active, Queued or Completed. In a temporary workspace, ProjectPlans.list() returned the two unchecked plans and left the index out of the picker and the archive.
- Documentation · Added docs/plans/README.md and linked it from the README.

### Verification · M7

- Verified · M7 - Build artifacts confirmed ignored or relocated out of the repository root
- Evidence · git check-ignore matched the host and sidebar bundles, native helper, runtime, output and staging directories, coverage, VS Code test data and both root VSIX files. git ls-files confirmed none of those outputs are tracked. The final npm run check passed type checking and all 392 tests.
- Documentation · The existing .gitignore covers all checked artefacts. Archived this completed plan and updated the plan index.
