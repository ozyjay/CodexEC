# CodexEC

**Choose how much thinking a task needs before you send it.** Effort Check reads your draft, explains the work involved and suggests an effort supported by your model. Apply it with one click or send with your current setting, even while a check is running.

Use **Chat** to explore an idea and **Codex** to work on your repository. You decide which exchanges to carry between them. CodexEC is an independent extension.

## Get started

1. Install **CodexEC** (`crunchycodes.codexec`) in desktop VS Code. For a downloaded preview, run **Extensions: Install from VSIX…** and choose the package.
2. Open **CodexEC** in the Activity Bar. For **Codex**, open one trusted local folder and sign in with your local Codex CLI. For **Chat**, choose **Continue with ChatGPT** and review the [privacy notice](PRIVACY.md).
3. Type “Find out why queue jobs sometimes run twice after a worker restarts.” Open **Suggest High** to see the reasoning. Press Escape to close it or choose **Use High** to apply it to this draft.
4. To see the effort selector at all times, open **Effort Check** and choose **Manual** under **Effort selection**.

<img src="docs/effort-check.png" width="298" alt="CodexEC explaining why an intermittent queue failure merits High effort">

## Preview compatibility

The preview targets desktop VS Code 1.90 or later on macOS with Apple silicon. We tested the sidebar and model discovery in VS Code 1.90.0 and 1.150.0 with Codex CLI 0.137.0. Windows, Linux and Intel Macs are unverified. Codex mode requires one local folder. Remote windows, multi-root workspaces and Restricted Mode cannot start the agent. Chat is available independently of workspace trust.

CodexEC supports command and file approval prompts. Tasks requiring interactive tool input, MCP elicitation or additional permission requests may fail. Model availability depends on your CLI, provider and account.

## Models and privacy

Use the **…** menu on the CodexEC view or search the Command Palette for **CodexEC** to open the privacy notice, sign out of ChatGPT or clear this workspace’s local conversations. The CLI manages its own sign-in and threads.

Codex mode uses the local CLI's existing sign-in. CodexEC looks for the CLI bundled with the official Codex VS Code extension before checking standalone installations. Set **CodexEC: Codex Path** to choose an executable explicitly. GPT-6.2 Sol requires a current CLI. CodexEC reads the task model and available effort levels from the App Server and uses the workspace's Codex permissions and approval settings.

Choose **Codex task model** above the conversation to switch models between tasks. **Automatic** follows your Codex CLI configuration. CodexEC remembers an explicit choice across workspaces independently of the Chat and Effort Check models. Switching keeps your draft and conversation, updates the available thinking efforts and clears earlier advice.

In **Chat**, connect your ChatGPT account to send messages and receive streamed replies. CodexEC reuses the ChatGPT connection already saved for Effort Check. Follow-ups include completed Chat exchanges and the context attached to them.

To get model-based suggestions in either mode, expand **Effort Check · Local**, choose **Continue with ChatGPT** and authorise plan usage. With ChatGPT, Effort Check defaults to **On demand**. Select **Check draft** to assess your draft against the current mode, available effort levels and excerpts from up to four completed turns in the active conversation. You can choose **Automatically** to run after you pause typing. Choose **Use local rules** to stop remote assessments. Each new VS Code session starts with local rules and retains the ChatGPT connection for when you enable it again.

Applying a suggestion changes the effort for that draft. Use the selector directly to set a preference for future drafts.

Expand the activity summary under a Codex task to follow commands and affected files. Chat and Codex conversations are saved locally in the workspace. Use **Conversation history** to reopen one in the active mode. **New conversation** starts a fresh conversation and leaves the previous one in history. A reopened Chat includes its completed turns in follow-ups, and a reopened Codex conversation resumes the saved Codex thread. Earlier Chat preview entries are displayed as saved locally.

## Continue a conversation in the other mode

The **Chat | Codex** switch keeps the two histories independent. Use **Continue in Codex** or **Continue in Chat** below a reply to share context deliberately.

1. Review the destination and expand exchanges to read them locally. The most recent eight new exchanges are preselected. You can include earlier ones or deselect any you want to omit.
2. Choose **Original messages** or write an **Editable brief**. **Generate brief with ChatGPT** sends the selected text to the Chat reply model. Review and edit the result before continuing.
3. Choose **Continue**. The context appears above your draft. You can inspect it, edit a brief or remove the attachment. ChatGPT Effort Check includes attached context and may run automatically if you enabled automatic checks.
4. Enter a request such as “Implement the agreed design” and select **Send**. The first successful reply links the conversations. Expand the context on a saved turn to see what was shared.

Use the **Linked to** menu to review incoming updates, share changes, open the linked conversation, inspect shared context or unlink. Sharing updates always requires your action. Each conversation has one counterpart. Unlinking stops tracking updates and preserves previously sent messages and context.

Unsent context is temporary. Switching modes independently or starting another conversation drops the pending attachment. If a turn fails or stops, choose **Review and retry with context** on that turn.

## Support

[Report an issue](https://github.com/ozyjay/CodexEC/issues) with your OS, VS Code version, CLI version and steps to reproduce. Remove private content and credentials. See the [changelog](CHANGELOG.md) for release notes.

## Development

Use Node.js 24 and run `npm ci`, then `npm test`. Press **F5** to open the Extension Development Host. Run `npm run package` to build the preview VSIX.

For a new test release, update the changelog and run `npm run package:next`. It runs the tests, increments the patch version in both npm manifests and builds the VSIX without creating a Git commit or tag. If packaging fails after the bump, retry with `npm run package` to reuse that version.

See the [Effort Check UX](docs/effort-check.md) and [architecture notes](docs/architecture.md).

CodexEC is available under the [Apache License 2.0](LICENSE).
