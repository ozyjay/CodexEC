# Codex CLI versus Cona CLI

## Goal

Compare an interactive Codex CLI Goal with Cona CLI running the same ordered TestLean milestones. Verify both results independently and account for Work, Guide, recovery and approval overhead.

## Milestones

- [x] M1 - Confirm the same clean TestLean baseline, fixed objective, Work settings and independent acceptance checks.
- [x] M2 - Run the fixed goal in interactive Codex CLI and export its observed usage.
- [x] M3 - Run the same milestones through Cona CLI and export Work and Guide usage.
- [x] M4 - Check both implementations independently and compare acceptance, usage, time and interventions.

## Decisions and dependencies

Use TestLean commit 015b49bee2ea5cd942a646aafcb63fa5cbe2c2bd and the same requirements, including the recorded Lean check evidence. Use benchmark/reservation-cli and benchmark/reservation-cona-cli in separate worktrees with already cached dependencies. Keep the VS Code benchmark checkouts separate.

Use Codex CLI 0.178.0, GPT-6.2 Sol at Medium for Work, Workspace Write, on-request approvals and the configured user reviewer in both arms. Use GPT-6.2 Sol at Medium for Cona Guide, with workspace reads for the test fixture, web search off and automatic continuation across verified milestones. Use the same independent acceptance file in both checkouts. Record intervention and exit status. Run sequentially with Codex first. Exclude preflight and setup from active and elapsed run time.

## Next action

Plan complete

## Activity

This pair covers the two terminal workflows. The [VS Code benchmark](../vscode-codex-vs-cona.md) remains a separate plan. Use the [benchmark export procedure](../../benchmarks.md#compare-a-plan-with-a-standalone-codex-goal) for the usage comparison.

### Verification · M1

- Verified · M1 - Confirm the same clean TestLean baseline, fixed objective, Work settings and independent acceptance checks.
- Evidence · Both clean checkouts passed lake build with Lean 4.37.0-rc2 at 015b49bee2ea5cd942a646aafcb63fa5cbe2c2bd. Their plans match byte for byte. The CLI and prepared Work settings use gpt-6.2-sol at Medium. The exact goal has SHA-256 aa888a3b2098f724b0a281b4266655cc6831c93b6604584c5eac5eb3012df5b7, and the paused goal recorded zero usage before launch.
- Documentation · Use docs/benchmarks/lean-reservation-acceptance.lean for both results. The CLI goal was registered in a paused thread to preserve the multiline objective, then resumed in the interactive terminal.

### Verification · M2

- Verified · M2 - Run the fixed goal in interactive Codex CLI and export its observed usage.
- Evidence · One measured turn started from the active Goal in the interactive Codex CLI. It finished in 128.062 seconds, and all independent Lean checks passed. The dedicated rollout matches the exact objective digest and initial revision.
- Documentation · The terminal reported Goal achieved. The persisted Goal reached complete. Its rollout omitted the terminal Goal event, so the export combines the verified Goal state with reconciled response usage from the dedicated rollout. The portable result is out/reservation-cli-pair/goal.json.

### Verification · M3

- Verified · M3 - Run the same milestones through Cona CLI and export Work and Guide usage.
- Evidence · Cona verified all three milestones and archived the TestLean plan. Three Work turns and three Guide reviews used gpt-6.2-sol at Medium. Guide read the persisted Lean evidence. There were no paused reviews, correction proposals, Effort Checks or in-run manual interventions.
- Documentation · The CLI plan export is out/reservation-cli-pair/cona-plan.json. Work response usage was reconciled against the one dedicated Codex rollout.

### Verification · M4

- Verified · M4 - Check both implementations independently and compare acceptance, usage, time and interventions.
- Evidence · Both results passed lake build, the direct library and examples checks, and the same 13 independent case assertions and theorem interface checks. Both capacity proofs depended only on Lean’s standard propext axiom. The baseline, exact goal digest and Work settings matched.
- Documentation · The benchmark script produced out/reservation-cli-pair/comparison.json. The checks and comparison are summarised below.

### Results

| Measure | Codex CLI | Cona CLI |
| --- | ---: | ---: |
| Independent Lean acceptance | Passed | Passed |
| Tokens including cached input | 405,166 | 853,432 |
| Uncached input | 31,175 | 81,539 |
| Cached input | 369,590 | 763,822 |
| Output | 4,401 | 8,071 |
| Active time | 2m 08s | 3m 54s |
| Elapsed time | 2m 08s | 3m 54s |
| Work turns | 1 | 3 |
| Guide review turns | 0 | 3 |
| In-run interventions | 0 | 0 |

Cona CLI used 2.11× the total tokens and took 1.83× as long. Its Work turns used 32,368 uncached input tokens, 3.8% above Codex CLI. Guide used 49,171 uncached input tokens, accounting for 97.6% of the uncached input increase. Guide reviews took 75.091 seconds and established a recorded verification decision at each milestone. They identified no implementation defect that required correction in this run.

Both runners recorded the Lean commands and results in the checkout. That evidence was available before each Cona review, and the run advanced without the recovery seen in the earlier pilot. The table includes cached input separately because the interactive CLI displays an uncached total alongside its cached count. These are per-request measurements for one sequential pair. Subscription or billing costs require separate evidence.
