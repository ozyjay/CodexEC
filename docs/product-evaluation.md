# Conatus product evaluation

## Reproduce the assessment comparison

Run `npm run --silent benchmark -- gpt-5.4-mini` to print the synthetic cases and observations as JSON. Other documented target models are listed in `src/model-efforts.cjs`. The command uses local rules, three repetitions per case, the target default and each supported fixed level. It never submits the tasks.

To compare a model checker, enable Apple Foundation Models, a local Ollama model or ChatGPT in Conatus. Run **Conatus: Benchmark Effort Check** in the Command Palette, select a connected target model and review the confirmation. Each run sends 90 synthetic assessment requests to the selected checker. Results open in an unsaved editor. Repeat with the same target for each provider. Keep unavailable checks separate from incorrect recommendations.

## Development baseline

The 30 synthetic cases cover ten categories. Each includes an acceptance criterion. Agreement means that the suggested level is within the case's accepted set, or that the checker requested clarification for an ambiguous case.

| Policy | Cases in agreement for gpt-5.4-mini |
| --- | ---: |
| Local rules at 6baa3c7 | 27/30 |
| Updated local rules | 30/30 |
| Model default or fixed Medium | 12/30 |
| Fixed Low | 4/30 |
| Fixed High | 13/30 |
| Fixed None or Extra high | 0/30 |

These examples were used during development. Agreement measures the rubric on this set only. It provides no independent evidence of implementation quality or savings. Keep new evaluation examples separate from development fixtures.

## Live workflow protocol

Run the same small edit, intermittent queue failure, ambiguous improvement and second-approach follow-up in the baseline and preview. Use an isolated workspace with known expected behaviour. Repeat each condition at least three times. Change one variable at a time across Chat and Auto, original and condensed handovers, checker and fixed levels. Record the actual test evidence and have a reviewer confirm the criterion, including whether rejected approaches stayed excluded.

An optional JSON array of local outcome records can be passed as the second benchmark argument. Each entry uses a fixture ID, a boolean `met`, and integer counts for `corrections`, `switches`, `repeatedContext` and `elapsedMs`. Include the condition, run number, critical omissions, regression results and measured usage when available. Omit conversation text. Keep evidence of task quality separate from assessment agreement.

Check the 320–360 pixel sidebar by keyboard in light, dark and high-contrast themes. Exercise Escape, draft preservation, independent stops, approval prompts, loss of connection, reopening a workspace and repeated refreshes. Inspect outgoing context and test both return policies. Require zero unauthorised actions, duplicate submissions or duplicated summaries, no critical omissions or regressions, and reduced navigation or repetition before claiming a workflow improvement. Live provider quality, genuine approvals and these comparative workflow measures require separate evaluation.


## Supervised automation comparison

In separate copies of the same fixture, compare fixed Medium, fixed High and adaptive Guide review effort. Keep the Guide and Work models, approved task instructions, Work effort, research permissions and objective identical. Include a narrow copy change, a timing-dependent failure and an ambiguous objective. Repeat each condition at least three times. Rate the result against a held-out acceptance check and record regressions separately.

Use **Usage and quality → Workflows** to include Work requests, automatic reviews and their checks once. Report total measured tokens divided by accepted objectives, wall time, corrections, failed or interrupted tasks, fallback frequency and acceptance rate. Report missing provider usage separately. Do not infer savings from the local rubric or simulated replies.
