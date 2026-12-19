# Conatus repository guidance

- Use Australian English in product copy, documentation and replies. Preserve identifiers and quoted API fields as written.
- Use the active pyenv-managed `python3` for any Python tooling.
- Use **Conatus** for the project and **Effort Check** for the feature.
- Read [the UX spec](docs/effort-check.md) before changing the mode switch, composer or assessment behaviour. Use [the architecture notes](docs/architecture.md) for the current integration direction and open decisions.
- Use [the Effort Check review skill](.agents/skills/effort-check-review/SKILL.md) when changing or evaluating draft assessment, effort recommendations or the composer control.
- Keep the selected thinking effort independent of draft assessment. A deliberate user action applies a suggestion. The send action uses the selected effort and runs independently of the assessment lifecycle.
- Keep Chat and Codex routing explicit. A mode change invalidates advice from the previous mode.
- When implementing protocol changes, check the public Codex App Server documentation and the schema for the CLI version under test. Use effort values supported by the selected mode and model.

## Milestone numbering

- In every project plan, start at `- [ ] M1 - Outcome` and continue with `M2 - `, `M3 - ` and so on. Use a plain hyphen with one space on each side. Place any bold formatting after the prefix.
- Count checked and unchecked milestones together. Keep completed titles stable. Copy the full numbered title into Next action and matching Work and Guide activity records so review evidence stays linked.

## Approval review

- The project maintainer approves using automatic approval review for eligible Conatus work. Reuse explicit approvals within their stated scope and duration.
- Keep the configured sandbox and permission settings in force. Treat workspace trust, cloud sharing, automatic milestone dispatch, local milestone commits and pushes as separate actions. If review requires a fresh decision, report the specific action and reason, then continue work that does not depend on it.
- For benchmark runs, record the configured reviewer and confirm the review settings before dispatch. Selecting **Run until complete** also selects local milestone commits. Clear that checkbox before dispatch when the benchmark excludes commits. See [the benchmark procedure](docs/benchmarks.md).

## Debugging Conatus

- For live debugging, use VS Code’s **Run and Debug → Run Conatus** (F5). The [launch configuration](.vscode/launch.json) bundles the extension and starts an Extension Development Host with the debugger attached.
- Use breakpoints, the Debug Console, Conatus output logs and focused automated tests to diagnose failures. Verify the fix in the development host before packaging. Leave the installed extension alone unless installation or testing the packaged build is part of the request.
- Reserve Computer Use for checks that require interacting with the UI. Keep those checks in the development host and stop if focus moves to the user’s window.

## Engineering skills

Choose the skill that matches the decision at hand. Routine edits can skip design review. Keep the Effort Check guidance above for composer and assessment work.

- Use [design principles review](.agents/skills/design-principles-review/SKILL.md) to evaluate a feature proposal, assign responsibilities and define acceptance checks.
- Use [design pattern selection](.agents/skills/design-pattern-selection/SKILL.md) when comparing implementation approaches or deciding whether an abstraction is worth its cost.
- Use [design smell review](.agents/skills/design-smell-review/SKILL.md) to diagnose recurring defects or prioritise refactoring in existing code.
