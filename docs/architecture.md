# Technical direction

CodexEC is a desktop VS Code extension with a shared chat view for general conversation and workspace agent work. The proposed first slice covers one local workspace, a Chat/Codex switch, a new conversation, streamed replies, a thinking effort selector and the compact Effort Check interaction.

## VS Code and Codex

- Use a VS Code Webview View for the composer and conversation. Keep workspace access and the Codex process in the extension host. Use VS Code theme tokens and validate messages crossing the view boundary. [VS Code Webview API](https://code.visualstudio.com/api/extension-guides/webview)
- Codex mode starts a local `codex app-server` process over stdio for one trusted local folder. The extension host handles initialisation, thread and turn lifecycle, streamed text, cancellation and native prompts for command and file approvals. The CLI loads its existing account and workspace policy. [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- Read the effective configuration with `config/read` and the model's capabilities with `model/list`. For a recognised OpenAI model missing from the catalogue, use its documented effort options within the App Server protocol's supported values. For other models without effort options, use Codex's default effort. Send the selected effort explicitly when options are available because the server retains it as a thread default. In the composer, an applied suggestion lasts for the current draft and a manual selection sets the preference. [Codex App Server](https://learn.chatgpt.com/docs/app-server), [OpenAI reasoning effort](https://developers.openai.com/api/docs/guides/deployment-checklist#set-up-reasoningeffort)

## Mode routing

**Codex** sends submitted tasks to the App Server from the extension host. **Chat** streams replies through the Responses API using the saved Sign in with ChatGPT connection. Chat sends the submitted message and visible history from completed turns in the current Chat conversation. The request has no tools and uses `store: false`. The Chat reply model picker uses the connected account's catalogue and defaults to its first listed model. Chat offers documented effort options for recognised models. Other models use their default effort. [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)

## Conversation history

Chat and Codex conversations are saved in VS Code workspace state with separate histories and active conversations. A saved Chat conversation restores its completed turns for follow-ups. A saved Codex conversation retains the App Server thread ID and resumes it before submitting a follow-up. [Codex App Server](https://learn.chatgpt.com/docs/app-server)

## Draft assessment

Treat assessment as separate from a user-sent turn. Its inputs are the current draft, the active mode, any expressly attached context and the active model's allowed efforts. For model-based assessment, the extension host also supplies up to four completed user and assistant exchanges from that mode's current conversation. Each message excerpt is capped at 1,000 characters. Its result is either a purpose, work summary, supported effort and short rationale, or a focused question when the purpose needs clarification. Incomplete drafts can produce no result.

Debounce automatic assessment. On-demand assessment runs when the user presses **Check draft**. Tie each result to the draft, mode, model, trigger and completed history that produced it. Streaming updates leave that history snapshot intact until the turn completes. A send action takes the committed selector value independently of assessment.

Local rules run by default. In each extension host, the user can enable ChatGPT assessment through Sign in with ChatGPT. CodexEC saves the OAuth connection in VS Code SecretStorage. The extension host lists models for that account and uses the Responses API for contextual draft assessment. Assessments have no tools and use `store: false`. [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source)

## Open decisions

- Whether switching modes continues the current conversation or starts a thread in the destination mode. If it starts a thread, decide what context the user can carry over.
- How to locate the Codex CLI and which versions and host environments the first release supports.
