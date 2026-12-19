# Guide and Work redesign

## Goal

Give Work enough approved scope to execute and repair a plan in its own Codex session. Use Guide to prepare that scope, verify consequential outcomes and help resolve concrete blockers. Measure whether those interventions improve completion or reduce downstream rework.

## Milestones

- [x] M1 - Separate conversational Guide instructions from automated review instructions.
- [ ] M2 - Prototype an approved Work run that covers consecutive milestones up to an explicit review checkpoint.
- [ ] M3 - Verify routine progress from observed checks and route unresolved outcomes to Guide.
- [ ] M4 - Exercise approval, cancellation and recovery through the CLI and VS Code development host.
- [ ] M5 - Compare the checkpoint workflow with per-milestone Guide review and a standalone Codex Goal.

## Decisions and dependencies

Reuse the saved checklist, linked Work session, task journal and WorkflowCoordinator. Pilot consecutive-milestone execution as an explicit choice in a reviewed plan. The user approves the scope and review checkpoints. Each run captures the approved plan revision, workspace, Work model and settings. Keep Guide research, shared context, execution, commits and pushes under their existing distinct permissions.

Work owns implementation, test execution and retries inside the approved scope. Guide owns plan preparation, independent review and clarification. Conatus owns authorisation, ordered progress and dispatch. Keep the selected Work and Guide effort fixed while measuring the new execution policy.

Use the [existing UX](../effort-check.md#supervised-automation) and [workflow architecture](../architecture.md#workflow-coordination) as the starting point. Use the same independent acceptance file for each benchmark arm and keep the local and hosted comparisons separate.

## Next action

M2 - Prototype an approved Work run that covers consecutive milestones up to an explicit review checkpoint.

## Activity

The [local Qwen4 benchmark](completed/local-qwen4-lean-inventory-simple.md#results) exposed two problems in the current flow. Guide review formatting stopped both Cona runs, and the longer Cona run spent most of its time in Work retries. The test held the Work model fixed and demonstrated that standalone Codex could complete the same Lean contract.

### Verification · M1

- Verified · M1 - Separate conversational Guide instructions from automated review instructions.
- Evidence · The ChatGPT provider test and Ollama chat and CLI tests assert that automated reviews receive the dedicated review role. The conversation tests still cover prose preferences and Markdown plan guidance. Type checking, all 401 tests and the extension bundle passed.
- Documentation · The two instruction paths are described in [supervised automation](../architecture.md#supervised-automation).

## Proposed workflow

1. **Prepare in Guide.** Turn the user's goal into ordered outcomes with concrete acceptance criteria, relevant context and any decision that needs explicit review. The user sees the work authorised for each run and where Guide will review it.
2. **Execute in Work.** Give one linked Codex thread the approved goal, the criteria for consecutive milestones and the next review boundary. Codex can plan, edit, test and repair within that scope. It reports the checks it actually ran, their results, the files affected and any blocker when it reaches the boundary.
3. **Record progress in Conatus.** Match observed command and file evidence to each criterion. Record the verified prefix against the saved plan. Trust a successful check only when it covers the criterion and the recorded workspace changes. If the next authorised segment can proceed, Conatus derives it from the checklist.
4. **Call Guide when it can change the outcome.** At an approved checkpoint or when evidence is incomplete, checks keep failing, scope changes or a decision is needed, give Guide the criterion and the relevant observations. It can confirm acceptance, identify a specific correction or ask the user a focused question. Conatus presents scope or permission changes for explicit approval.

Longer Work runs can carry a bad assumption further. Place checkpoints before changes that depend on a consequential decision and wherever automated checks cannot establish the criterion. For example, a build result can establish compilation. A Guide review can independently inspect whether the tests covered the specified failure case. A milestone with a missing check remains open.

Store the decision and its evidence in the existing plan and task records. Carry the smallest relevant excerpt into the next prompt, with whole check results and file references. Keep the workflow decisions machine-readable and give Guide room to explain a finding in prose. Oversized evidence can be retained under the plan's storage budget and excerpted for the next model request.

Pause leaves the current task and its evidence identifiable. Explicit cancellation stops the active operation. After an interruption or restart, reconcile the original task against its saved Work result and request fresh continuation consent. A late result, edited plan or changed workspace cannot trigger another dispatch.

## Acceptance checks

- Verified routine work can cover more than one milestone in one Work turn. The saved ordered checklist records each verified outcome once.
- A check that fails, is stale or covers a different criterion leaves that milestone open. The reviewer receives a specific gap and the relevant evidence.
- Guide can identify a consequential defect at a selected checkpoint and recommend a correction tied to the affected criterion. The user can inspect the decision and its evidence.
- Pause, restart, plan edits and lost results cannot trigger a duplicate dispatch or advance from an unresolved Work turn. Git actions and provider access follow the approvals shown in the review.
- Use deterministic tests for the lifecycle and result contract, then confirm prompt separation and actual handoff through both live providers in the CLI and the extension development host.

## Comparison

Run the same approved multi-step fixture from clean worktrees with standalone Codex Goal, current per-milestone Guide review and the new checkpoint workflow. Include a criterion that needs independent inspection and assess all outputs with the same independent checks. Record accepted milestones, whether Guide caught a defect Work would have carried forward, recovery, Work and Guide turns, cached and uncached input, output, elapsed time and interventions. Hold effort and approvals fixed. Report local Ollama and ChatGPT-backed Guide results separately.
