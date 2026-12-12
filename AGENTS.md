# CodexEC repository guidance

- Use Australian English in product copy, documentation and replies. Preserve identifiers and quoted API fields as written.
- Use the active pyenv-managed `python3` for any Python tooling.
- Use **CodexEC** for the project and **Effort Check** for the feature.
- Read [the UX spec](docs/effort-check.md) before changing the mode switch, composer or assessment behaviour. Use [the architecture notes](docs/architecture.md) for the current integration direction and open decisions.
- Use [the Effort Check review skill](.agents/skills/effort-check-review/SKILL.md) when changing or evaluating draft assessment, effort recommendations or the composer control.
- Keep the selected thinking effort independent of draft assessment. A deliberate user action applies a suggestion. The send action uses the selected effort and runs independently of the assessment lifecycle.
- Keep Chat and Codex routing explicit. A mode change invalidates advice from the previous mode.
- When implementing protocol changes, check the public Codex App Server documentation and the schema for the CLI version under test. Use effort values supported by the selected mode and model.
