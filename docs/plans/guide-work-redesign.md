# Guide and Work redesign

## Goal

Let Work carry an approved plan through Codex’s own planning, editing, testing and repair loop. The user can ask Guide for a second opinion at any time or opt into automatic consultation when Work reports that it cannot proceed within the approved scope.

## Milestones

- [x] M1 - Separate conversational Guide instructions from automated review instructions.
- [ ] M2 - Prototype an approved Work run that completes consecutive milestones within one Codex session.
- [ ] M3 - Add opt-in recovery for Work blockers and retire automatic review of routine progress.
- [ ] M4 - Exercise approval, cancellation and recovery through the CLI and VS Code development host.
- [ ] M5 - Measure Work effort choices against a fixed-effort baseline.

## Decisions and dependencies

Reuse the saved checklist, Work session and task journal. The user can authorise Work for the whole plan or a defined part of it. Each run captures the approved plan revision, workspace, Work model and settings. Keep Guide research, shared context, execution, commits and pushes under their existing distinct permissions.

Work owns implementation, test execution and retries inside the approved scope. The checklist records ordered outcomes and acceptance criteria. Work chooses the implementation steps that satisfy them. The user can preview and send shared context manually. The opt-in recovery setting authorises sharing the blocker and its relevant evidence with the selected Guide provider and retrying the same Work milestone within the existing scope. The user decides changes to milestones, acceptance criteria, scope or permissions.

Use the [existing UX](../effort-check.md#supervised-automation) and [workflow architecture](../architecture.md#workflow-coordination) to identify the routine review and dispatch paths to retire. Preserve plan history and Work evidence when opening plans created under the current workflow. Require fresh approval to enable blocker recovery. Earlier automation settings do not grant that approval.

## Next action

M2 - Prototype an approved Work run that completes consecutive milestones within one Codex session.

## Activity

The [local Qwen4 benchmark](completed/local-qwen4-lean-inventory-simple.md#results) exposed two problems in the current flow. Guide review formatting stopped both Cona runs, and the longer Cona run spent most of its time in Work retries. The test held the Work model fixed and demonstrated that standalone Codex could complete the same Lean contract.

### Verification · M1

- Verified · M1 - Separate conversational Guide instructions from automated review instructions.
- Evidence · The ChatGPT provider test and Ollama chat and CLI tests assert that automated reviews receive the dedicated review role. The conversation tests still cover prose preferences and Markdown plan guidance. Type checking, all 401 tests and the extension bundle passed.
- Documentation · The two instruction paths are described in [supervised automation](../architecture.md#supervised-automation).

## Proposed workflow

1. **Approve the goal.** Start from a user-supplied plan or prepare one with Guide. Review the ordered outcomes, acceptance criteria and authorised scope. Send the approved goal to Work when ready.
2. **Execute in Work.** Give Codex the approved plan and acceptance criteria. Codex can plan, edit, test and repair in the same session. When it completes the scope or stops at a blocker, Work reports which checks ran, their results and the affected files.
3. **Record progress in Conatus.** Match observed command and file evidence to each criterion. Record verified milestones in order against the approved plan. Use a successful check only when it covers the criterion and the recorded workspace changes. Missing or stale evidence leaves the milestone open.
4. **Consult Guide on a blocker.** When Work finishes a turn with an explicit blocker after trying its own repair, show what is blocking the current milestone. With recovery enabled, send Guide the criterion, observed failure and approaches already tried. Guide offers a different diagnosis and a concrete next step to test it. Ordinary test failures during Work and infrastructure failures use their existing handling.
5. **Resume Work within the approved scope.** If Guide proposes a concrete in-scope approach, pass it to the same Work session as a follow-up for the blocked milestone. Work tests the approach and supplies fresh evidence before Cona records completion. Pause for the user if the same blocker remains, Guide needs a decision, or the follow-up would change the approved plan or permissions.

Store the blocker, Guide’s suggestion, the adjusted Work task and the result in the existing plan and task records. For a manual handoff, preview the selected excerpt and its references in the destination conversation. The user can edit the draft before sending.

Pause leaves the current task and its evidence identifiable. Explicit cancellation stops the active operation. After an interruption or restart, reconcile the original task against its saved Work result and request fresh continuation consent. A late result, edited plan or changed workspace cannot trigger another dispatch.

## Acceptance checks

- An approved plan can finish in one Work session without a Guide turn. The saved ordered checklist records each verified outcome once. A failing, stale or unrelated check leaves the affected milestone open.
- Routine completion, failed checks during repair and cancellation produce zero automatic Guide requests. With recovery disabled, a reported blocker is visible to the user and sends nothing to Guide.
- With recovery enabled, an explicit blocker sends one focused question to Guide. A concrete in-scope suggestion resumes the same milestone in the same Work session. The recorded plan advances only when fresh Work evidence satisfies its criterion.
- A repeated blocker, an unusable or unavailable Guide response, an ambiguous follow-up, or a requested change to the plan or permissions leaves Work paused with the evidence visible. A duplicate completion event cannot start another recovery attempt.
- An explicit handoff shows the context the user is about to share. Editing or discarding the draft sends nothing. A user can start fresh Work without opening Guide.
- Pause, restart, plan edits, recovery and plans saved under the old workflow preserve history and require a user action for another dispatch. Git actions and provider access follow the approvals shown before execution.
- Use deterministic tests for lifecycle and evidence handling. Verify Work-only execution, explicit sharing and opt-in blocker recovery through the CLI and VS Code development host with live provider sessions.

## Comparison

Measure effort in Work alone. Use the same approved plan, model, scope boundaries, independent acceptance checks and clean starting revision across runs. Compare one fixed effort with deliberate selection of supported efforts for routine and demanding segments. Record the selected effort, model tag, supported values, completion, rework, tokens and elapsed time. For Qwen4, treat Low, High and Extra High as model instructions and measure their effects on the fixture.

Test blocker recovery separately at fixed Work effort. Start both arms from the same reproducible blocked state and compare one further Work attempt using its own evidence with one attempt informed by Guide’s second perspective. Judge both with the same acceptance checks and record whether Guide’s suggestion resolved the blocker, the extra time and tokens, and any user intervention.
