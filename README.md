# CodexEC

CodexEC is a desktop VS Code extension in development with **Chat** and **Codex** modes. Its first feature, **Effort Check**, helps you see what your draft is asking Codex to accomplish, what work it implies, and which thinking effort fits.

Use **Chat** for everyday questions, brainstorming and drafting. Use **Codex** for agent work in the open repository. Both modes share Effort Check.

The design uses one compact control beside the effort selector. Open it for the rationale, apply the suggested setting if it fits, or send with the current setting.

## Run the preview

1. Open this repository in desktop VS Code 1.90 or later.
2. Run `npm ci`, then press **F5** and choose **Run CodexEC** if prompted.
3. Open **CodexEC** from the Activity Bar in the Extension Development Host. New sessions open in **Codex** mode. Connect from a trusted window with one local folder open.

Codex mode uses the local CLI's existing sign-in. CodexEC looks for the CLI bundled with the official Codex VS Code extension before checking standalone installations. Set **CodexEC: Codex Path** to choose an executable explicitly. GPT-6.2 Sol requires a current CLI. CodexEC reads the task model and available effort levels from the App Server and uses the workspace's Codex permissions and approval settings.

Choose **Codex task model** above the conversation to switch models between tasks. **Automatic** follows your Codex CLI configuration. CodexEC remembers an explicit choice across workspaces independently of the Chat and Effort Check models. Switching keeps your draft and conversation, updates the available thinking efforts and clears earlier advice.

In **Chat**, connect your ChatGPT account to send messages and receive streamed replies. CodexEC reuses the ChatGPT connection already saved for Effort Check. Follow-ups include completed Chat exchanges and the context attached to them.

To get model-based suggestions in either mode, expand **Effort Check · Local**, choose **Continue with ChatGPT** and authorise plan usage. With ChatGPT, Effort Check defaults to **On demand**. Select **Check draft** to assess your draft against the current mode, available effort levels and excerpts from up to four completed turns in the active conversation. You can choose **Automatically** to run after you pause typing. Choose **Use local rules** to stop remote assessments. Each new Extension Development Host starts with local rules and retains the ChatGPT connection for when you enable it again.

Try typing `Find out why queue jobs sometimes run twice after a worker restarts.` and pausing. Applying a suggestion changes the effort for that draft. Use the selector directly to set a preference for future drafts.

Expand the activity summary under a Codex task to follow commands and affected files. Chat and Codex conversations are saved locally in the workspace. Use **Conversation history** to reopen one in the active mode. **New conversation** starts a fresh conversation and leaves the previous one in history. A reopened Chat includes its completed turns in follow-ups, and a reopened Codex conversation resumes the saved Codex thread. Earlier Chat preview entries are displayed as saved locally.

## Continue a conversation in the other mode

The **Chat | Codex** switch keeps the two histories independent. Use **Continue in Codex** or **Continue in Chat** below a reply to share context deliberately.

1. Review the destination and expand exchanges to read them locally. The most recent eight new exchanges are preselected. You can include earlier ones or deselect any you want to omit.
2. Choose **Original messages** or write an **Editable brief**. **Generate brief with ChatGPT** sends the selected text to the Chat reply model. Review and edit the result before continuing.
3. Choose **Continue**. The context appears above your draft. You can inspect it, edit a brief or remove the attachment. ChatGPT Effort Check includes attached context and may run automatically if you enabled automatic checks.
4. Enter a request such as “Implement the agreed design” and select **Send**. The first successful reply links the conversations. Expand the context on a saved turn to see what was shared.

Use the **Linked to** menu to review incoming updates, share changes, open the linked conversation, inspect shared context or unlink. Sharing updates always requires your action. Each conversation has one counterpart. Unlinking stops tracking updates and preserves previously sent messages and context.

Unsent context is temporary. Switching modes independently or starting another conversation drops the pending attachment. If a turn fails or stops, choose **Review and retry with context** on that turn.

Run `npm test` to check assessment, conversation handover and composer behaviour.

## Project guide

- [Effort Check UX](docs/effort-check.md) captures the approved composer behaviour and acceptance checks.
- [Technical direction](docs/architecture.md) records the proposed integration and open decisions.
- [AGENTS.md](AGENTS.md) contains repository guidance for Codex.
- [Effort Check review skill](.agents/skills/effort-check-review/SKILL.md) guides reviews of recommendation and composer changes.

### Trying the engineering skills

You can ask Codex to use a skill directly. Each example targets a different design decision.

| Skill | Example request |
| --- | --- |
| [Design principles review](.agents/skills/design-principles-review/SKILL.md) | Use `$design-principles-review` to assess what context a user should be able to carry from Chat into Codex. |
| [Design pattern selection](.agents/skills/design-pattern-selection/SKILL.md) | Use `$design-pattern-selection` to compare the current cancellation logic with an explicit state machine. |
| [Design smell review](.agents/skills/design-smell-review/SKILL.md) | Use `$design-smell-review` to trace what happens when I start typing a new draft immediately after pressing Send. |
