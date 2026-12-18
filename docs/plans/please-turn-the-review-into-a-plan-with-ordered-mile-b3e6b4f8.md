# Project plan

## Goal

please turn the review into a plan with ordered milestones

## Milestones

- [x] **M1 — Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.
- [ ] **M2 — Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.
- [ ] **M3 — Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.
- [ ] **M4 — Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.
- [ ] **M5 — Extract workflow transition logic.** Move lifecycle decisions into independently testable functions. Transition tests cover valid, invalid, paused and recovery states without external dependencies.
- [ ] **M6 — Extract review and effort policies.** Separate review interpretation, prompt construction and adaptive effort decisions from `WorkflowCoordinator`. Existing behaviour is preserved through isolated tests.
- [ ] **M7 — Isolate workflow persistence.** Establish a single ownership boundary for saving and restoring workflow state. Round-trip, interrupted-write and backwards-compatibility tests pass.
- [ ] **M8 — Introduce structured verification evidence.** Represent observed, reported, failed and unknown verification outcomes explicitly. Tests confirm that presentation changes cannot alter verification decisions.
- [ ] **M9 — Decouple task and workflow coordinators.** Replace mutual behavioural callbacks with explicit task outcomes and application-level orchestration. Neither coordinator requires a reference to the other.
- [ ] **M10 — Simplify WorkflowCoordinator.** Remove redundant responsibilities and legacy execution paths. The coordinator delegates policy, persistence, verification and Git operations through explicit boundaries.
- [ ] **M11 — Enforce architectural boundaries.** Extend dependency checks to prevent prohibited cross-feature dependencies. Deliberate boundary violations are detected by automated tests.
- [ ] **M12 — Complete regression and documentation review.** Run the full test suite and architectural checks, reassess the original design smells, and update relevant README, architecture documentation and changelog entries.

## Decisions and dependencies

## Next action

**M2 — Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.

## Activity

### Work · 2026-12-18T01:08:21.916Z

Milestone · **M1 — Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.

HEAD at recording · 3c236c4a99d19583c784e20a5ca4855059cad950

> Codex task · completed
> Recorded changes · 1 file
> Updated test/handover.test.cjs
> Commands · 22 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T01:09:03.931Z

- Verified · **M1 — Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.
- Evidence · Inspected test/handover.test.cjs:355–414, 496–575, 1263 and 1398–1535. Assertions cover durable dispatch, recovery without replay, retryable persistence failures, automatic progression, consent revocation and Git commit scope. Work reports npm test, npm run typecheck and git diff --check all exited 0. Checks were not independently rerun; the exact diff and test totals were unavailable.
- Documentation · No updates required for this test-only milestone. README.md:159, docs/architecture.md under Guide research and delegation, and CHANGELOG.md:3–23 describe existing behaviour. No AGENTS.md or skill changes are required.

Proposed task · M2 — Make task completion recoverable. Inspect src/workflow/tasks.cjs and the Codex session and conversation persistence paths. Introduce an explicit, durable completion checkpoint so interrupted writes cannot leave terminal task and conversation states inconsistent. Make recovery idempotent without replaying Work. Preserve existing journal compatibility, consent and conversation-link safeguards. Add interruption tests at each persistence boundary, including repeated recovery and failed writes. Retain M1 coverage. Run npm test, npm run typecheck and git diff --check. Update relevant architecture documentation and changelog. Report results and remaining risks. Exclude later milestones and guidance edits.
