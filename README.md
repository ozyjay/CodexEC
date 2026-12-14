# <img src="media/icon.png" width="40" height="40" align="absmiddle" alt=""> ThinkDial

**Choose how much thinking a task needs before you send it.** Effort Check reads your draft, explains the work involved and suggests an effort supported by your model. Apply it with one click or send with your current setting, even while a check is running.

Use **Chat** to explore an idea and **Codex** to work on your repository. You decide which exchanges to carry between them. ThinkDial is an independent extension.

## Get started

**Moving from CodexEC?** VS Code treats ThinkDial as a separate extension. Your local conversations and preferences stay with CodexEC. Sign in again in ThinkDial and set `thinkdial.codexPath` if you use a custom CLI path.

1. Install **ThinkDial** (`crunchycodes.thinkdial`) in desktop VS Code. For a downloaded preview, run **Extensions: Install from VSIX…** and choose the package.
2. Select the **ThinkDial** icon (a dial inside a speech bubble) in the Activity Bar. For **Codex**, open one trusted local folder and sign in with your local Codex CLI. For **Chat**, choose **Continue with ChatGPT** and review the [privacy notice](PRIVACY.md).
3. Type “Find out why queue jobs sometimes run twice after a worker restarts.” Open **Suggest High** to see the reasoning. Press Escape to close it or choose **Use High** to apply it to this draft.
4. To see the effort selector at all times, open **Effort Check** and choose **Manual** under **Effort selection**.

<img src="docs/effort-check.png" width="298" alt="ThinkDial explaining why an intermittent queue failure merits High effort">

## Preview compatibility

The preview targets desktop VS Code 1.90 or later on macOS with Apple silicon. We tested the sidebar and model discovery in VS Code 1.90.0 and 1.150.0 with Codex CLI 0.137.0. Windows, Linux and Intel Macs are unverified. Codex mode requires one local folder. Remote windows, multi-root workspaces and Restricted Mode cannot start the agent. Chat is available independently of workspace trust.

ThinkDial supports command and file approval prompts. Tasks requiring interactive tool input, MCP elicitation or additional permission requests may fail. Model availability depends on your CLI, provider and account.

## Models and privacy

### Apple Foundation Models

On an Apple silicon Mac with macOS 26 or later, enable Apple Intelligence and let the system model finish downloading. Open **Effort Check · Local** and select **Use Apple Foundation Models**. Type a draft and choose **Check draft**. Checks run on this Mac using the bundled helper. Apple Intelligence availability depends on your device, region and language.

Checks start on demand. **Automatically** checks drafts after a pause and saves that timing separately. Choose **Use local rules** to switch back or choose another provider. Long drafts and attachments can exceed the system model’s context window. You can shorten the input or send with the current effort.

### Ollama

1. Start [Ollama](https://ollama.com/) on this computer and install a local chat model that supports structured output. For a small starting point, run `ollama pull qwen3:4b` in a terminal.
2. Expand **Effort Check · Local**, select **Choose Ollama model…** and pick an installed model. If ChatGPT checks are active, choose **Use local rules** first.
3. Write a draft and select **Check draft**. Ollama starts **On demand**. Choose **Automatically** to check after typing pauses. ThinkDial remembers this timing separately. Use **Choose Ollama model…** to switch models or **Use local rules** to stop model checks.

The local model assesses drafts in both modes. Chat replies, brief generation and Codex tasks have separate model settings. A first check may take longer while the model loads. If a check fails, you can retry, switch models or send with your selected effort.

### Rules and ChatGPT

Local Effort Check uses rules on your device. It recognises tasks such as finding code, adding tests, investigating failures, planning migrations, rewriting text and weighing alternatives. For multi-step requests, it suggests the effort needed for the most demanding recognised step. It can ask for a missing goal or leave a draft unrated when the model lacks the suggested effort.

Use the **…** menu on the ThinkDial view or search the Command Palette for **ThinkDial** to open the privacy notice, sign out of ChatGPT or clear this workspace’s local conversations. The CLI manages its own sign-in and threads.

Codex mode uses the local CLI's existing sign-in. ThinkDial looks for the CLI bundled with the official Codex VS Code extension before checking standalone installations. Set **ThinkDial: Codex Path** to choose an executable explicitly. GPT-6.2 Sol requires a current CLI. ThinkDial reads the task model and available effort levels from the App Server and uses the workspace's Codex permissions and approval settings.

Choose **Codex task model** above the conversation to switch models between tasks. **Automatic** follows your Codex CLI configuration. ThinkDial remembers an explicit choice across workspaces independently of the Chat and Effort Check models. Switching keeps your draft and conversation, updates the available thinking efforts and clears earlier advice.

In **Chat**, connect your ChatGPT account to send messages and receive streamed replies. ThinkDial reuses the ChatGPT connection already saved for Effort Check. Follow-ups include completed Chat exchanges and the context attached to them.

To get model-based suggestions in either mode, expand **Effort Check · Local**, choose **Continue with ChatGPT** and authorise plan usage. With ChatGPT, Effort Check defaults to **On demand**. Select **Check draft** to assess your draft against the current mode, available effort levels and excerpts from up to four completed turns in the active conversation. You can choose **Automatically** to run after you pause typing. Choose **Use local rules** to stop remote assessments. Each new VS Code session starts with local rules and retains the ChatGPT connection for when you enable it again.

Applying a suggestion changes the effort for that draft. Choose **Manual** and select an effort directly to remember it across windows in the same VS Code profile. Chat has its own preference and Codex remembers one per task model. If a model cannot use the saved effort, it uses its default. The selector setting and check timing also follow your profile. Each new window starts with local checks.

Expand the activity summary under a Codex task to follow commands and affected files. Chat and Codex conversations are saved locally in the workspace. Use **Conversation history** to reopen one in the active mode. **New conversation** starts a fresh conversation and leaves the previous one in history. A reopened Chat includes its completed turns in follow-ups, and a reopened Codex conversation resumes the saved Codex thread. Earlier Chat preview entries are displayed as saved locally.

## Continue a partial Chat reply

If the latest Chat reply stops partway through, choose **Continue** below it. ChatGPT receives the original message, its attached context, completed history and the partial reply. The new request uses the current Chat model and selected effort. ThinkDial appends the result to the same reply and keeps your next draft intact.

Active replies can run beyond two minutes. Chat stops waiting after two minutes without a stream update. You can also choose **Stop** and continue later, before sending another message.

## Continue a conversation in the other mode

The **Chat | Codex** switch keeps the two histories independent. Use **Continue in Codex** or **Continue in Chat** below a reply to share context deliberately.

1. Review the destination and expand exchanges to read them locally. The most recent eight new exchanges are preselected. You can include earlier ones or deselect any you want to omit. The preview shows the character count and a rough token estimate. Large selections trigger a warning. You can still continue, though the model may reject a request that exceeds its context window.
2. Choose **Original messages** or write an **Editable brief**. To generate a brief, choose **ChatGPT**, **Ollama (local)** or **Apple Foundation Models (local)** on supported Macs. Select a model and its thinking effort where available. Local generation works without ChatGPT sign-in and never switches to ChatGPT automatically. Review the result before continuing. You can edit past the 6,000-character target.
3. Choose **Continue**. The context appears above your draft. You can inspect it, edit a brief or remove the attachment. ChatGPT Effort Check includes attached context and may run automatically if you enabled automatic checks.
4. Enter a request such as “Implement the agreed design” and select **Send**. The first successful reply links the conversations. Expand the context on a saved turn to see what was shared.

Use the **Linked to** menu to review incoming updates, share changes, open the linked conversation, inspect shared context or unlink. Sharing updates always requires your action. Each conversation has one counterpart. Unlinking stops tracking updates and preserves previously sent messages and context.

Unsent context is temporary. Switching modes independently or starting another conversation drops the pending attachment. If a turn fails or stops, choose **Review and retry with context** on that turn.

## Support

[Report an issue](https://github.com/ozyjay/ThinkDial/issues) with your OS, VS Code version, CLI version and steps to reproduce. Remove private content and credentials. See the [changelog](CHANGELOG.md) for release notes.

## Development

Use Node.js 24 and run `npm ci`, then `npm test`. Press **F5** to open the Extension Development Host. Run `npm run package` to build the preview VSIX.

For Apple support, build on macOS with Xcode 27. Run `npm run vscode:prepublish` before F5 to compile the Swift helper. Packaging on macOS runs this step automatically. Builds on other platforms omit Apple support.

For a new test release, update the changelog and run `npm run package:next`. It runs the tests, increments the patch version in both npm manifests and builds the VSIX without creating a Git commit or tag. If packaging fails after the bump, retry with `npm run package` to reuse that version.

See the [Effort Check UX](docs/effort-check.md) and [architecture notes](docs/architecture.md).

ThinkDial is available under the [Apache License 2.0](LICENSE).
