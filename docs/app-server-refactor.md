# Conatus App Server refactor

**Decision accepted on 16 December 2026.** Codex mode uses direct App Server integration. The development VSIX implements runtime packaging and Chat access. Live release checks below remain required. The [architecture notes](architecture.md) describe the running extension.

## Decision

Keep Chat on the Responses API. In Codex mode, extend the existing Node client that speaks JSON-RPC directly to Codex App Server over stdio. This gives the extension host control over server-initiated approvals, streamed activity and turn cancellation.

Today [locateCodex](../src/extension.cjs) finds a configured binary, the official extension's binary or a standalone installation. [AppServer](../src/app-server.cjs) launches `codex app-server --listen stdio://`. [CodexSession](../src/codex-session.cjs) already drives threads, turns, streaming and interruption. The executable hosts the server. Changing who supplies it and how Conatus calls it are independent decisions.

Use protocol types generated from the supported Codex runtime to check request and event shapes. The extension host owns the connection and must handle protocol changes when upgrading the runtime. [App Server protocol](https://learn.chatgpt.com/docs/app-server)

## User experience

Keep **Chat | Codex** in the header. Keep the selected model, Effort Check and Send compact. Add one Chat access menu with a visible current value.

| Chat access | What a submitted message can do |
| --- | --- |
| Chat only (default) | Discuss, draft and reason over supplied context. |
| Read | Search the web when available and inspect files in the trusted workspace. Show citations and file references. |
| Act | Offer a specific workspace task with a preview of the folder, instructions, context, Codex model and effort. **Run in Codex** starts it inline. |

For example, ask “Why do queue jobs sometimes run twice?” in Read. Chat can inspect the retry path and cite the relevant file. Follow up with “Fix that and test it” in Act. Review the task, run it and see progress, approvals, changed files and the test outcome in the same conversation. **Open in Codex** opens the associated task for further work. A direct Codex turn starts in the existing Codex view as usual.

Keep access scoped to the current Chat conversation, defaulting to Chat only on reopen. Show unavailable actions with a reason. Switching modes by itself carries no context. An inline task uses the existing handover preview and a new linked Codex thread by default. If a link exists, offer its destination explicitly before sending. Record the task reference and a concise result in Chat. Keep raw tool output and approvals in the task history. Show what will enter the next Chat request.

## Implementation and release sequence

1. **Prove runtime feasibility.** Prove packaging on the current Apple silicon target. Pin the official runtime version, verify redistribution terms and artefact integrity, and test executable permissions and signing in an installed VSIX. Honour an explicit `conatus.codexPath` override, check compatibility at startup and expose the resolved version and path in diagnostics. Retain the current discovery path during rollout. A missing runtime should leave Chat usable. Keep Codex account and workspace policy under the runtime's control.
2. **Type the existing integration.** Generate bindings with `codex app-server generate-ts --out <directory>` from the pinned build. Start with checked JSDoc imports in the CommonJS host. Keep framing, handshake, request IDs, process exit and pending-request cleanup in AppServer. Move method names and payload construction behind typed client methods. Keep thread identity, retries, history and turn state in CodexSession. Verify the existing protocol calls before adding new ones. Treat experimental capabilities as version-dependent.
3. **Ship the runtime.** Prefer the explicit override, then the official extension, Conatus bundle and standalone CLI. Validate the installed VSIX with an isolated profile and the local provider in `scripts/smoke.cjs`. Verify browser login independently before release.
4. **Complete interactive requests.** Extend the two existing approval handlers to cover supported permission requests, tool questions and MCP forms or URL prompts. Validate the active thread, turn and request before responding. Use VS Code prompts, honour policy and cancel pending prompts on Stop or disconnect. Show search and MCP activity with a clear failure state for unsupported requests. Discover configured tools and authentication status before offering them.
5. **Enable Read in Chat.** Add search and explicitly scoped file-read functions to the reply path only. Enforce access in the extension host, resolve real paths within the trusted root, bound returned excerpts and show which content is shared. Keep web access separately controllable. Handle streamed tool events, citations and function results. Rebuild required input for stateless continuation. Web search depends on account and model policy. Hosted connectors are unavailable through the current Chat sign-in route. [Sign-in tool support](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
6. **Add inline Act.** Reuse the handover and CodexSession paths, including their normal workspace approvals. Bind the preview to the source conversation revision, selected context, destination and model. If Codex is busy, show the active task and keep the proposed action pending. Record a stable task reference before dispatch. Reconcile interrupted submissions against thread history before offering a retry. Chat's **Continue** resumes prose only. Stop interrupts the owning turn and reports any changes already made.

## Effort Check

Use the existing shared rubric. Include mode, access and available capabilities in assessment. A draft assessment can explain what would be required, but only an explicit send or task confirmation starts work. Reassess when access, model, context or destination changes. Apply advice only to the intended model. A Chat recommendation must be rechecked against the Codex model for an inline task. Keep Luna at Low as the proposed ChatGPT checker default, with the existing local provider choices. Keep assessment and brief generation free of execution tools.

## Release checks

- **Automated** — exercise captured protocol fixtures for start, resume, interruption, late approvals, process exit and unknown requests. Confirm old saved histories load. Simulate double submission, cancellation during a prompt, stale advice and a failed Chat summary after a successful edit. Each confirmed action executes at most once.
- **Live VS Code** — install on a clean supported machine without a separate CLI. Check sign-in, model discovery, a trusted workspace task, a denied action, Stop and resume. Confirm Chat only works without a workspace, Read blocks writes and symlink escapes, and a narrow sidebar supports keyboard access.
- **Live account** — verify a cited search and an authenticated MCP interaction where available. Check that an unavailable tool has a clear explanation. Update the privacy notice and user guide before enabling new data flows.

The first release after milestones 1–3 is an installed VSIX that runs the existing Codex workflow through the typed client using its own runtime. Shipping the runtime increases package size and makes Conatus responsible for runtime updates. Verify packaging before depending on it for the Chat changes.
