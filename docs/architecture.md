# Technical direction

CodexEC is a desktop VS Code extension with a shared chat view for general conversation and workspace agent work. The proposed first slice covers one local workspace, a Chat/Codex switch, a new conversation, streamed replies, a thinking effort selector and the compact Effort Check interaction.

## VS Code and Codex

- Use a VS Code Webview View for the composer and conversation. Keep workspace access and the Codex process in the extension host. Use VS Code theme tokens and validate messages crossing the view boundary. [VS Code Webview API](https://code.visualstudio.com/api/extension-guides/webview)
- Start a local `codex app-server` process over stdio. Implement the initialisation handshake, thread and turn lifecycle, streamed events and cancellation against the CLI version in use. Handle approval requests according to the workspace's Codex settings. [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- Read the selected model's supported reasoning efforts and default effort from `model/list`. Send the user's selected effort with the turn. Handle the server's per-thread defaults deliberately so a suggestion cannot become a silent default for later drafts. [Codex App Server](https://learn.chatgpt.com/docs/app-server)

## Mode routing

The extension host routes each submitted turn according to the active mode when the user sends. **Codex** uses the App Server and the selected workspace. **Chat** uses a conversational backend, with repository tools disabled and only explicitly provided workspace context included. The Chat backend and sign-in are open decisions. The App Server's model list provides Codex effort options. Chat gets its effort choices from the backend and model selected for that mode.

## Draft assessment

Treat assessment as separate from a user-sent turn. Its inputs are the current draft, the active mode, any expressly attached context and the active model's allowed efforts. Its result is either a purpose, work summary, supported effort and short rationale, or a focused question when the purpose needs clarification. Incomplete drafts can produce no result.

Debounce assessment. Tie each result to the draft, mode and model that produced it, and discard results that arrive after any of them changes. A send action takes the committed selector value independently of assessment.

## Open decisions

- Whether switching modes continues the current conversation or starts a thread in the destination mode. If it starts a thread, decide what context the user can carry over.
- Which backend and sign-in flow support Chat mode, including whether it connects to existing ChatGPT conversations.
- How assessment runs, including local versus model-backed analysis and how to communicate any processing of unsent text.
- How to locate the Codex CLI and which versions and host environments the first release supports.
