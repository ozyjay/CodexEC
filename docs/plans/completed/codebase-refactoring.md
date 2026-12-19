# Codebase refactoring

## Goal

Remove design smells in Conatus by separating submission, draft context, sidebar and extension responsibilities while preserving user-visible behaviour.

## Milestones

- [x] M1 - **Consolidate submission state** — delayed acceptance preserves subsequent draft, effort and correction changes.
- [x] M2 - **Decouple submission from handover** — ordinary messages can dispatch without handover owning the operation.
- [x] M3 - **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.
- [x] M4 - **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.
- [x] M5 - **Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.
- [x] M6 - **Verify metrics correlation** — sidebar recreation cannot associate a turn with an unrelated check.
- [x] M7 - **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.

## Decisions and dependencies

Keep Guide and Work routing explicit. Preserve the user's selected effort and draft edits when an assessment or submission acknowledgement arrives late. Run the full suite and type checks for each milestone. Live verification in the Extension Development Host remains outstanding for the first two milestones.

## Next action

Plan complete

## Activity

### Submission state · 017a2c6

- Verified · M1 - **Consolidate submission state** — delayed acceptance preserves subsequent draft, effort and correction changes.
- Evidence · Guide inspected submission snapshots in media/composer.mjs, acknowledgement handling in media/view.mjs and delayed acceptance tests in test/sidebar-models.test.mjs. Work reported 180 passing tests and successful type checking.
- Documentation · docs/effort-check.md and CHANGELOG.md describe the delayed acknowledgement fix.

### Submission and handover · b3d06e7

- Verified · M2 - **Decouple submission from handover** — ordinary messages can dispatch without handover owning the operation.
- Evidence · Guide inspected src/submission.cjs, src/handover.cjs and test/submission.test.cjs. The saved npm run check log confirms both TypeScript checks and 185 passing tests with zero failures. The unsuccessful command was a separate source search.
- Documentation · docs/architecture.md and CHANGELOG.md describe dispatch and attachment restoration.

### Follow-up verification · e49ef30

The full npm run check passed again with 192 tests and both TypeScript checks. git diff --check passed. This resolves the missing evidence that blocked Guide's review of the second milestone.

### Work · 2026-12-17T14:11:15.604Z

Milestone · M3 - **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.

HEAD at recording · e6639d4c45ae6af6823228c257cb468584931f8c

> Codex task · completed
> Recorded changes · 4 files
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Shell write to media/draft-context.mjs
> Shell write to test/draft-context.test.mjs
> Commands · 13 succeeded, 0 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0

### Guide · propose · 2026-12-17T14:11:46.856Z

- Verified · M3 - **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.
- Evidence · Inspected media/draft-context.mjs:1–39, media/view.mjs:32–33, 161–162, 202, 455–457, 650 and test/draft-context.test.mjs. Tests cover approval eligibility, next-step interpretation, attachments, history and correction hints. Work reports successful npm test, npm run typecheck and git diff --check exits. Checks were not independently rerun; test totals and live Extension Development Host verification are unavailable.
- Documentation · docs/architecture.md:56 describes the shared draft-context derivation. CHANGELOG.md:5 records the centralisation. README.md remains consistent with unchanged user-facing behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Extract sidebar feature controllers from media/view.mjs so the view delegates feature decisions and retains control binding, rendering and coordination. Preserve explicit Guide and Work routing, shared draft context, assessment independence, selected effort and delayed acknowledgement handling. Add focused controller tests and retain sidebar integration coverage. Avoid directory restructuring or host changes. Run npm test, npm run typecheck and git diff --check. Update architecture documentation and changelog as appropriate. Report results and outstanding live verification.

### Work · 2026-12-17T14:17:25.758Z

Milestone · M4 - **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.

HEAD at recording · e6639d4c45ae6af6823228c257cb468584931f8c

> Codex task · completed
> Recorded changes · 4 files
> Updated CHANGELOG.md
> Updated docs/architecture.md
> Updated test/sidebar-controllers.test.mjs
> Shell write to media/session-controller.mjs
> Commands · 16 succeeded, 2 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 2 (failed)
> Observed · npm run typecheck · exit 0
> Observed · npm run typecheck · exit 2 (failed)
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-17T14:18:06.259Z

- Verified · M4 - **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.
- Evidence · media/view.mjs:150–160, 194, 214, 478–493, 577–581 delegates to session-controller.mjs and draft-controller.mjs. test/sidebar-controllers.test.mjs:34–125 covers effort restoration, cancellation, routing, shared milestones and delayed acknowledgements. Sidebar integration coverage remains in test/sidebar-models.test.mjs. Work recorded successful final exits for npm test, npm run typecheck and git diff --check.
- Documentation · docs/architecture.md:11–12 documents controller responsibilities. CHANGELOG.md:5 records the extraction. README.md:13–22 remains consistent with unchanged user-visible routing and composer behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Separate extension message handlers from src/extension.cjs so feature behaviour can be tested independently of VS Code activation. Retain dependency construction, registration and lifecycle management in the extension entry point. Preserve message contracts, Guide and Work routing, validation, preference persistence and assessment cancellation. Add focused handler tests and retain integration coverage. Avoid generic event buses, directory restructuring or unrelated changes. Run npm test, npm run typecheck and git diff --check. Update architecture documentation and changelog as appropriate. Report results and outstanding live verification.

### Work · 2026-12-17T14:41:57.715Z

Milestone · M5 - **Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.

HEAD at recording · 96a5af149cc542489adeb4615d3d45c5c075f571

> Codex task · completed
> No completed file changes recorded.
> Commands · 16 succeeded, 2 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm run typecheck · exit 2 (failed)
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · npm run typecheck · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-17T14:42:28.748Z

- Verified · M5 - **Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.
- Evidence · src/extension.cjs:257–333 wires handlers and manages disposal. src/extension-messages.cjs:24–50 handles dispatch and preferences. src/conversation-handlers.cjs:74–81 preserves explicit Send routes. src/provider-handlers.cjs handles model selection and cancellation. test/extension-messages.test.cjs:1–161 exercises handlers without activation. Sidebar integration coverage remains in test/sidebar-models.test.mjs. Work reports final npm test, npm run typecheck and git diff --check exits of 0, despite recording no file changes.
- Documentation · docs/architecture.md:16–24 documents handler responsibilities, dependency injection and lifecycle ownership. CHANGELOG.md:5 records the extraction. README.md:9–22 remains consistent with the preserved user-visible behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Verify metrics correlation so sidebar recreation cannot associate a turn with an unrelated Effort Check. Trace request identity across webview and extension-host lifetimes. Add regression tests for reused request IDs, stale results, correction-adjusted recommendations and unchecked submissions. Fix any demonstrated correlation defect while preserving Guide and Work routing, selected effort, assessment independence and Usage behaviour. Avoid directory restructuring or unrelated changes. Run npm test, npm run typecheck and git diff --check. Update relevant documentation and changelog. Report results and outstanding live verification.

### Work · 2026-12-17T14:45:28.363Z

Milestone · M6 - **Verify metrics correlation** — sidebar recreation cannot associate a turn with an unrelated check.

HEAD at recording · 96a5af149cc542489adeb4615d3d45c5c075f571

> Codex task · completed
> Recorded changes · 1 file
> Shell write to test/metrics-correlation.test.mjs
> Commands · 17 succeeded, 2 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 2 (failed)
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · propose · 2026-12-17T14:45:50.782Z

- Verified · M6 - **Verify metrics correlation** — sidebar recreation cannot associate a turn with an unrelated check.
- Evidence · media/assessment-controller.mjs:20–22,67 generates UUIDs and rejects stale replies. src/assessment-host.cjs:28–30 matches cancellations against both identifiers. src/metrics.cjs:104–121 restricts correlation to the current session and check ID. test/metrics-correlation.test.mjs:29–110 covers sidebar recreation, reused request IDs, stale replies, corrections, unchecked submissions and host restarts.
- Documentation · docs/architecture.md:128 documents correlation identity, lifetime and correction handling. CHANGELOG.md:5 records the fix. README.md:47–55 remains consistent with Usage behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Reorganise directories so established feature boundaries are reflected in the filesystem without introducing circular dependencies. Group cohesive sidebar and host modules, retain clear entry points and preserve existing behaviour, message contracts and routing. Update imports, tests, build configuration and architecture documentation as required. Avoid unrelated behavioural refactoring. Verify dependency cycles, run npm test, npm run typecheck, npm run bundle and git diff --check. Report results and outstanding live verification.

### Work · 2026-12-17T14:48:39.199Z

Milestone · M7 - **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.

HEAD at recording · 96a5af149cc542489adeb4615d3d45c5c075f571

> Codex task · completed
> Recorded changes · 5 files
> Updated CHANGELOG.md
> Updated README.md
> Updated docs/architecture.md
> Updated test/typecheck.test.cjs
> Shell write to test/dependencies.test.cjs
> Commands · 18 succeeded, 1 failed, 0 unconfirmed.
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 1 (failed)
> Observed · npm run typecheck · exit 0
> Observed · npm test · exit 0
> Observed · git diff --check · exit 0
> Outstanding · Review incomplete work or failures in Codex.

### Guide · blocked · 2026-12-17T14:49:04.143Z

- Outstanding · M7 - **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.
- Evidence · src/messages/ and media/composer/ contain the extracted handlers and controllers. test/dependencies.test.cjs:9–49 checks module and feature-directory cycles, missing relative imports and lazy imports. scripts/bundle-extension.cjs:5–13 retains the host entry point. Checks were not independently rerun. Bundle results, test totals and live Extension Development Host verification remain outstanding.
- Documentation · README.md:201–205 links to the source layout. docs/architecture.md:7–24 documents feature directories, entry points and dependency checks. CHANGELOG.md:5 records the reorganisation. No outstanding documentation corrections or required AGENTS.md or skill changes identified.

Question · The directory reorganisation is structurally sound. Independent inspection confirms cohesive host and sidebar feature directories and a regression test for circular dependencies. Work reported successful final tests, type checking and diff checks after an earlier test failure. However, bundle verification is missing. Can you use Review Work results to share the output of `npm run bundle` for the reorganised codebase? **Documentation** · README.md:201–205 links to the source layout. docs/architecture.md:7–24 documents feature directories, entry points and dependency checks. CHANGELOG.md:5 records the reorganisation. No outstanding documentation corrections or required AGENTS.md or skill changes identified.

### Follow-up verification · 2026-12-17T14:53:40.224Z

- Verified · M7 - **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.
- Evidence · At 9df981f, npm run bundle built the extension and sidebar successfully. npm run typecheck and git diff --check passed. All 223 tests passed, including the circular import check for modules and feature directories. Live Extension Development Host verification remains outstanding.
- Documentation · README.md links to the source layout in docs/architecture.md. CHANGELOG.md records the reorganisation.
