# CodexEC

CodexEC is a desktop VS Code extension in development with **Chat** and **Codex** modes. Its first feature, **Effort Check**, helps you see what your draft is asking Codex to accomplish, what work it implies, and which thinking effort fits.

Use **Chat** for everyday questions, brainstorming and drafting. Use **Codex** for agent work in the open repository. Both modes share Effort Check.

The design uses one compact control beside the effort selector. Open it for the rationale, apply the suggested setting if it fits, or send with the current setting.

## Run the preview

1. Open this repository in desktop VS Code 1.90 or later.
2. Press **F5** and choose **Run CodexEC** if prompted.
3. Open **CodexEC** from the Activity Bar in the Extension Development Host. Choose **Codex**, type `Rename the Retry button to Try again in the failed-job dialog.`, and pause.

The preview runs local assessment rules for a few request patterns and uses sample effort options for each mode. Submissions appear in the active mode's local conversation. Backend connections and streamed replies are pending.

Run `npm test` to check assessment and composer behaviour. The preview has no package dependencies.

## Project guide

- [Effort Check UX](docs/effort-check.md) captures the approved composer behaviour and acceptance checks.
- [Technical direction](docs/architecture.md) records the proposed integration and open decisions.
- [AGENTS.md](AGENTS.md) contains repository guidance for Codex.
- [Effort Check review skill](.agents/skills/effort-check-review/SKILL.md) guides reviews of recommendation and composer changes.
