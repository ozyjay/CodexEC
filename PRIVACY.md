# Conatus privacy notice

Conatus runs in desktop VS Code. It has no publisher-operated backend or analytics. OpenAI processes requests sent to its services under its [privacy policy](https://openai.com/policies/privacy-policy/).

## What leaves your device

**Apple Foundation Models** runs on this Mac. A bundled Swift helper receives the draft, local rule guidance, mode, available efforts, approved attachment and excerpts from up to four completed exchanges over a local pipe. It uses a new on-device session per check. Automatic checks include unsent text. Conatus does not forward failed checks to another provider.

**Ollama** is optional. Choosing it queries the local service at `127.0.0.1:11434`. Checks send that service the draft, mode, available efforts, approved attachment and excerpts from up to four completed exchanges in the current mode. Automatic checks include unsent drafts. Conatus filters out cloud models and disables HTTP redirects. Your Ollama installation controls local processing and retention.

- **Sign-in** opens OpenAI in your browser and uses a stable random installation identifier. Conatus uses your account identifier, email, permission grants and tokens to identify the connection, refresh it and list available models.
- **Chat** sends your message, completed exchanges in this Chat and their attached context to OpenAI. Choosing **Continue** also sends the partial reply and its original message and context. Generating a handover brief sends the selected text.
- **Read and Act** let you enable web search and workspace files independently. Web queries can reflect conversation context. Workspace tools send directory entries, search matches and text excerpts to OpenAI. Hidden files, common credential names and symlinks are excluded. Ordinary source files can still contain secrets. Enable file access only for content you can share. With both permissions enabled, a separate web request sends a model-generated query. The query can include information from workspace context.
- **Act** sends your reviewed instructions and selected context to the Codex provider when you confirm. Tool answers and approvals go through the runtime. MCP servers may receive form answers or open an external authentication page. The task card shows the result summary, including possible file names, shared with OpenAI in future Chat requests.
- **Effort Check** starts locally. Enabling ChatGPT checks sends your draft, mode, Chat access choices when applicable, available efforts, attached context and up to four recent completed exchanges, limited to 1,000 characters per message. On demand waits for **Check draft**. **Automatically** sends after pauses in typing, including unsent text. Choose **Use local rules** to stop remote checks.
- Chat, briefs and remote checks use your ChatGPT plan and request `store: false`. [Manage usage](https://chatgpt.com/settings/usage) in ChatGPT.
- **Codex** runs the local Codex CLI with its own sign-in, provider and permissions. Submitted tasks may share repository content and command output with that provider. Review the CLI configuration for its data handling and thread retention.

## Local storage and controls

VS Code SecretStorage holds your ChatGPT registration and credentials. **Conatus: Sign Out of ChatGPT** stops ChatGPT work, attempts to revoke the renewable session and removes local access, refresh and identity tokens. The installation ID and account registration remain for reconnecting. You can also disconnect the app in ChatGPT settings.

VS Code workspace state keeps conversation text, attachments, references, links, thread identifiers, task activity and a task journal until you clear it. Raw research results are transient. Saved replies can quote retrieved material, which can then enter follow-ups, checks or handovers. Access resets to Chat only when you reopen a conversation. **Conatus: Clear Workspace Conversation History** deletes both local histories, links and the task journal. Your current draft, separate CLI threads and data already shared with providers have independent lifetimes. VS Code can restore your draft and composer choices. Model preferences and sign-in notice choices persist across workspaces.

Codex diagnostics can include executable paths, startup errors, MCP tool names and authentication status. The Conatus output channel records diagnostic timing, IDs, modes, counts and outcomes. Chat diagnostics include permission changes, workspace availability, enabled tools and tool activity. Failures can include an HTTP status, stream event, recognised error code, request field or incomplete response reason. They omit raw error messages, drafts, replies, workspace paths, queries and tool contents. When [reporting an issue](https://github.com/ozyjay/Conatus/issues), omit credentials, personal information and private project content.
