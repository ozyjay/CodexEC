# Technical direction

Conatus is a desktop VS Code extension with a shared chat view for general conversation and workspace agent work. The proposed first slice covers one local workspace, a Chat/Codex switch, a new conversation, streamed replies, a thinking effort selector and the compact Effort Check interaction.

Codex mode uses a direct JSON-RPC connection from the Node extension host to the local Codex App Server over stdio. Chat uses the Responses API. See the [integration decision and refactor plan](app-server-refactor.md) for the rationale and proposed changes to runtime packaging and Chat access.

## VS Code and Codex

- Use a VS Code Webview View for the composer and conversation. Keep workspace access and the Codex process in the extension host. Use VS Code theme tokens and validate messages crossing the view boundary. [VS Code Webview API](https://code.visualstudio.com/api/extension-guides/webview)
- Codex mode starts a local `codex app-server` process over stdio for one trusted local folder. The extension host handles initialisation, thread and turn lifecycle, streamed text, cancellation and native prompts for command and file approvals. The CLI loads its existing account and workspace policy. [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- Read the effective configuration with `config/read` and the model's capabilities with `model/list`. With a ChatGPT account, an unlisted configured model falls back to the visible catalogue default or the first visible model. Show the fallback in the Codex status and use its effort options for both checking and sending. Recheck the catalogue before dispatching a fallback. Stop if the selection or supported effort changes. Exclude models rejected by the account for the connection and never replay a task automatically. API key connections and custom providers can use an explicitly configured model outside the catalogue. Send the effective model and selected effort on each turn because the server retains these settings for the thread. [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- Store the Codex task model preference separately in VS Code global state under `codex.model`. An empty string selects Automatic. Validate explicit choices against visible `model/list` entries using their `model` values. If a saved choice disappears, retain it and use Automatic until the choice returns or the user changes it. Reject stale submissions whose model differs from the active session.

### Runtime and protocol

The slim package excludes the Codex runtime. RuntimeResolver honours an explicit machine override exclusively. Only an explicit override allows prereleases. Automatic selection checks stable standalone installations, the stable CLI from the official Codex extension and the verified cache in order. Each candidate must report a version and complete initialisation, configuration and catalogue discovery. The runtime manages account login. AppServer owns stdio, CodexClient constructs checked requests, CodexSession owns the only execution slot, and RequestCoordinator serialises cancellable interactions. The extension does not switch processes during a task.

The official extension supplies an executable. Conatus still owns its App Server connection. The generated types check request construction during development. CodexClient validates the response and event fields it consumes at runtime.

Run `npm run protocol:generate` on Apple silicon to rebuild `protocol/codex.d.ts` from the pinned CLI. The generator follows the client’s type imports and retains separate namespaces for different protocol versions. The declaration file stays out of the VSIX. Review and commit the generated changes with the runtime pin. Run `npm run check` on every change. The package check rejects runtime files and a VSIX over 5 MiB. The developer protocol generator and optional installer share the archive pin.

If discovery fails on Apple silicon macOS, the extension offers a cancellable download of Codex 0.137.0. The installer checks the pinned archive length and SHA-512 before extraction, then verifies individual file hashes, executable permissions, macOS signatures and CLI version in a staging directory. The cache lives under the extension global storage directory in runtimes, keyed by version and target. Reuse verifies files and signatures before starting the server. Other platforms require an existing installation.

## Mode routing

**Codex** sends submitted tasks to the App Server from the extension host. **Chat** streams replies through the Responses API using the saved Sign in with ChatGPT connection. Chat sends the submitted message and visible history from completed turns in the current Chat conversation. New Chat and Guided replies can use a parameterless local clock function at any Chat access level. The host reads the clock when the model calls the function and returns one snapshot of the local time, UTC time and time zone per reply. Assessment, brief and prose continuation requests have no tools. Chat uses `store: false`. The Chat reply model picker uses the connected account's catalogue and defaults to its first listed model. Chat offers documented effort options for recognised models. Other models use their default effort. [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)

Chat resets its two-minute inactivity timer on each response event. Effort Check and handover briefs retain fixed deadlines. **Continue** starts a fresh request with completed history, the original message and attachment, the partial assistant reply and a continuation instruction. The host validates the latest attempt, model and effort. Only the combined reply enters completed history. The next draft and pending handover stay separate.

### Chat research and delegation

Chat and Guided share independent web and file permissions in workspace state. Web defaults on. File reads require a matching trusted folder and explicit consent. The host delegates public web searches to a separate request containing only the generated query. The host limits research excerpts to 16 KiB, cumulative research results to 128 KiB, directory or search results to 50 and tool use to eight rounds. File reads require regular UTF-8 files of at most 1 MiB. Results and encrypted reasoning remain in the active stateless continuation only. Chat retains references and final prose.

TaskCoordinator binds each inline task to a reviewed handover selection and one CodexSession. It persists a workspace journal before dispatch, records the thread before turn submission and supplies a unique client message ID. After a disconnect, it matches the turn ID or the user message client ID in thread history. On restart, a dispatch interrupted before the thread checkpoint releases the proposal for manual review. Ambiguous results and incomplete history remain unknown. Recovery writes the reconstructed exchange before publishing it. It advances a link only if both endpoints still match the dispatch snapshot. Older journal entries without snapshots leave links unchanged. Refreshing the card reconciles history or derives a fresh local summary without executing a task. Summaries enter Chat history separately from raw Codex output.

## Conversation history

Chat and Codex conversations are saved in VS Code workspace state with separate histories and active conversations. A saved Chat conversation restores its completed turns for follow-ups. A saved Codex conversation retains the App Server thread ID and resumes it before submitting a follow-up. [Codex App Server](https://learn.chatgpt.com/docs/app-server)

## Linked conversations

The mode switch returns to the destination mode's active history without transferring messages. Explicit handover uses a workspace-scoped link between stable Chat and Codex record IDs. Each link stores independent positions in the two append-only histories. The position advances past the highest selected exchange on successful completion. Earlier exchanges remain selectable. Existing archives require no migration.

The extension host assembles previews from completed user and assistant text. A selection token and conversation revisions bind an attachment to the reviewed histories. The webview submits an attachment ID. The host validates it and includes the approved snapshot as labelled reference material in the next turn. The original draft remains separate. Chat reconstructs the attachment from the saved turn, while Codex resumes its thread. Further handovers exclude the attachment field and tool activity.

Brief generation uses an explicit provider and a three-minute deadline. The host validates the model and effort against the ChatGPT account catalogue or the local models discovered for that preview. Ollama rechecks locality and [thinking controls](https://docs.ollama.com/capabilities/thinking) before receiving the transcript. Apple uses the bundled helper in plain text mode. Local generation has no cloud fallback. The destination and subsequent Effort Check requests retain their own routing.

Link creation and replacement take effect after completion. Rejected submissions retain pending context. Failed or interrupted entries keep a reviewable snapshot for retry. Unlinking deletes only the relationship. Linking never schedules background model calls.

## Draft assessment

On Apple silicon with macOS 26 or later, the extension can launch a bundled Swift helper from the extension directory. The helper checks system model availability and uses a fresh Foundation Models session with guided generation. The host passes inputs through stdin, validates the result against the target model and terminates the process on cancellation. Apple checks have their own timing preference and use local classification hints.

Ollama is an opt-in assessment provider. The extension host lists local models over loopback, checks the selected tag before each request and uses structured chat output. Both model providers use the same instructions and validate recommendations against the target model. Requests carry the selected Ollama model so a stale check cannot cross providers. Provider errors leave Send available.

Treat assessment as separate from a user-sent turn. Its inputs are the current draft, the active mode, any expressly attached context and the active model's allowed efforts. For model-based assessment, the extension host also supplies up to four completed user and assistant exchanges from that mode's current conversation. Each message excerpt is capped at 1,000 characters. Its result is either a purpose, work summary, supported effort and short rationale, or a focused question when the purpose needs clarification. Incomplete drafts can produce no result.

Debounce automatic assessment. On-demand assessment runs when the user presses **Check draft**. Tie each result to the draft, mode, model, trigger and completed history that produced it. Streaming updates leave that history snapshot intact until the turn completes. A send action takes the committed selector value independently of assessment.

Local rules run by default. In each extension host, the user can enable ChatGPT assessment through Sign in with ChatGPT. Conatus saves the OAuth connection in VS Code SecretStorage. The extension host lists models for that account and uses the Responses API for contextual draft assessment. Assessments have no tools and use `store: false`. [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source)

### Checker model and recommendation rubric

The automatic ChatGPT checker prefers **GPT-6 Luna** (`gpt-6-luna`) at **Low** reasoning effort when Luna is available in the connected account. Keep the checker setting independent of the recommended effort for the Chat reply or Codex task. Otherwise, prefer an available mini model and fall back to the first catalogue entry. [OpenAI model catalogue](https://developers.openai.com/api/docs/models)

Use one shared rubric across Chat and Codex and across target models. Assess the intended outcome and the work involved, then choose the lowest supported effort that fits. Use lower effort for narrow, well-specified work. Move up as the work calls for deeper investigation, more trade-offs, or more extensive verification. If an unresolved decision would materially change the work, ask one focused question.

Pass the active target model's supported levels to assessment and validate the result against the same set before showing it. In Codex mode, read `supportedReasoningEfforts` from `model/list` when available. In Chat mode, use the reply model's capability metadata or documented efforts. If no supported levels are known, show no effort recommendation. A target model change invalidates earlier advice. [Codex App Server](https://learn.chatgpt.com/docs/app-server#models)

## Preview support

The preview targets desktop VS Code 1.90 onwards on Apple silicon macOS. The tested CLI baseline is 0.137.0. The client supports command and file approvals, permission requests, tool questions and turn-correlated MCP forms and HTTPS URLs. Unknown server methods receive a method unavailable error.

Conatus asks users to review data sharing before connecting to ChatGPT, including when upgrading from a build with an existing session. Sign-out stops active ChatGPT requests and revokes the refresh token under the same lock used for renewal. The account registration and installation ID are retained. Clearing local history removes both workspace archives, their links and pending context independently of sign-out and CLI thread storage.

## Unified timeline and routing

Auto is a webview preference whose execution mode is Chat. The access controls remain authoritative. Suggestions leave both permissions unchanged. The only submission destinations are Chat and Codex. A task preview operates on its own composer and validated model and effort.

The Chat timeline projects saved turns and task journal records, joined by the originating conversation and turn ID. New turns have UUIDs. Older entries acquire stable IDs from the conversation and original position on restore. Existing journal entries fall back to their stored index. Each approved proposal has one task ID, also used as its client message ID. The task journal owns the return policy and result. No additional transcript is stored for the timeline.

Task recovery reads the recorded thread and accepts a unique match only. Concurrent refreshes share a reconciliation pass. Terminal results are idempotent. Chat builds history from completed exchanges and includes at most one disclosed summary per task. A result excluded before launch remains local unless the user explicitly reviews and attaches a separate exchange. Reading details never initiates a handover.

Structured briefs use the same editable attachment as free-form briefs. Only the selected exchanges are numbered for generation and fidelity review. The latter receives the current brief as well. Provider, selection and draft changes invalidate pending results. Neither operation triggers Send.

## Local usage and quality

The metrics service receives numeric usage, identifiers and classifications. Responses usage is aggregated over completed rounds. Codex cumulative thread totals are differenced within a continuously observed thread. A new thread starts at zero. Restoring an existing thread discards the baseline until a new total is observed. Missing or decreasing counters give unavailable usage. Cached input and reasoning output are subsets and are never added to the reported total.

Explicit links, task origins and continuation IDs group workflow requests. Overlap is counted once using the earliest start and latest finish. A recovered task indicates that only the time to disconnect was measured. Acceptance is developer-rated. A linked correction adds a local advisory factor and can move the recommendation up one supported level towards High. Neither access errors nor command exit codes change recommendations independently.

See [Product evaluation](product-evaluation.md) for the reproducible comparison and outstanding live checks.
