# Workflow refactoring

## Goal

Refactor the Conatus workflow coordinator to make task recovery, milestone commits and automated reviews reliable and independently testable.

## Milestones

- [x] M1 - **Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.
- [x] M2 - **Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.
- [x] M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.
- [x] M4 - **Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.
- [x] M5 - **Extract workflow transition logic.** Move lifecycle decisions into independently testable functions. Transition tests cover valid, invalid, paused and recovery states without external dependencies.
- [x] M6 - **Extract review and effort policies.** Separate review interpretation, prompt construction and adaptive effort decisions from `WorkflowCoordinator`. Existing behaviour is preserved through isolated tests.
- [x] M7 - **Isolate workflow persistence.** Establish a single ownership boundary for saving and restoring workflow state. Round-trip, interrupted-write and backwards-compatibility tests pass.
- [x] M8 - **Introduce structured verification evidence.** Represent observed, reported, failed and unknown verification outcomes explicitly. Tests confirm that presentation changes cannot alter verification decisions.
- [x] M9 - **Decouple task and workflow coordinators.** Replace mutual behavioural callbacks with explicit task outcomes and application-level orchestration. Neither coordinator requires a reference to the other.
- [x] M10 - **Simplify WorkflowCoordinator.** Remove redundant responsibilities and legacy execution paths. The coordinator delegates policy, persistence, verification and Git operations through explicit boundaries.
- [x] M11 - **Enforce architectural boundaries.** Extend dependency checks to prevent prohibited cross-feature dependencies. Deliberate boundary violations are detected by automated tests.
- [x] M12 - **Complete regression and documentation review.** Run the full test suite and architectural checks, reassess the original design smells, and update relevant README, architecture documentation and changelog entries.

## Decisions and dependencies

## Next action

Plan complete

## Activity

### Work · 2026-12-18T01:08:21.916Z

Milestone · M1 - **Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.

HEAD at recording · 3c236c4a99d19583c784e20a5ca4855059cad950

> Codex task · completed
> Recorded changes · 1 file
> Updated test/handover.test.cjs
> Commands · 22 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T01:09:03.931Z

- Verified · M1 - **Establish behavioural baseline.** Add characterisation tests for task completion, recovery, automation, consent and milestone commits. All existing and new baseline tests pass.
- Evidence · Inspected test/handover.test.cjs:355–414, 496–575, 1263 and 1398–1535. Assertions cover durable dispatch, recovery without replay, retryable persistence failures, automatic progression, consent revocation and Git commit scope. Work reports npm test, npm run typecheck and git diff --check all exited 0. Checks were not independently rerun; the exact diff and test totals were unavailable.
- Documentation · No updates required for this test-only milestone. README.md:159, docs/architecture.md under Guide research and delegation, and CHANGELOG.md:3–23 describe existing behaviour. No AGENTS.md or skill changes are required.

Proposed task · M2 — Make task completion recoverable. Inspect src/workflow/tasks.cjs and the Codex session and conversation persistence paths. Introduce an explicit, durable completion checkpoint so interrupted writes cannot leave terminal task and conversation states inconsistent. Make recovery idempotent without replaying Work. Preserve existing journal compatibility, consent and conversation-link safeguards. Add interruption tests at each persistence boundary, including repeated recovery and failed writes. Retain M1 coverage. Run npm test, npm run typecheck and git diff --check. Update relevant architecture documentation and changelog. Report results and remaining risks. Exclude later milestones and guidance edits.

### Work · 2026-12-18T01:28:02.895Z

Milestone · M2 - **Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.

HEAD at recording · 29f3b58712ec17a4451460ffc37a91833b594669

> Codex task · completed
> Recorded changes · 7 files
> Updated src/handover/handover.cjs
> Updated src/codex/codex-session.cjs
> Updated src/workflow/tasks.cjs
> Updated test/handover.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 27 succeeded, 3 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · correct · 2026-12-18T01:29:18.472Z

- Outstanding · M2 - **Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.
- Evidence · Independent inspection confirms ordered checkpoint, exchange, link and terminal writes in src/workflow/tasks.cjs:225–299. test/handover.test.cjs:655–945 covers interruption boundaries, failed writes, repeated recovery, legacy journals, privacy and unlinking. Active-session recovery remains untested. Work reports npm test, npm run typecheck and git diff --check all exited 0. Checks were not independently rerun; the concurrency risk is a static finding.
- Documentation · README.md:125, docs/architecture.md under Task completion and CHANGELOG.md:3–5 document recovery. Clarify how recovery behaves while the affected Work conversation is active once corrected. No AGENTS.md or skill changes are required.

Proposed task · M2 correction only — prevent checkpoint recovery from finalising against stale active Work history. Defer recovery for an active affected conversation or safely reconcile its in-memory entries before finalisation. Add a regression test covering interrupted persistence, failed initial recovery, a new direct Work turn, concurrent refresh, turn completion and restart. Assert consistent terminal history, no lost replies, duplicate execution, automatic review or consent changes. Retain existing coverage. Run npm test, npm run typecheck and git diff --check. Update relevant documentation. Exclude later milestones and guidance edits.

### Work · 2026-12-18T01:49:43.203Z

Milestone · M2 - **Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.

HEAD at recording · 9ba1969b865a276f623d9035e50db343caa2545a

> Codex task · completed
> Recorded changes · 6 files
> Updated test/handover.test.cjs
> Updated src/codex/codex-session.cjs
> Updated src/workflow/tasks.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 8 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-18T01:50:21.142Z

- Verified · M2 - **Make task completion recoverable.** Introduce an explicit completion checkpoint. Simulated interruptions between persistence operations recover consistently without duplicate execution.
- Evidence · Independent inspection: src/workflow/tasks.cjs:225–299, src/codex/codex-session.cjs:590–599 and test/handover.test.cjs:655–977 confirm checkpoint ordering, active-session reconciliation and recovery assertions. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. The earlier failed command is unidentified, but all required standalone checks subsequently passed.
- Documentation · README.md:125, docs/architecture.md:73–82 and CHANGELOG.md:3–5 document checkpoint recovery, preservation of streaming replies and recovery safeguards. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M3 — Restrict milestone commit scope. Inspect src/workflow/milestone-git.cjs and workflow commit authorisation. Bind commits to an explicitly authorised change set, including the project plan. Prevent unrelated tracked edits, untracked files and changes introduced during Guide review from entering commits. Reject unexpected changes safely without discarding user work. Preserve existing Git, consent and restart safeguards. Replace the unsafe M1 characterisation with regression tests demonstrating authorised commits and exclusion or safe rejection of unrelated changes. Run npm test, npm run typecheck and git diff --check. Update README.md, docs/architecture.md and CHANGELOG.md. Report results and remaining risks. Exclude later milestones and guidance edits.

### Work · 2026-12-18T01:59:13.436Z

Milestone · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.

HEAD at recording · ce3f394937318cc259e617c138bdb83d063ca9bd

> Codex task · completed
> Recorded changes · 9 files
> Updated media/index.html
> Updated src/codex/codex-session.cjs
> Updated src/workflow/tasks.cjs
> Updated src/workflow/workflow.cjs
> Updated src/workflow/milestone-git.cjs
> Updated test/handover.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 16 succeeded, 4 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · correct · 2026-12-18T02:00:01.890Z

- Outstanding · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.
- Evidence · Independent static inspection confirms task-bound change sets, literal staging, immutable tree verification and hook safeguards in src/workflow/milestone-git.cjs:61–179. test/handover.test.cjs:1750–1989 covers tracked and untracked edits, Guide review, repeated events, authorised commits, hooks and filters. Same-file edits before patch capture remain untested. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun.
- Documentation · README.md:155–161 and docs/architecture.md:142–146 describe commit safeguards and acknowledge the same-file attribution limitation. CHANGELOG.md:7 describes restricted commits. Update all three after correcting the remaining gap so the documented guarantees match implementation. No AGENTS.md or skill changes are required.

Proposed task · M3 correction only — prevent unrelated same-file edits from entering milestone commits. Verify Work patch contents against an authorised baseline and successive verified patches, or refuse automatic commits when attribution cannot be established. Add regression tests for unrelated edits before the first patch completion and between distinct patches to the same file. Assert no unauthorised commit, preserved user edits and revoked automation permission on rejection. Retain successful authorised commits, plan handling and existing Git safeguards. Update README, architecture notes and changelog. Run npm test, npm run typecheck and git diff --check. Report results and remaining limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T03:34:53.356Z

Milestone · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.

HEAD at recording · 850ba921c445a2eaa44b96a93df0a13d4eb690aa

> Codex task · completed
> Recorded changes · 7 files
> Updated test/handover.test.cjs
> Added src/workflow/patch-content.cjs
> Updated src/workflow/milestone-git.cjs
> Added test/patch-content.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 12 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · correct · 2026-12-18T03:35:48.475Z

- Outstanding · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.
- Evidence · Independent static inspection confirms reverse patch verification and successive baseline checks in src/workflow/patch-content.cjs:1–42 and milestone-git.cjs:73–135. test/handover.test.cjs:1834–1880 covers both requested same-file scenarios, preserved edits, revoked permission and authorised commits. No plan-mode regression test was found. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. The earlier failed command is unidentified.
- Documentation · README.md:159–161, docs/architecture.md:142–150 and CHANGELOG.md:7 describe the corrected patch verification. Clarify plan file-mode protection following the remaining correction. No AGENTS.md or skill changes are required.

Proposed task · M3 correction only — prevent unrelated executable-bit changes to project plans from entering automatic commits. Validate plan modes against the authorised baseline, including new and archived plans. Add regression tests with Git file-mode tracking enabled, asserting rejection without committing, preservation of user changes and revoked automation permission. Retain existing patch verification and successful commit coverage. Update README, architecture notes and changelog. Run npm test, npm run typecheck and git diff --check. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:25:26.781Z

Milestone · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.

HEAD at recording · 9ef32bba479372d2e4cddf44015caed35ddc3ecf

> Codex task · completed
> Recorded changes · 5 files
> Updated test/handover.test.cjs
> Updated src/workflow/milestone-git.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 8 succeeded, 2 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-18T07:25:50.206Z

- Verified · M3 - **Restrict milestone commit scope.** Bind commits to an authorised change set. Tests demonstrate that unrelated edits introduced during automation cannot enter milestone commits.
- Evidence · Independent static inspection: src/workflow/milestone-git.cjs:125–140,178–213 and test/handover.test.cjs:1691–1714,1834–2007 confirm baseline validation, core.fileMode enabled, rejection and successful commit coverage. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. Two earlier failed commands are unidentified but do not invalidate the successful required checks.
- Documentation · README.md:161–165, docs/architecture.md:150–154 and CHANGELOG.md:13–14 describe plan-mode protection, rejection behaviour and verified commit scope. Documentation is consistent with the implementation. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M4 — Separate synchronisation from execution. Inspect WorkflowCoordinator.sync(), its callers and sidebar message handlers. Introduce read-only workflow snapshots and separate lifecycle reconciliation from execution. Ensure snapshot requests cannot initiate model requests, revoke consent, mutate workflow selection or advance automation. Preserve explicit recovery, pause, resume and existing consent safeguards. Add regression tests for repeated snapshot requests across workflow states. Run npm test, npm run typecheck and git diff --check. Update relevant documentation and changelog. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:29:18.861Z

Milestone · M4 - **Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.

HEAD at recording · e45939c1a54c520b2993442d8d9139cce11d4eae

> Codex task · completed
> Recorded changes · 8 files
> Updated src/workflow/workflow.cjs
> Updated src/extension.cjs
> Updated src/messages/conversation-handlers.cjs
> Updated test/extension-messages.test.cjs
> Updated test/handover.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 15 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Earlier failed checks passed on rerun.

### Guide · correct · 2026-12-18T07:30:17.891Z

- Outstanding · M4 - **Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.
- Evidence · Independent static inspection: src/workflow/workflow.cjs:159–208 separates snapshots, reconciliation and execution. test/handover.test.cjs:1032–1112 covers repeated reads, consent and deferred reviews. test/extension-messages.test.cjs:43–56 covers sidebar synchronisation but not shared-context requests. Work reports npm test, npm run typecheck and git diff --check exited 0 after reruns. Checks were not independently executed.
- Documentation · README.md:139–141, docs/architecture.md:134–140 and CHANGELOG.md:5 describe read-only synchronisation. The architecture notes' broader handover-state guarantee needs the remaining correction. Confirm documentation against the corrected behaviour. No AGENTS.md or skill changes are required.

Proposed task · M4 correction only — prevent read-only handover actions, including 'shared', from scheduling workflow execution. Inspect src/messages/conversation-handlers.cjs and src/handover/handover.cjs. Preserve notifications for genuine lifecycle changes. Add regression tests proving repeated shared-context requests cannot initiate reviews or model checks, revoke consent, change workflow selection or advance automation. Retain existing snapshot and lifecycle coverage. Check README, architecture notes and changelog for accuracy. Run npm test, npm run typecheck and git diff --check. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:33:40.477Z

Milestone · M4 - **Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.

HEAD at recording · ff4253ecfd781676164f199a26ff690a64c96672

> Codex task · completed
> Recorded changes · 6 files
> Updated src/handover/handover.cjs
> Updated src/messages/conversation-handlers.cjs
> Updated test/handover.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 10 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T07:34:09.602Z

- Verified · M4 - **Separate synchronisation from execution.** Introduce read-only workflow snapshots. Tests confirm that requesting state cannot initiate model requests, revoke consent or advance automation.
- Evidence · Independent static inspection: src/workflow/workflow.cjs:159–208, src/handover/handover.cjs:318–377 and test/handover.test.cjs:1032–1173,1424–1435 confirm detached snapshots, read-only shared context and preserved lifecycle notifications. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. No required evidence is missing.
- Documentation · README.md:141 and the Linked to section, docs/architecture.md:134–142 and CHANGELOG.md:5 accurately describe read-only synchronisation, shared-context requests and lifecycle notifications. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M5 — Extract workflow transition logic from src/workflow/workflow.cjs into pure, independently testable functions. Separate lifecycle decisions from execution, persistence and publishing. Cover valid and invalid transitions, waiting, pause, resume, recovery and consent changes without external dependencies. Preserve existing behaviour and M1–M4 safeguards. Run npm test, npm run typecheck and git diff --check. Update architecture notes and other relevant documentation. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:43:27.849Z

Milestone · M5 - **Extract workflow transition logic.** Move lifecycle decisions into independently testable functions. Transition tests cover valid, invalid, paused and recovery states without external dependencies.

HEAD at recording · a5172ec4f7c46e5da611107688b03fc0ae0f1964

> Codex task · completed
> Recorded changes · 5 files
> Updated src/workflow/workflow-transitions.cjs
> Updated src/workflow/workflow.cjs
> Updated test/workflow-transitions.test.cjs
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Commands · 13 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T07:43:47.628Z

- Verified · M5 - **Extract workflow transition logic.** Move lifecycle decisions into independently testable functions. Transition tests cover valid, invalid, paused and recovery states without external dependencies.
- Evidence · src/workflow/workflow-transitions.cjs:1–94 defines dependency-free decisions. src/workflow/workflow.cjs:87,185–202,233,341–373,435–507 delegates lifecycle decisions. test/workflow-transitions.test.cjs contains 11 isolated tests using Node.js built-ins. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently executed. No required evidence is missing.
- Documentation · docs/architecture.md:136 documents the pure transition boundary and CHANGELOG.md:5 records the extraction and isolated coverage. README.md:139–165 remains consistent with preserved user-facing behaviour. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M6 — Extract review and effort policies from src/workflow/workflow.cjs. Separate review interpretation, prompt construction and adaptive effort decisions into independently testable functions. Preserve existing behaviour, consent safeguards, recovery and M5 transition boundaries. Add isolated tests for valid and malformed responses, effort selection, fallback and clarification. Run npm test, npm run typecheck and git diff --check. Update relevant documentation and changelog. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:46:22.989Z

Milestone · M6 - **Extract review and effort policies.** Separate review interpretation, prompt construction and adaptive effort decisions from `WorkflowCoordinator`. Existing behaviour is preserved through isolated tests.

HEAD at recording · 216d73d66a6ead449b88734b49462fee3665d52e

> Codex task · completed
> Recorded changes · 6 files
> Added src/workflow/workflow-review.cjs
> Updated src/workflow/workflow.cjs
> Added src/workflow/workflow-effort.cjs
> Added test/workflow-policies.test.cjs
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Commands · 13 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T07:46:55.803Z

- Verified · M6 - **Extract review and effort policies.** Separate review interpretation, prompt construction and adaptive effort decisions from `WorkflowCoordinator`. Existing behaviour is preserved through isolated tests.
- Evidence · Independent static inspection: src/workflow/workflow-review.cjs:1–49, src/workflow/workflow-effort.cjs:1–23 and src/workflow/workflow.cjs:351–433 confirm policy extraction and delegation. test/workflow-policies.test.cjs contains ten isolated tests. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. No required acceptance evidence is missing.
- Documentation · docs/architecture.md:146–148 describes the extracted policy boundaries and CHANGELOG.md:5 records the refactoring and isolated tests. README.md:139–183 remains consistent with preserved user-facing behaviour. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M7 — Isolate workflow persistence. Inspect src/workflow/workflow.cjs and related workflow storage and project-plan paths. Establish a single ownership boundary for saving and restoring workflow state, separating persistence from lifecycle decisions and execution. Preserve existing storage compatibility, recovery safeguards, plan references and the requirement for renewed consent after restart. Add isolated round-trip, interrupted-write, failed-write and backwards-compatibility tests. Retain M1–M6 coverage. Run npm test, npm run typecheck and git diff --check. Update architecture notes, changelog and README if affected. Report results and remaining limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:49:27.715Z

Milestone · M7 - **Isolate workflow persistence.** Establish a single ownership boundary for saving and restoring workflow state. Round-trip, interrupted-write and backwards-compatibility tests pass.

HEAD at recording · edda1f260e9d53bc829714f6978a853bed3f5539

> Codex task · completed
> Recorded changes · 7 files
> Added src/workflow/workflow-store.cjs
> Updated src/workflow/workflow-transitions.cjs
> Updated src/workflow/workflow.cjs
> Updated test/workflow-store.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 12 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T07:49:52.048Z

- Verified · M7 - **Isolate workflow persistence.** Establish a single ownership boundary for saving and restoring workflow state. Round-trip, interrupted-write and backwards-compatibility tests pass.
- Evidence · Independent static inspection: src/workflow/workflow-store.cjs:1–59, workflow.cjs:21–30,156–160 and workflow-transitions.cjs:5–13 confirm the persistence boundary and restoration rules. test/workflow-store.test.cjs covers round-trips, legacy records, interrupted and rejected writes, archived plans and consent removal. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. No required acceptance evidence is missing.
- Documentation · README.md:139 documents restart behaviour. docs/architecture.md:134–138,154–156 describes persistence ownership, queued writes and Markdown reconciliation. CHANGELOG.md:5 records the extraction and regression coverage. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M8 — Introduce structured verification evidence. Inspect src/usage/task-result.cjs and its workflow consumers. Represent observed, reported, failed and unknown verification outcomes explicitly. Separate verification decisions from human-readable summaries. Preserve successful rerun handling, legacy compatibility and automation safeguards. Add isolated tests proving presentation changes cannot alter decisions, including conflicting and incomplete evidence. Retain M1–M7 coverage. Run npm test, npm run typecheck and git diff --check. Update relevant documentation and changelog. Report results and limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:53:06.256Z

Milestone · M8 - **Introduce structured verification evidence.** Represent observed, reported, failed and unknown verification outcomes explicitly. Tests confirm that presentation changes cannot alter verification decisions.

HEAD at recording · 50000056472a31de2a7bcf8aca317e155fbe1fe3

> Codex task · completed
> Recorded changes · 11 files
> Updated src/usage/task-result.cjs
> Updated src/usage/verification.cjs
> Updated media/assessment/assessment.mjs
> Updated src/workflow/workflow-transitions.cjs
> Updated src/workflow/workflow.cjs
> Updated test/product.test.mjs
> Updated test/workflow-transitions.test.cjs
> Added test/verification.test.cjs
> Updated CHANGELOG.md
> Updated README.md
> Additional files in Codex.
> Commands · 16 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-18T07:53:30.544Z

- Verified · M8 - **Introduce structured verification evidence.** Represent observed, reported, failed and unknown verification outcomes explicitly. Tests confirm that presentation changes cannot alter verification decisions.
- Evidence · Independent static inspection: src/usage/verification.cjs:49–82, src/usage/task-result.cjs:1–49, src/workflow/workflow-transitions.cjs:41–46, src/workflow/workflow.cjs:278–281,343 and test/verification.test.cjs confirm separation and regression coverage. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. No required acceptance evidence is missing.
- Documentation · README.md:165–167 explains verification outcomes and reruns. docs/architecture.md:174–176 documents evidence ownership, compatibility and automation safeguards. CHANGELOG.md:5 records the change. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M9 — Decouple task and workflow coordinators. Inspect src/workflow/tasks.cjs, src/workflow/workflow.cjs and src/extension.cjs. Replace mutual behavioural callbacks with explicit task outcomes and application-level orchestration. Neither coordinator should require a reference to the other. Add isolated coordinator tests and integration coverage for acceptance, completion, recovery, cancellation and automatic continuation. Preserve M1–M8 safeguards. Run npm test, npm run typecheck and git diff --check. Update architecture notes and changelog. Exclude later milestones and guidance edits.

### Work · 2026-12-18T07:58:58.794Z

Milestone · M9 - **Decouple task and workflow coordinators.** Replace mutual behavioural callbacks with explicit task outcomes and application-level orchestration. Neither coordinator requires a reference to the other.

HEAD at recording · a01846e329594943184f11c03d9f9ade1ed696a0

> Codex task · completed
> Recorded changes · 7 files
> Updated src/workflow/tasks.cjs
> Updated src/extension.cjs
> Updated src/workflow/application.cjs
> Updated src/workflow/workflow.cjs
> Updated test/handover.test.cjs
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Commands · 20 succeeded, 3 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-18T07:59:29.053Z

- Verified · M9 - **Decouple task and workflow coordinators.** Replace mutual behavioural callbacks with explicit task outcomes and application-level orchestration. Neither coordinator requires a reference to the other.
- Evidence · src/workflow/application.cjs:5–73, tasks.cjs:237, workflow.cjs:370–371 and src/extension.cjs:154 confirm the orchestration boundary. test/handover.test.cjs:348,674–698,775–803,1793 covers independent outcomes, recovery and continuation. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. No required acceptance evidence is missing.
- Documentation · docs/architecture.md:75,168 documents application-level coordination and Git authorisation. CHANGELOG.md:5 records the separation. README.md:139–169 remains consistent with preserved user-facing behaviour. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M10 — Simplify WorkflowCoordinator. Inspect src/workflow/workflow.cjs and the extracted application, transition, review, effort, persistence, verification and Git boundaries. Remove redundant responsibilities and legacy execution paths. Retain lifecycle orchestration while delegating specialised decisions and operations through explicit interfaces. Add focused regression tests demonstrating delegation and preserved behaviour. Retain M1–M9 safeguards. Run npm test, npm run typecheck and git diff --check. Update architecture notes, changelog and README if affected. Report results and remaining limitations. Exclude later milestones and guidance edits.

### Work · 2026-12-18T08:04:53.308Z

Milestone · M10 - **Simplify WorkflowCoordinator.** Remove redundant responsibilities and legacy execution paths. The coordinator delegates policy, persistence, verification and Git operations through explicit boundaries.

HEAD at recording · 066355889f158b7e4269c3241293748c672e42b2

> Codex task · completed
> Recorded changes · 10 files
> Added src/workflow/guide-review.cjs
> Updated src/workflow/milestone-git.cjs
> Updated src/workflow/project-plans.cjs
> Updated src/workflow/workflow-plan.cjs
> Updated src/workflow/application.cjs
> Updated src/workflow/workflow.cjs
> Updated test/handover.test.cjs
> Updated test/workflow-coordinator.test.cjs
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Commands · 21 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Earlier failed checks passed on rerun.

### Guide · propose · 2026-12-18T08:05:14.570Z

- Verified · M10 - **Simplify WorkflowCoordinator.** Remove redundant responsibilities and legacy execution paths. The coordinator delegates policy, persistence, verification and Git operations through explicit boundaries.
- Evidence · Independent static inspection: src/workflow/application.cjs:8–13, workflow.cjs:243–263,330–395, guide-review.cjs:1–57, milestone-git.cjs:178 and test/workflow-coordinator.test.cjs confirm the extracted boundaries and regression coverage. Work reports npm test, npm run typecheck and git diff --check exited 0 following reruns. Checks were not independently rerun. No required acceptance evidence is missing.
- Documentation · docs/architecture.md:75,156 documents dependency construction and Guide review execution. CHANGELOG.md:5 records the simplification and consolidated completion save. README.md:139–183 remains consistent with preserved user-facing behaviour. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M11 — Enforce architectural boundaries. Inspect existing dependency checks and documented feature boundaries. Extend automated checks to reject prohibited cross-feature dependencies, preserving legitimate application-level composition and existing circular dependency detection. Add isolated tests demonstrating deliberate violations are detected and permitted dependencies pass. Retain M1–M10 safeguards. Run npm test, npm run typecheck and git diff --check. Update architecture notes and changelog. Report results and limitations. Exclude M12 and guidance edits.

### Work · 2026-12-18T08:07:38.589Z

Milestone · M11 - **Enforce architectural boundaries.** Extend dependency checks to prevent prohibited cross-feature dependencies. Deliberate boundary violations are detected by automated tests.

HEAD at recording · b537693717b9ae03b48af88396d174c999fd1515

> Codex task · completed
> Recorded changes · 3 files
> Updated test/dependencies.test.cjs
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Commands · 10 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-18T08:08:05.114Z

- Verified · M11 - **Enforce architectural boundaries.** Extend dependency checks to prevent prohibited cross-feature dependencies. Deliberate boundary violations are detected by automated tests.
- Evidence · Independent static inspection of test/dependencies.test.cjs:40–185 confirms explicit dependency rules, repository scanning and positive and negative fixtures. Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. The earlier failed command is unidentified, but no required acceptance evidence is missing.
- Documentation · docs/architecture.md:24–34 documents dependency boundaries, enforcement and limitations. CHANGELOG.md:5 records the new checks. README.md's Development section already links to the architecture notes and describes the test suite. No outstanding documentation, AGENTS.md or skill changes identified.

Proposed task · M12 — Complete regression and documentation review. Run npm test, npm run typecheck, node --test test/dependencies.test.cjs and git diff --check. Reassess the original design smells against the implemented architecture, focusing on task recovery, milestone commit authorisation, automated reviews, consent, persistence and coordinator independence. Verify M1–M11 safeguards and identify remaining risks or coverage gaps. Update README.md, docs/architecture.md and CHANGELOG.md where necessary. Report check results, evidence against the goal and unresolved limitations. Avoid unrelated refactoring and exclude agent instruction or skill edits.

### Work · 2026-12-18T08:10:20.152Z

Milestone · M12 - **Complete regression and documentation review.** Run the full test suite and architectural checks, reassess the original design smells, and update relevant README, architecture documentation and changelog entries.

HEAD at recording · 7f435a714a618c07e34ae838c618f390b2113fa7

> Codex task · completed
> Recorded changes · 3 files
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Commands · 13 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0

### Guide · complete · 2026-12-18T08:10:59.081Z

- Verified · M12 - **Complete regression and documentation review.** Run the full test suite and architectural checks, reassess the original design smells, and update relevant README, architecture documentation and changelog entries.
- Evidence · Work reports npm test, npm run typecheck and git diff --check exited 0. Checks were not independently rerun. Inspection confirms npm test invokes node --test (package.json:108), which includes the architectural checks in test/dependencies.test.cjs:95–185. A separate focused run was not reported. Recovery, commit authorisation and review safeguards are supported by test/handover.test.cjs:782–1023, src/workflow/milestone-git.cjs:178–259 and test/workflow-coordinator.test.cjs:66–112.
- Documentation · README.md:159–183 explains commit verification and the recovery limitation. docs/architecture.md:36–56 reassesses the original design smells, maps safeguards to regression coverage and records residual risks. CHANGELOG.md:5 records the documentation changes. No outstanding documentation, AGENTS.md or skill changes identified.
