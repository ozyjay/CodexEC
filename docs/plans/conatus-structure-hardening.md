# Conatus structure hardening

## Goal

Reduce composition-root and documentation load in Conatus so the enforced architecture is as readable as it is testable.

## Milestones

- [ ] M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines
- [ ] M2 - Every cross-wiring assignment in `activate()` replaced by constructor or factory arguments, verified by `test/dependencies.test.cjs`
- [ ] M3 - `docs/architecture.md` restructured with a scannable section per concern and a stable summary table at the top; no factual content lost
- [ ] M4 - `README.md` split so install steps, provider setup and benchmark procedures are separately reachable
- [ ] M5 - `CHANGELOG.md` `## Unreleased` regrouped into Added / Changed / Fixed with the closing prose moved to the release section
- [ ] M6 - `docs/plans/` given a status index distinguishing active from completed plans
- [ ] M7 - Build artifacts confirmed ignored or relocated out of the repository root

## Decisions and dependencies

## Next action

M1 - `src/extension.cjs` decomposed into named service factories with no post-construction property assignment; `npm test` passes and `activate()` is under ~150 lines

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
