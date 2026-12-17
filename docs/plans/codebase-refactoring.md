# Codebase refactoring

## Goal

Remove design smells in Conatus by separating submission, draft context, sidebar and extension responsibilities while preserving user-visible behaviour.

## Milestones

- [x] **Consolidate submission state** — delayed acceptance preserves subsequent draft, effort and correction changes.
- [x] **Decouple submission from handover** — ordinary messages can dispatch without handover owning the operation.
- [x] **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.
- [x] **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.
- [ ] **Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.
- [ ] **Verify metrics correlation** — sidebar recreation cannot associate a turn with an unrelated check.
- [ ] **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.

## Decisions and dependencies

Keep Guide and Work routing explicit. Preserve the user's selected effort and draft edits when an assessment or submission acknowledgement arrives late. Run the full suite and type checks for each milestone. Live verification in the Extension Development Host remains outstanding for the first two milestones.

## Next action

**Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.

## Activity

### Submission state · 017a2c6

- Verified · **Consolidate submission state** — delayed acceptance preserves subsequent draft, effort and correction changes.
- Evidence · Guide inspected submission snapshots in media/composer.mjs, acknowledgement handling in media/view.mjs and delayed acceptance tests in test/sidebar-models.test.mjs. Work reported 180 passing tests and successful type checking.
- Documentation · docs/effort-check.md and CHANGELOG.md describe the delayed acknowledgement fix.

### Submission and handover · b3d06e7

- Verified · **Decouple submission from handover** — ordinary messages can dispatch without handover owning the operation.
- Evidence · Guide inspected src/submission.cjs, src/handover.cjs and test/submission.test.cjs. The saved npm run check log confirms both TypeScript checks and 185 passing tests with zero failures. The unsuccessful command was a separate source search.
- Documentation · docs/architecture.md and CHANGELOG.md describe dispatch and attachment restoration.

### Follow-up verification · e49ef30

The full npm run check passed again with 192 tests and both TypeScript checks. git diff --check passed. This resolves the missing evidence that blocked Guide's review of the second milestone.

### Work · 2026-12-17T14:11:15.604Z

Milestone · **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.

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

- Verified · **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.
- Evidence · Inspected media/draft-context.mjs:1–39, media/view.mjs:32–33, 161–162, 202, 455–457, 650 and test/draft-context.test.mjs. Tests cover approval eligibility, next-step interpretation, attachments, history and correction hints. Work reports successful npm test, npm run typecheck and git diff --check exits. Checks were not independently rerun; test totals and live Extension Development Host verification are unavailable.
- Documentation · docs/architecture.md:56 describes the shared draft-context derivation. CHANGELOG.md:5 records the centralisation. README.md remains consistent with unchanged user-facing behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Extract sidebar feature controllers from media/view.mjs so the view delegates feature decisions and retains control binding, rendering and coordination. Preserve explicit Guide and Work routing, shared draft context, assessment independence, selected effort and delayed acknowledgement handling. Add focused controller tests and retain sidebar integration coverage. Avoid directory restructuring or host changes. Run npm test, npm run typecheck and git diff --check. Update architecture documentation and changelog as appropriate. Report results and outstanding live verification.

### Work · 2026-12-17T14:17:25.758Z

Milestone · **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.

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

- Verified · **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.
- Evidence · media/view.mjs:150–160, 194, 214, 478–493, 577–581 delegates to session-controller.mjs and draft-controller.mjs. test/sidebar-controllers.test.mjs:34–125 covers effort restoration, cancellation, routing, shared milestones and delayed acknowledgements. Sidebar integration coverage remains in test/sidebar-models.test.mjs. Work recorded successful final exits for npm test, npm run typecheck and git diff --check.
- Documentation · docs/architecture.md:11–12 documents controller responsibilities. CHANGELOG.md:5 records the extraction. README.md:13–22 remains consistent with unchanged user-visible routing and composer behaviour. No outstanding documentation corrections or AGENTS.md or skill changes identified.

Proposed task · Separate extension message handlers from src/extension.cjs so feature behaviour can be tested independently of VS Code activation. Retain dependency construction, registration and lifecycle management in the extension entry point. Preserve message contracts, Guide and Work routing, validation, preference persistence and assessment cancellation. Add focused handler tests and retain integration coverage. Avoid generic event buses, directory restructuring or unrelated changes. Run npm test, npm run typecheck and git diff --check. Update architecture documentation and changelog as appropriate. Report results and outstanding live verification.
