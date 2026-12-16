# Conatus — Product direction proposal

| Item | Details |
| --- | --- |
| Status | Accepted for implementation and evaluation |
| Decision | All four initiatives committed |
| Priority | Timeline, handover, assessment, Auto and reporting |
| Scope | Future product development |

Related documentation: [Effort Check UX](effort-check.md) · [Technical direction](architecture.md)

## 1. Background

A developer can already discuss a change in Chat, use **Act** to prepare a reviewed Codex task and keep chatting while it runs. Today, Chat uses the Responses API and Codex uses the Codex App Server. Each maintains its own history and permissions. See [Chat research and delegation](architecture.md#chat-research-and-delegation).

The proposed direction is **one conversation with two engines** (architecture Option B). A developer should be able to discuss a change, review the implementation plan, follow the work and ask about the result in one place. The timeline can show more than either engine receives.

Four initiatives support that experience. **Proposal B** covers selective handovers, one part of the wider architecture.

| Initiative | What the developer can do |
| --- | --- |
| D — Unified conversation | Follow a task from discussion through verification in one timeline. |
| A — Effort Check | Understand the work involved and choose a suitable reasoning effort. |
| B — Selective handovers | Review what passes between Chat and Codex. |
| C — Transparent metrics | Evaluate quality, time and resource use across the whole workflow. |

These are proposals for evaluation. The current [composer and mode controls](effort-check.md#conversation-modes) remain the baseline.

## 2. Objectives and proposed experience

| Objective | Intended outcome |
| --- | --- |
| Continuity | Developers can follow work across engines and identify what each can see and do. |
| Reasoning quality | Developers can make informed decisions about reasoning effort. |
| Context quality | AI requests receive relevant information without unnecessary conversation history. |
| Measurable value | Developers can understand whether Conatus improves their workflow. |

The overarching objective is to help developers achieve reliable results without unnecessary reasoning, context or resource consumption.

### Proposal D — Unified conversation

Prototype the existing **Act** workflow in a shared timeline first. Keep direct Chat and Codex access available. This lets us evaluate continuity before introducing suggestions about which engine to use.

#### Example workflow

1. In Chat, the developer compares two authentication approaches and chooses the second.
2. With **Act** selected, they send “Implement the second approach” to Chat. Conatus offers a task card in the conversation.
3. The developer reviews the destination, workspace, instructions, selected context, model, effort and what will return to Chat. They can edit the brief or use the original messages.
4. **Run in Codex** starts the reviewed task under Codex permissions. The card shows progress, requests for approval and **Stop task**. Chat remains available.
5. The card shows changes, verification and outstanding issues. The developer asks “Why did you change the session handler?” in Chat. If the returned summary lacks the rationale, offer to review the relevant Codex exchange before sharing more.

Illustrative card in a narrow sidebar:

~~~text
Codex task · Awaiting review
Refactor authentication
Workspace · Conatus
8 messages → editable brief
Effort · High
Returns · Summary to Chat

[Review task]  [Dismiss]
~~~

Dismissal leaves the draft available. The review shows the actual material to be sent and any existing destination thread. Running is a separate action.

#### What each component owns

| Component | Responsibility |
| --- | --- |
| Timeline | Show Chat turns and linked task cards in order. Label the engine, task state and information included in future Chat replies. Keep full Codex details available on demand. |
| Chat and Codex sessions | Retain their own histories, models, effort settings and access controls. Build requests from the active session and approved context only. |
| Handover preview | Bind the reviewed content to its source and destination. Require fresh review if the selection or destination changes. |
| TaskCoordinator | Associate a card with the originating conversation and the specific Codex task. Restore status from the existing journal and thread, even if the active conversation has changed. |
| Extension host | Validate the destination, permissions and supported effort at submission. Keep Chat research permissions separate from Codex approvals. |

The main trade-off is that developers may assume everything visible is shared. Show **Included in Chat** on the returned summary and **Codex only** on details that stay in the thread. Opening details, changing the active conversation or switching engines must never copy history.

#### Proposed interaction preferences

Evaluate a compact **Auto / Chat / Codex** picker after the timeline prototype. Keep the destination visible before sending.

| Preference | Behaviour |
| --- | --- |
| Auto | Send to Chat with the chosen Chat access. Suggest a reviewed Codex task when appropriate. If assessment is unavailable, Send still goes to Chat. |
| Chat | Continue in Chat using the existing access controls. The developer can deliberately request a handover. |
| Codex | Send directly to the selected Codex thread under its own permissions. Show the thread and workspace before submission. |

Auto would advise on the next action. Only the developer can change the destination or start a proposed task. Keep the collapsed Effort Check control in one toolbar slot, with explanations, context estimates and metrics behind disclosures.

#### Interruption and recovery

Stopping a Chat reply leaves the Codex task running. **Stop task** requests interruption of that task and shows the confirmed outcome when available. If the connection drops after submission, keep the card marked **Outcome unknown** until the host can reconcile it. **Refresh result** checks the original thread without resubmitting work. Reopening VS Code must restore the association without duplicating a task or its return summary.

## 3. Proposal A — Demonstrably effective Effort Check

### Problem

A reasoning effort recommendation is only valuable if users can understand it, trust it and benefit from it.

Offering multiple assessment providers is useful, but the availability of those providers does not independently establish the quality of their recommendations.

### Proposed direction

Develop Effort Check into an explainable, measurable recommendation system.

Assess three questions separately, even when a single check can answer all three.

| Question | Example for “Investigate this intermittent failure” |
| --- | --- |
| Purpose — what outcome is wanted? | Identify the conditions that trigger the failure. |
| Interaction — what would help? | Inspect the relevant code and test evidence. |
| Effort — how much reasoning is warranted? | Consider High if supported, because the investigation may span several components. |

Interaction advice can suggest **Discuss**, **Inspect** or **Execute**. If the draft says “Improve this” and the intended change is unclear, ask one focused question and defer the effort suggestion. A precise spelling correction may warrant Execute with Low effort. Execution alone does not imply complex reasoning.

Use the [shared effort rubric](architecture.md#checker-model-and-recommendation-rubric). A Codex task preview assesses the reviewed instructions against the task model’s supported levels, independently of the Chat draft. Applying a task suggestion changes only the task effort.

### 3.1 Assessment benchmarking

Create a reproducible collection of representative development and conversational tasks covering:

- Simple questions and explanations.
- Documentation changes.
- Straightforward implementation.
- Unit and integration testing.
- Debugging and fault investigation.
- Refactoring.
- Architectural decisions.
- Multi-step implementation.
- Ambiguous or incomplete requests.
- Short follow-up requests with existing context.

Compare the available assessment providers:

- Local rules.
- Apple Foundation Models.
- Ollama.
- ChatGPT.

Compare their recommendations against suitable baselines, including model defaults and fixed reasoning effort levels.

Distinguish agreement with an expected recommendation from the actual quality of the resulting work.

### 3.2 Explainable recommendations

Build upon the existing purpose, work summary and recommendation rationale.

Consider presenting the significant factors contributing to a recommendation more explicitly.

Illustrative example:

~~~text
Effort Check — High

Current effort: Medium

Why High?
• Multiple dependent changes
• Investigation across several modules
• Regression testing required

Assessed locally using Apple Foundation Models

[Use High]  [Keep Medium]
~~~

Explanations should describe observable characteristics of the task rather than speculate about a model's internal reasoning.

### 3.3 Outcome-aware assessment

Investigate whether previous task outcomes could improve subsequent recommendations.

Potential signals include:

- Repeated unsuccessful implementation attempts.
- Failed verification.
- User corrections.
- Unexpectedly large implementation scope.
- Unresolved problems from previous requests.

Distinguish genuine task complexity from unrelated failures such as authentication problems, unavailable services or environment configuration.

Outcome-aware assessment should remain advisory and must not automatically increase the selected effort.

### 3.4 Success criteria

- Recommendations consistently use supported effort levels.
- Recommendations are understandable and actionable.
- Material ambiguity results in appropriate clarification.
- Assessment quality can be compared across providers.
- Lower recommendations do not produce unacceptable reductions in task quality.
- Assessment overhead is understood and measurable.
- Users remain in control of the selected reasoning effort.

### Design constraints

Preserve the existing Effort Check principles:

- Assessment remains independent of sending.
- Applying a recommendation requires deliberate user action.
- Pending or failed assessments never prevent sending.
- Changes to the draft, mode, model or relevant context invalidate previous advice.
- Changing access, destination or reviewed context invalidates pending advice. Late results cannot overwrite newer choices.
- Assessment cannot invoke tools, grant access, route a request or start a task.
- Assessment must not introduce unexpected data sharing.

Related specification: [Effort Check UX](effort-check.md).

## 4. Proposal B — Exceptional selective context handovers

### Problem

An exploratory conversation is not necessarily an effective implementation prompt.

Conversations frequently contain:

- Rejected approaches.
- Superseded decisions.
- Incorrect initial assumptions.
- Unrelated discussion.
- Repeated explanations.
- Relevant constraints distributed across multiple messages.

Transferring an entire conversation can introduce unnecessary context. Conversely, an overly aggressive summary can remove information essential to a successful implementation.

### Proposed direction

Develop handover into a first-class Conatus capability alongside Effort Check, building on the existing selection, preview and editable brief functionality.

### 4.1 Structured implementation briefs

Investigate optional templates for common handover scenarios.

A development brief might contain:

- Objective
- Background
- Agreed decisions
- Relevant files
- Implementation requirements
- Constraints
- Acceptance criteria
- Testing requirements
- Explicitly out-of-scope changes
- Unresolved questions

Sections should be included only where useful. Simple handovers should remain simple.

### 4.2 Context visibility

Build upon the existing character counts and estimated token counts to help users understand what they are transferring.

Illustrative example:

~~~text
Handover to Codex
──────────────────────────────
Available messages          46
Selected messages           12

Selected context        ~18,420 tokens
Prepared brief           ~2,160 tokens

Estimated reduction            88%

[Review selection]
[Edit brief]
[Attach brief]
~~~

Token estimates should remain clearly identified as estimates.

A reduction in context size must not be presented as proof of equivalent cost savings or improved results.

### 4.3 Handover fidelity

Investigate ways to assess whether a generated brief preserves the information required to complete the task.

Consider checking for:

- Missing requirements.
- Omitted constraints.
- Incorrectly represented decisions.
- Reintroduction of rejected alternatives.
- Invented requirements.
- Unresolved questions presented as settled decisions.
- Important references lost during summarisation.

Where practical, allow users to trace important brief content back to selected source messages.

### 4.4 Return handovers

Build on the existing local task summary. Before launch, disclose that a summary will enter the originating Chat history and may be sent with future Chat replies. Show the exact summary on the card when available. Keep raw commands, logs, diffs and the full Codex transcript in Codex unless the developer explicitly selects additional material for a supported handover.

Report partial work and failed or unperformed verification accurately. If the outcome is unknown, show the unresolved state and offer **Refresh result**. A subsequent result must update the original card even if the developer has moved to another conversation.

A structured return brief could include:

- Original objective.
- Changes made.
- Files affected.
- Verification performed.
- Test results.
- Outstanding issues.
- Deviations from the agreed approach.
- Recommended next steps.

This would support a complete discussion, implementation and review cycle.

### 4.5 Success criteria

- Users can review exactly what context will be transferred.
- Important requirements and constraints are preserved.
- Generated briefs remain editable.
- Brief generation does not introduce unsupported decisions.
- Users can compare original and condensed context.
- Chat can answer a follow-up from the returned summary or identify the additional context it needs.
- Only the originating Chat receives the summary, once per task. Refreshing cannot duplicate it.
- Users can continue transferring original messages without generating a brief.

### Design constraints

- Preserve separate Chat and Codex histories.
- Ordinary mode switching must not transfer context.
- Context transfer remains explicit.
- Brief generation requires deliberate user action.
- Local brief generation must not silently fall back to cloud processing.
- Existing user edits must be protected against asynchronous generation results.
- Attaching context must not initiate a send or change the selected effort.

Related specification: [Linked conversations](architecture.md#linked-conversations).

## 5. Proposal C — Transparent usage and quality metrics

### Problem

Without measurable outcomes, it is difficult to establish whether reasoning recommendations and selective handovers improve the development experience.

A lower effort recommendation may reduce the cost of an individual request while increasing the number of requests required to complete the task.

Similarly, a shorter handover may reduce input tokens while introducing omissions that require additional clarification.

### Proposed direction

Introduce transparent, privacy-conscious measurements that help users understand the effectiveness of their AI-assisted workflow.

### 5.1 Request-level information

Investigate providing an optional request summary.

Illustrative example:

~~~text
Request summary
────────────────────────────────
Mode                     Codex
Model                    Selected model
Recommended effort       Medium
Applied effort           Medium

Input tokens             12,480
Cached input tokens       8,240
Output tokens             1,126

Assessment duration      120 ms
Request duration         14.2 s
Assessment provider      Local rules
~~~

Only display information that is available from reliable sources. Missing information should remain unavailable rather than being inferred without disclosure.

### 5.2 Session-level information

Consider an optional local summary of:

- Requests submitted.
- Recommendations generated.
- Recommendations accepted.
- Recommendations overridden.
- Reasoning effort distribution.
- Assessment provider usage.
- Token consumption.
- Assessment latency.
- Request duration.
- Handover context size.
- Implementation retries.

Recommendation acceptance should be treated as a behavioural metric, not proof of recommendation accuracy.

#### Workflow view

A session may contain several unrelated objectives. For evaluation, group only explicitly linked activity for a single objective. Compare three levels.

| Level | Example | Useful evidence |
| --- | --- | --- |
| Request | One Chat reply | Reported usage, elapsed time and assessment overhead |
| Task | A Codex implementation spanning several turns | Changes, verification, retries and final status |
| Workflow | Discussion through implementation and review | Elapsed time, corrections, handovers and whether the agreed criteria were met |

Measure elapsed workflow time from start to finish so overlapping Chat and Codex work counts once. Avoid adding request usage to a task total that already includes it. Mark incomplete coverage and keep estimates separate. A completed turn alone cannot establish that the objective was achieved.

### 5.3 Quality measurements

Investigate metrics that reflect the overall outcome of a task rather than individual request consumption.

| Metric | Purpose |
| --- | --- |
| Task completion rate | Determine whether the requested outcome was achieved. |
| Test pass rate | Measure implementation correctness where applicable. |
| Regression rate | Identify unintended consequences. |
| Retry frequency | Identify requests requiring additional attempts. |
| User intervention | Understand how often corrective guidance is necessary. |
| Total task duration | Measure end-to-end workflow efficiency. |
| Total token consumption | Measure aggregate resource usage. |
| Assessment overhead | Establish the cost of making recommendations. |
| Handover fidelity | Measure preservation of relevant requirements. |

Not all metrics will be available or appropriate for every task.

### 5.4 Measured versus estimated benefits

Maintain a clear distinction between:

| Classification | Example |
| --- | --- |
| Measured | Provider-reported token consumption. |
| Estimated | Approximate token count for a handover brief. |
| Derived | Percentage reduction in selected context size. |
| Experimentally demonstrated | Difference in task completion cost under controlled benchmark conditions. |
| Unknown | Resources that would have been consumed under an untested alternative effort. |

Avoid presenting hypothetical savings as measured savings.

### 5.5 Privacy requirements

Any metrics capability should remain consistent with the project's privacy-conscious design.

Proposed principles:

- Local processing and storage by default.
- No publisher-operated analytics.
- No additional transmission of user content solely for metrics.
- No storage of draft or conversation text solely for analytics.
- Clear retention and deletion controls.
- Explicit disclosure of any new persisted data.
- Optional participation in any future evaluation requiring additional data collection.

### 5.6 Success criteria

- Users can understand available resource consumption.
- Measurements distinguish assessment overhead from execution.
- Measured, estimated and unavailable values are clearly differentiated.
- Quality is considered alongside resource consumption.
- Metrics do not interfere with normal conversation or task execution.
- Metrics introduce no unexpected data sharing.

## 6. Suggested evaluation programme

### Phase 1 — Establish the baseline

Run a small edit, an intermittent failure investigation and an ambiguous request through the current Chat, Act and Codex workflow. Include a short follow-up such as “Implement the second approach”. Define expected outcomes, record existing effort advice and handover fidelity, and note how often developers switch views or repeat context. Establish which usage data is available.

### Phase 2 — Prototype the timeline

Use the same tasks and current engines. Compare the prototype with the baseline before adding Auto. Check whether developers can identify the next destination, explain what each engine receives and ask about the result without manually reconstructing the discussion.

| Test level | Acceptance check |
| --- | --- |
| Automated, with simulated sessions | Inspect outgoing requests. Only reviewed context crosses to Codex. Chat receives the disclosed summary once. Switching conversations or opening task details transfers nothing. |
| Automated, with delayed responses | Edit the draft, change models or revoke access during assessment. Stale advice cannot be applied. Sending with the selected effort remains available while checking. |
| Automated, with interrupted tasks | Simulate a disconnect after dispatch, a late result and repeated refreshes. Verify one submission, the correct originating card and no duplicate summary. |
| Live VS Code extension host | In a narrow sidebar, review and dismiss a task by keyboard, close disclosures with Escape and confirm the draft stays editable. Check the visible destination and permissions before running. |
| Live VS Code with Codex | Start a reviewed task, keep chatting, interrupt each independently and reopen the workspace. Verify real approvals, recovery and the follow-up context. |

### Phase 3 — Evaluate enhancements independently

Compare advisory Auto with explicit selection. Compare assessment providers with model defaults and fixed effort levels. Compare original messages with editable briefs. Repeat representative tasks to account for model variability. Measure task quality, correction frequency, latency and available resource use. Trial optional metrics separately so they do not obscure the effect of the timeline.

### Phase 4 — Review findings

Proceed with the timeline only if the permission, context and recovery checks pass and users can complete the workflow with less repetition or navigation while preserving task quality. Decide separately whether Auto, structured briefs and usage reporting justify their complexity.

## 7. Proposed priorities

These priorities are indicative and subject to review.

| Priority | Initiative |
| --- | --- |
| P0 | Define the timeline, explicit routing, permission boundaries and context visibility. |
| P0 | Establish current workflow, task quality and usage baselines. |
| P0 | Prototype inline Act tasks, structured return summaries and recovery. |
| P1 | Evaluate advisory interaction suggestions and the Auto preference. |
| P1 | Benchmark Effort Check providers and improve explanations. |
| P1 | Evaluate structured implementation briefs and handover fidelity. |
| P2 | Investigate optional request, session and workflow reporting. |
| P2 | Investigate outcome-aware recommendations and further routing improvements. |

## 8. Risks and trade-offs

| Risk | Consideration |
| --- | --- |
| Context confusion | A shared view can imply shared knowledge. Label what each engine receives and test comprehension. |
| Unintended execution | An interaction suggestion may look like approval. Show the destination and require an explicit launch for proposed tasks. |
| Interrupted work | A lost result can lead to duplicate execution. Reconcile the original task before offering another run. |
| Assessment overhead | An assessment may consume more resources than it saves. |
| Excessive UI complexity | Additional information may undermine the compact composer experience. |
| Misleading measurements | Estimated savings may be mistaken for demonstrated savings. |
| Over-optimisation | Reducing effort or tokens may reduce output quality. |
| Context loss | Condensed briefs may omit essential information. |
| Provider inconsistency | Different models may interpret the same rubric differently. |
| Privacy | Additional measurements could introduce unnecessary data retention. |
| Maintenance cost | Provider-specific usage information may change over time. |
| Benchmark overfitting | Improvements on a fixed evaluation set may not generalise to real tasks. |

## 9. Out of scope

This proposal does not currently recommend:

- Automatic submission of requests or execution based solely on inferred intent.
- Automatically applying reasoning effort recommendations.
- Mandatory model switching.
- Automatic transfer of conversation history.
- Publisher-operated telemetry.
- Guaranteed token or financial savings.
- Replacing either engine, merging their histories or sharing permissions between them.
- Competing directly with comprehensive inline completion platforms.

These would require separate product and architectural decisions.

## 10. Open questions

### Unified conversation

- Should the unified timeline open by default or be an optional view?
- Should Auto be offered alongside explicit Chat and Codex choices after the prototype?
- How much progress and approval detail fits in a narrow sidebar?
- Should users be able to exclude a task summary from subsequent Chat replies before launch?

### Reasoning effort

- How should the lowest suitable reasoning effort be established?
- What constitutes an acceptable reduction in task quality, if any?
- Should users be able to favour speed, quality or resource conservation?
- Can previous task outcomes improve recommendations reliably?
- How should assessment providers be compared across different target models?

### Context handovers

- Should structured briefs be optional or the default?
- How should critical information be identified and preserved?
- Would source-message references improve confidence in generated briefs?
- Should different handover templates be available for different task types?
- How should handover quality be evaluated independently of context reduction?

### Measurements

- Which usage measurements are reliably available from each provider?
- What information should be retained between sessions?
- Should historical metrics be opt-in?
- How can task success be measured without collecting unnecessary user information?
- Would an optional session summary provide enough value to justify its complexity?

### Product direction

- Should Conatus primarily optimise resource consumption, output quality or developer control?
- Which of the four initiatives provides the most immediate user benefit?
- Should the evaluation framework remain an internal development tool or become a user-facing capability?
- What evidence would justify proceeding with each initiative?

## 11. Competitive references

The following products and documentation provide useful reference points for future investigation.

| Reference | Area of interest |
| --- | --- |
| SmartShift for Codex | Complexity assessment, outcome signals and usage reporting. |
| VS Code automatic model selection | Model routing and automatic selection. |
| VS Code language models | Reasoning effort and model configuration. |
| Cline Plan and Act | Planning, implementation and context continuity. |
| Claude Code for VS Code | Agent interaction, approvals and task presentation. |
| OpenAI Codex | First-party coding workflows and context integration. |

External products evolve. Their current capabilities should be verified before making implementation or competitive positioning decisions.

## 12. Decision record

Implementation record and remaining validation are in [Product evaluation](product-evaluation.md).

| Item | Decision |
| --- | --- |
| Proposal D — Unified conversation with two engines | Default Chat timeline with direct Codex access |
| Advisory Auto preference | Advisory, Chat destination |
| Proposal A — Effort Check | Explainable advice and explicit corrections |
| Proposal B — Selective handovers | Optional templates and summary opt-out |
| Proposal C — Transparent metrics | Session reporting and opt-in workspace retention |
| Evaluation programme | Synthetic benchmarks plus live evaluation |
| Implementation priority | Baseline, D, B, A, Auto, C |
| Review date | Not scheduled |

### Review notes

Reserved for future discussion.

## 13. Guiding principle

Help developers move naturally from thinking to doing, with the right reasoning effort, the right context and clear control over every action.
