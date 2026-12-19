# Standalone Codex versus Cona pilot

## Goal

Compare a single, fixed standalone Codex goal with Cona running the same ordered Lean reservation ledger milestones. Verify both implementations with one independent acceptance check, then explain any differences in reported model usage, elapsed time and human intervention.

## Milestones

- [x] M1 - Freeze the TestLean benchmark revision, exact shared objective, two isolated branches and independent acceptance checks.
- [ ] M2 - Record matched Work model, effort, account, permissions, runtime and baseline checks before either run.
- [ ] M3 - Complete the fixed standalone Codex goal in its dedicated branch and export the matching goal usage.
- [ ] M4 - Complete the ordered Cona plan in its dedicated branch and export Work and Guide usage.
- [ ] M5 - Run identical independent acceptance checks on both results and analyse the matched usage, timing, corrections and intervention.

## Decisions and dependencies

Both TestLean branches start at 72843b7d4c3a33b7e54480a6134e349e15fd130d. Use one fresh thread per runner, the same explicitly selected ChatGPT-backed Work model and Medium effort if both support it. Record the effective model and effort before launch. Use the same Codex CLI, account, machine, toolchain, workspace sandbox and approval settings. Run sequentially. Disable adaptive Work and Guide effort, model-based Effort Check, local Guide review, Guide web search and milestone commits. Keep Guide workspace reads enabled for review. Use a fixed supported Guide effort and record its model and effort separately. Record a pause, retry, correction, approval or other intervention when it happens. Keep each arm's objective and acceptance criteria fixed.

## Next action

M2 - Record matched Work model, effort, account, permissions, runtime and baseline checks before either run.

## Activity

### Benchmark checkouts

| Runner | TestLean branch | Checkout relative to the Conatus root |
| --- | --- | --- |
| Standalone Codex | `benchmark/reservation-ledger-codex` | `../TestLean/reservation-ledger-codex` |
| Cona in Conatus | `benchmark/reservation-ledger-cona` | `../TestLean/reservation-ledger-cona` |

Each checkout contains `docs/plans/lean-reservation-ledger.md`. The TestLean `benchmark/reservation-ledger-base` branch preserves the common start. Use a fresh pair of branches from that baseline if the pilot needs repeating.

### M2 run configuration

In both checkouts run `git status --short`, `git rev-parse HEAD`, `lake --version` and `lake build`. Record tool and environment versions, the selected settings, and the Conatus commit under test. Confirm that Cona can connect to the same Work account and select the same model and effort as standalone Codex. Use a trusted local single-folder Extension Development Host for Cona. Enable local usage history before starting. Record which arm runs first because account usage and provider caching can vary over time.

### M3 standalone run

Start a fresh standalone Codex session from its checkout. Set a single Codex goal using the exact contents of `out/lean-reservation-pilot/objective.txt`. The objective is the plan Goal, the line `Acceptance criteria`, the three original titles each prefixed with `- `, the line `Decisions and dependencies`, and the full plan notes, joined with LF. Its SHA-256 is `9d9cf253acd1b9f92c08e1f6d0f4a7ca18ee90046936c9389686ad5dce889e1a`. Keep general conversation out of this session. Wait for the goal to reach complete and identify the rollout belonging to that thread.

From the Conatus root, write the portable usage export to the ignored output directory.

```sh
node scripts/goal-benchmark.cjs goal /path/to/standalone-rollout.jsonl > out/lean-reservation-pilot/goal.json
```

### M4 Cona run

Open the Cona checkout in the Extension Development Host. In a fresh Guide and Work conversation, choose **Plans → Lean reservation ledger benchmark → Continue in Guide**. Review the first milestone and select **Automate → Run until complete** with the settings above. Approve the run once. If Cona pauses, record the evidence and intervention before acting. If it cannot complete, record the failure and retained usage before considering a repeat.

After Guide verifies the final milestone, use **Conatus: Export Plan Benchmark** on the completed plan and save the JSON as `out/lean-reservation-pilot/plan.json`. Keep the matching dedicated Work rollout for response-level reconciliation. If Work changes threads, record each rollout in chronological order.

### M5 acceptance and measurement

Use the [benchmark procedure](../benchmarks.md#compare-a-plan-with-a-standalone-codex-goal) for the usage reconciliation.

Run `lake build`, `lake env lean Test1/Reservations.lean`, `lake env lean Test1/ReservationExamples.lean` and `git diff --check` in each checkout. Run `lake env lean /absolute/path/to/Conatus/docs/benchmarks/lean-reservation-acceptance.lean` from each checkout. The [acceptance file](../benchmarks/lean-reservation-acceptance.lean) checks public imports, event sequences and the theorem interfaces. Inspect the theorem axiom output for `sorryAx` and unexpected axioms. Confirm that the dependency pins and agent guidance match the starting commit. Record check exit codes and final diff scope before examining the usage delta.

```sh
npm run --silent benchmark:goal -- compare out/lean-reservation-pilot/plan.json out/lean-reservation-pilot/goal.json /path/to/cona-work-rollout.jsonl > out/lean-reservation-pilot/comparison.json
```

Verify that the available Work effort records agree across arms in addition to the script's checks for objective digest, starting revision and model. Report per-arm acceptance, uncached input, cached input, output, total tokens, active time, elapsed time, approvals, retries, corrections and human interventions. Include Cona's Guide review usage alongside its Work usage and break out both. Report the absolute and percentage deltas when a baseline is available. Record missing or incomparable measurements explicitly. Keep raw session rollouts and account data out of Git. Treat any result as one pilot observation.

### Verification · M1

- Verified · M1 - Freeze the TestLean benchmark revision, exact shared objective, two isolated branches and independent acceptance checks.
- Evidence · Both clean branches match 72843b7d4c3a33b7e54480a6134e349e15fd130d, the plan files compare byte for byte, and lake build completed seven jobs in each checkout with Lean 4.37.0-rc2. The prepared goal matches the Conatus exporter objective and digest. All 12 benchmark and project plan tests passed.
- Documentation · The TestLean plan supplies three ordered milestones and the shared contract. This coordination plan identifies the held-out acceptance file and how to run and analyse both arms.

### Work · M2 preflight

Milestone · M2 - Record matched Work model, effort, account, permissions, runtime and baseline checks before either run.

Both clean checkouts still resolve to the benchmark baseline. A read-only connection through Codex CLI 0.178.0 confirmed a signed-in ChatGPT account and GPT-6.2 Sol (`gpt-6.2-sol`) with Medium available from both checkout roots. Conatus commit 20f55a4 was bundled and loaded in the Extension Development Host for the Cona checkout. Guide and the live sidebar settings still need confirmation before dispatch.

The Cona sidebar connected to ChatGPT Guide with GPT-6.2 Sol, and Work displayed Medium effort in the benchmark checkout with a fresh thread. Disabled Guide web search and enabled 30-day local usage retention. Automatic approval review rejected enabling Guide workspace reads pending explicit permission to share file names, search matches and excerpts with OpenAI. Repository skills access stayed off. Both runs remain pending.
