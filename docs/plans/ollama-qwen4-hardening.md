# Ollama Qwen4 hardening

## Goal

Keep private Guide requests local even when Web search is on. Make automatic Qwen4 routing predictable across conversation, research, coding and review. When a model or search fails, show what happened and how to continue without silently changing provider, effort or permissions.

## Milestones

- [x] M1 - Fix Guide routing in src/providers/local-routing.cjs. Add table-driven tests for the examples below, mixed intents and quoted instructions. Assert both the selected profile and whether the request permits public search.
- [x] M2 - Enforce search permission in src/conversations/chat-session.cjs and at dispatch. With mocked HTTP, assert zero SearXNG calls for denied cases, including revoked access and attachments. A valid public request with Web search on makes one lookup.
- [x] M3 - In test/ollama-chat.test.cjs, inspect both the isolated lookup prompt and the outgoing form. Seed history, attachments, workspace output and clock data with distinct markers. Prove none crosses the boundary. Reject malformed, multiple and overlong queries before dispatch.
- [x] M4 - Exercise missing tags, non-local models, missing tool support and unsupported effort after selection. Name the affected profile and recovery action. Assert no silent substitution or cloud retry. Verify manual Ollama selection still works.
- [x] M5 - Test empty, malformed, oversized and timed-out SearXNG responses. Distinguish no usable results from unavailable search. Show only validated, deduplicated links under Research. Never report a successful lookup when none ran.
- [x] M6 - Test cancellation during lookup and streaming, interrupted replies and exhausted tool rounds. Discard late output and references. At the round limit allow one tool-free answer, then stop. Confirm a fresh send succeeds without replaying the cancelled search.
- [x] M7 - Record the selected profile, search decision and outcome in Conatus logs. Test that prompts, queries, snippets and workspace content stay out of diagnostics. Align README.md, PRIVACY.md and docs/architecture.md with the verified behaviour.
- [x] M8 - Run npm test and the F5 checks below. Record the tested versions, observed routes, lookup counts and recovery results in Activity. Leave this milestone open if the live checks cannot run.

## Decisions and dependencies

Keep the four existing tags. Work uses Code. In Guide, task and explicit code reviews take precedence. An explicit public lookup can use Research. Otherwise use Code for debugging and coding, and Guide for ambiguous requests. A profile alone never authorises a lookup.

Use these regression cases with Web search on.

- “What is the current status of our migration?” → Guide, zero lookups.
- “Do not search the web. Debug this stack trace.” → Code, zero lookups.
- “Review this patch and look up the latest release.” → Review, zero lookups. Explain how to request research separately.
- “Search the web for the latest Ollama release.” → Research, one lookup with a valid tool call. Repeat with Web search off and expect zero lookups.

Only the current public request goes to the isolated query generator. SearXNG forwards generated terms to external engines. Isolation cannot guarantee removal of secrets typed into the request itself. Document this limitation. Use synthetic fixtures and stub both services in automated tests.

Start with test/chat-session.test.cjs and test/ollama-chat.test.cjs. Preserve existing limits and safeguards where tests already pass. Keep Effort Check independent. Only an explicit user action applies a suggestion, and Send uses the selected effort while a check is pending.

For live verification, use Run Conatus (F5) with all four profiles and local SearXNG. Exercise the cases above using public or synthetic data. Verify Work routing, cancel a lookup, retry with search disabled and confirm the next reply is clean. Simulate outages with test doubles to avoid changing the user's services.

## Next action

Plan complete

## Activity

Initial review at 0abd323 reproduced both the migration and debugging examples selecting Research. This establishes a routing defect. No outbound search was observed in the router-only check.

### Work · M1 - Fix Guide routing in src/providers/local-routing.cjs. Add table-driven tests for the examples below, mixed intents and quoted instructions. Assert both the selected profile and whether the request permits public search.

Added a conservative Guide routing decision and table-driven cases for explicit public requests, private context, opt-outs, mixed intents and quotes.

### Guide · M1 - Fix Guide routing in src/providers/local-routing.cjs. Add table-driven tests for the examples below, mixed intents and quoted instructions. Assert both the selected profile and whether the request permits public search.

The routing and Ollama chat suites passed 25 tests. The route exposes search permission separately from the profile.

### Work · M2 - Enforce search permission in src/conversations/chat-session.cjs and at dispatch. With mocked HTTP, assert zero SearXNG calls for denied cases, including revoked access and attachments. A valid public request with Web search on makes one lookup.

Bound each public lookup to an automatic Research turn with current Web search permission. Review notices explain how to request research separately.

### Guide · M2 - Enforce search permission in src/conversations/chat-session.cjs and at dispatch. With mocked HTTP, assert zero SearXNG calls for denied cases, including revoked access and attachments. A valid public request with Web search on makes one lookup.

Mocked HTTP recorded zero dispatches for private, opt-out, review, attachment, disabled and revoked cases, and one for the eligible request.

### Work · M3 - In test/ollama-chat.test.cjs, inspect both the isolated lookup prompt and the outgoing form. Seed history, attachments, workspace output and clock data with distinct markers. Prove none crosses the boundary. Reject malformed, multiple and overlong queries before dispatch.

Kept the lookup prompt and POST form isolated, and validated the generated call and query before dispatch.

### Guide · M3 - In test/ollama-chat.test.cjs, inspect both the isolated lookup prompt and the outgoing form. Seed history, attachments, workspace output and clock data with distinct markers. Prove none crosses the boundary. Reject malformed, multiple and overlong queries before dispatch.

The routing, Chat session and Ollama suites passed 42 tests. Synthetic history, attachment, workspace and clock markers stayed outside the lookup prompt and form. Type checking passed.

### Work · M4 - Exercise missing tags, non-local models, missing tool support and unsupported effort after selection. Name the affected profile and recovery action. Assert no silent substitution or cloud retry. Verify manual Ollama selection still works.

Added recovery messages that name the affected local tag. Guide and Work check the selected tag, effort and required tool support before dispatch.

### Guide · M4 - Exercise missing tags, non-local models, missing tool support and unsupported effort after selection. Name the affected profile and recovery action. Assert no silent substitution or cloud retry. Verify manual Ollama selection still works.

The Ollama and Codex suites passed 34 tests, with zero fallback requests when preflight failed. A fixed local model still replied using the selected effort. Type checking passed.

### Work · M5 - Test empty, malformed, oversized and timed-out SearXNG responses. Distinguish no usable results from unavailable search. Show only validated, deduplicated links under Research. Never report a successful lookup when none ran.

Distinguished rejected queries, empty results and unavailable search. Research renders validated links, with duplicate destinations removed.

### Guide · M5 - Test empty, malformed, oversized and timed-out SearXNG responses. Distinguish no usable results from unavailable search. Show only validated, deduplicated links under Research. Never report a successful lookup when none ran.

The Chat, Ollama and sidebar suites passed 39 tests and type checking passed. The checks covered empty, invalid, oversized, HTTP error and timed-out responses, with no links for failed or empty lookups.

### Work · M6 - Test cancellation during lookup and streaming, interrupted replies and exhausted tool rounds. Discard late output and references. At the round limit allow one tool-free answer, then stop. Confirm a fresh send succeeds without replaying the cancelled search.

Kept partial replies continuable, dropped late stream data and removed references from interrupted local attempts. The model gets one tool-free answer at the round limit.

### Guide · M6 - Test cancellation during lookup and streaming, interrupted replies and exhausted tool rounds. Discard late output and references. At the round limit allow one tool-free answer, then stop. Confirm a fresh send succeeds without replaying the cancelled search.

The Chat and Ollama suites passed 37 tests and type checking passed. Cancellation during lookup and streaming left no late evidence, and a fresh send with search off succeeded without another lookup.

### Work · M7 - Record the selected profile, search decision and outcome in Conatus logs. Test that prompts, queries, snippets and workspace content stay out of diagnostics. Align README.md, PRIVACY.md and docs/architecture.md with the verified behaviour.

Recorded local profile, public search decision, lookup count and outcome in Conatus logs. Updated the README, privacy notice and architecture notes.

### Guide · M7 - Record the selected profile, search decision and outcome in Conatus logs. Test that prompts, queries, snippets and workspace content stay out of diagnostics. Align README.md, PRIVACY.md and docs/architecture.md with the verified behaviour.

Tests checked allowed and denied lookup counts and verified that prompt, query, snippet, URL, workspace and server-error markers stayed out of diagnostics. The full check passed 390 tests and type checking.

### Work · M8 - Run npm test and the F5 checks below. Record the tested versions, observed routes, lookup counts and recovery results in Activity. Leave this milestone open if the live checks cannot run.

`npm test` passed all 390 tests on Node.js 24.15.0. The live service check used the Conatus Guide session and provider directly with Ollama 0.40.24 and SearXNG 2026.12.18+f1f69fe65. All four Qwen4 tags advertised completion, tools and Low, High and Extra High thinking efforts. Guide sent these requests at Low.

| Case | Profile | Lookup dispatches | Result |
| --- | --- | ---: | --- |
| Private migration status, Web search on | Guide | 0 | Completed |
| Debugging with explicit search opt-out | Code | 0 | Completed |
| Patch review with a lookup request | Review | 0 | Completed with the separate research notice |
| Explicit public lookup, Web search on | Research | 1 | Completed with six validated links |
| Same public request, Web search off | Research | 0 | Completed with the search-off notice |
| Cancel at lookup dispatch | Research | 1 | Interrupted with no reply or references |
| Fresh retry, Web search off | Research | 0 | Completed with no references from the cancelled turn |

Work resolved to the Code tag, whose local capability check passed. The live Work check used Conatus's Codex session with Codex CLI 0.178.0 and an empty temporary workspace. The App Server confirmed the local Ollama provider and `qwen4-code:64k`. The first check hit the smoke test's 60-second deadline during prompt processing. The retry with a longer harness deadline returned the expected `WORK_OK` response, with no tool activity. The automated Work test blocked dispatch when that tag lost tool support. Outage and malformed-response recovery ran with test doubles.

### Guide · M8 - Run npm test and the F5 checks below. Record the tested versions, observed routes, lookup counts and recovery results in Activity. Leave this milestone open if the live checks cannot run.

VS Code 1.151.0 launched the repository's Run Conatus (F5) configuration in an isolated profile. The renderer log confirmed that it loaded the repository's development extension, and the Extension Development Host log confirmed startup. The accessibility tool could only target a window in the primary VS Code instance, so the interactive checks ran against the same rebuilt bundle in a separate Extension Development Host opened for the empty test workspace.

At High effort, the Guide UI and Conatus logs reproduced the table's routes and lookup counts. Review showed the notice about requesting research separately. The successful lookup showed six Research links. Stop interrupted one turn before dispatch and another after one dispatch, with no new Research references on either stopped turn. The search-off retry completed with zero lookups and no references from the cancelled turn. In the same development host, Work selected `qwen4-code:64k` at the CLI's default effort, displayed `WORK_OK` and left the test workspace empty. The Conatus log recorded a completed dispatch using Codex CLI 0.178.0.

The final `npm run check` passed type checking and all 390 tests. The disposable test window was closed after revoking its workspace trust.
