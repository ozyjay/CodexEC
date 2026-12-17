# Codebase refactoring

## Goal

Remove design smells in Conatus by separating submission, draft context, sidebar and extension responsibilities while preserving user-visible behaviour.

## Milestones

- [x] **Consolidate submission state** — delayed acceptance preserves subsequent draft, effort and correction changes.
- [x] **Decouple submission from handover** — ordinary messages can dispatch without handover owning the operation.
- [ ] **Extract draft context** — assessment, milestone display and submission derive their inputs consistently.
- [ ] **Extract sidebar feature controllers** — the view delegates feature decisions rather than implementing them.
- [ ] **Separate extension message handlers** — feature handlers can be tested independently of VS Code activation.
- [ ] **Verify metrics correlation** — sidebar recreation cannot associate a turn with an unrelated check.
- [ ] **Reorganise directories** — feature boundaries are reflected in the filesystem without introducing circular dependencies.

## Decisions and dependencies

Keep Guide and Work routing explicit. Preserve the user's selected effort and draft edits when an assessment or submission acknowledgement arrives late. Run the full suite and type checks for each milestone. Live verification in the Extension Development Host remains outstanding for the first two milestones.

## Next action

**Extract draft context** — assessment, milestone display and submission derive their inputs consistently.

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
