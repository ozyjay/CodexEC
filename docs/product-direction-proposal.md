Conatus — Product direction proposal
Status: Draft — for discussion
Decision: Pending
Priority: Not assigned
Scope: Future product development
Related documentation: [Effort Check UX](effort-check.md) · [Technical direction](architecture.md)

1. Background
Conatus brings ChatGPT and Codex together within VS Code, providing reasoning effort recommendations, separate conversational environments and deliberate context handovers.

As AI development tools increasingly incorporate automatic model selection, adaptive reasoning and agentic workflows, Conatus should consider concentrating on capabilities that give developers greater visibility into, and control over, how they use AI.

This proposal identifies three areas for future investigation:

Make Effort Check demonstrably accurate, explainable and useful.
Make selective context handovers exceptionally good.
Make the benefits measurable through transparent usage and quality metrics.
These are proposed product directions, not approved implementation requirements.

2. Objectives
Objective	Intended outcome
Reasoning quality	Developers can make informed decisions about reasoning effort.
Context quality	AI requests receive relevant information without unnecessary conversation history.
Measurable value	Developers can understand whether Conatus improves their workflow.
The overarching objective is to help developers achieve reliable results without unnecessary reasoning, context or resource consumption.

3. Proposal A — Demonstrably effective Effort Check
Problem
A reasoning effort recommendation is only valuable if users can understand it, trust it and benefit from it.

Offering multiple assessment providers is useful, but the availability of those providers does not independently establish the quality of their recommendations.

Proposed direction
Develop Effort Check into an explainable, measurable recommendation system.

3.1 Assessment benchmarking
Create a reproducible collection of representative development and conversational tasks covering:

Simple questions and explanations.
Documentation changes.
Straightforward implementation.
Unit and integration testing.
Debugging and fault investigation.
Refactoring.
Architectural decisions.
Multi-step implementation.
Ambiguous or incomplete requests.
Short follow-up requests with existing context.
Compare the available assessment providers:

Local rules.
Apple Foundation Models.
Ollama.
ChatGPT.
Compare their recommendations against suitable baselines, including model defaults and fixed reasoning effort levels.

Distinguish agreement with an expected recommendation from the actual quality of the resulting work.

3.2 Explainable recommendations
Build upon the existing purpose, work summary and recommendation rationale.

Consider presenting the significant factors contributing to a recommendation more explicitly.

Illustrative example:

Effort Check — High

Current effort: Medium

Why High?
• Multiple dependent changes
• Investigation across several modules
• Regression testing required

Assessed locally using Apple Foundation Models

[Use High]  [Keep Medium]
Explanations should describe observable characteristics of the task rather than speculate about a model's internal reasoning.

3.3 Outcome-aware assessment
Investigate whether previous task outcomes could improve subsequent recommendations.

Potential signals include:

Repeated unsuccessful implementation attempts.
Failed verification.
User corrections.
Unexpectedly large implementation scope.
Unresolved problems from previous requests.
Distinguish genuine task complexity from unrelated failures such as authentication problems, unavailable services or environment configuration.

Outcome-aware assessment should remain advisory and must not automatically increase the selected effort.

3.4 Success criteria
Recommendations consistently use supported effort levels.
Recommendations are understandable and actionable.
Material ambiguity results in appropriate clarification.
Assessment quality can be compared across providers.
Lower recommendations do not produce unacceptable reductions in task quality.
Assessment overhead is understood and measurable.
Users remain in control of the selected reasoning effort.
Design constraints
Preserve the existing Effort Check principles:

Assessment remains independent of sending.
Applying a recommendation requires deliberate user action.
Pending or failed assessments never prevent sending.
Changes to the draft, mode, model or relevant context invalidate previous advice.
Assessment must not introduce unexpected data sharing.
Related specification: [Effort Check UX](effort-check.md).

4. Proposal B — Exceptional selective context handovers
Problem
An exploratory conversation is not necessarily an effective implementation prompt.

Conversations frequently contain:

Rejected approaches.
Superseded decisions.
Incorrect initial assumptions.
Unrelated discussion.
Repeated explanations.
Relevant constraints distributed across multiple messages.
Transferring an entire conversation can introduce unnecessary context. Conversely, an overly aggressive summary can remove information essential to a successful implementation.

Proposed direction
Develop handover into a first-class Conatus capability alongside Effort Check, building on the existing selection, preview and editable brief functionality.

4.1 Structured implementation briefs
Investigate optional templates for common handover scenarios.

A development brief might contain:

Objective

Background

Agreed decisions

Relevant files

Implementation requirements

Constraints

Acceptance criteria

Testing requirements

Explicitly out-of-scope changes

Unresolved questions
Sections should be included only where useful. Simple handovers should remain simple.

4.2 Context visibility
Build upon the existing character counts and estimated token counts to help users understand what they are transferring.

Illustrative example:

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
Token estimates should remain clearly identified as estimates.

A reduction in context size must not be presented as proof of equivalent cost savings or improved results.

4.3 Handover fidelity
Investigate ways to assess whether a generated brief preserves the information required to complete the task.

Consider checking for:

Missing requirements.
Omitted constraints.
Incorrectly represented decisions.
Reintroduction of rejected alternatives.
Invented requirements.
Unresolved questions presented as settled decisions.
Important references lost during summarisation.
Where practical, allow users to trace important brief content back to selected source messages.

4.4 Return handovers
Improve the experience of transferring implementation results from Codex back to Chat.

A structured return brief could include:

Original objective.
Changes made.
Files affected.
Verification performed.
Test results.
Outstanding issues.
Deviations from the agreed approach.
Recommended next steps.
This would support a complete discussion, implementation and review cycle.

4.5 Success criteria
Users can review exactly what context will be transferred.
Important requirements and constraints are preserved.
Generated briefs remain editable.
Brief generation does not introduce unsupported decisions.
Users can compare original and condensed context.
Both handover directions are supported effectively.
Users can continue transferring original messages without generating a brief.
Design constraints
Preserve separate Chat and Codex histories.
Ordinary mode switching must not transfer context.
Context transfer remains explicit.
Brief generation requires deliberate user action.
Local brief generation must not silently fall back to cloud processing.
Existing user edits must be protected against asynchronous generation results.
Attaching context must not initiate a send or change the selected effort.
Related specification: [Linked conversations](architecture.md#linked-conversations).

5. Proposal C — Transparent usage and quality metrics
Problem
Without measurable outcomes, it is difficult to establish whether reasoning recommendations and selective handovers improve the development experience.

A lower effort recommendation may reduce the cost of an individual request while increasing the number of requests required to complete the task.

Similarly, a shorter handover may reduce input tokens while introducing omissions that require additional clarification.

Proposed direction
Introduce transparent, privacy-conscious measurements that help users understand the effectiveness of their AI-assisted workflow.

5.1 Request-level information
Investigate providing an optional request summary.

Illustrative example:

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
Only display information that is available from reliable sources. Missing information should remain unavailable rather than being inferred without disclosure.

5.2 Session-level information
Consider an optional local summary of:

Requests submitted.
Recommendations generated.
Recommendations accepted.
Recommendations overridden.
Reasoning effort distribution.
Assessment provider usage.
Token consumption.
Assessment latency.
Request duration.
Handover context size.
Implementation retries.
Recommendation acceptance should be treated as a behavioural metric, not proof of recommendation accuracy.

5.3 Quality measurements
Investigate metrics that reflect the overall outcome of a task rather than individual request consumption.

Metric	Purpose
Task completion rate	Determine whether the requested outcome was achieved.
Test pass rate	Measure implementation correctness where applicable.
Regression rate	Identify unintended consequences.
Retry frequency	Identify requests requiring additional attempts.
User intervention	Understand how often corrective guidance is necessary.
Total task duration	Measure end-to-end workflow efficiency.
Total token consumption	Measure aggregate resource usage.
Assessment overhead	Establish the cost of making recommendations.
Handover fidelity	Measure preservation of relevant requirements.
Not all metrics will be available or appropriate for every task.

5.4 Measured versus estimated benefits
Maintain a clear distinction between:

Classification	Example
Measured	Provider-reported token consumption.
Estimated	Approximate token count for a handover brief.
Derived	Percentage reduction in selected context size.
Experimentally demonstrated	Difference in task completion cost under controlled benchmark conditions.
Unknown	Resources that would have been consumed under an untested alternative effort.
Avoid presenting hypothetical savings as measured savings.

5.5 Privacy requirements
Any metrics capability should remain consistent with the project's privacy-conscious design.

Proposed principles:

Local processing and storage by default.
No publisher-operated analytics.
No additional transmission of user content solely for metrics.
No storage of draft or conversation text solely for analytics.
Clear retention and deletion controls.
Explicit disclosure of any new persisted data.
Optional participation in any future evaluation requiring additional data collection.
5.6 Success criteria
Users can understand available resource consumption.
Measurements distinguish assessment overhead from execution.
Measured, estimated and unavailable values are clearly differentiated.
Quality is considered alongside resource consumption.
Metrics do not interfere with normal conversation or task execution.
Metrics introduce no unexpected data sharing.
6. Suggested evaluation programme
Before committing to substantial implementation work, consider a small experimental programme.

Phase 1 — Establish a baseline
Assemble a representative task collection.
Define task-specific acceptance criteria.
Record current Effort Check recommendations.
Evaluate existing handover briefs.
Establish which usage information is reliably available.
Phase 2 — Evaluate alternatives
Compare assessment providers.
Compare recommended effort with fixed-effort baselines.
Compare original messages with generated handover briefs.
Measure quality, latency, retries and resource consumption.
Repeat representative tasks to account for model variability.
Phase 3 — Prototype improvements
Improved recommendation explanations.
Structured handover briefs.
Optional request summaries.
Outcome-aware recommendations where justified.
Phase 4 — Review findings
Decide which capabilities warrant production implementation based on demonstrated benefits, usability and maintenance costs.

7. Proposed priorities
These priorities are indicative and subject to review.

Priority	Initiative
P0	Establish an Effort Check evaluation benchmark.
P0	Establish task quality and usage baselines.
P1	Improve recommendation explanations.
P1	Evaluate structured handover briefs.
P1	Investigate request-level usage reporting.
P1	Evaluate handover fidelity.
P2	Investigate outcome-aware recommendations.
P2	Investigate session-level metrics.
P2	Improve structured return handovers.
8. Risks and trade-offs
Risk	Consideration
Assessment overhead	An assessment may consume more resources than it saves.
Excessive UI complexity	Additional information may undermine the compact composer experience.
Misleading measurements	Estimated savings may be mistaken for demonstrated savings.
Over-optimisation	Reducing effort or tokens may reduce output quality.
Context loss	Condensed briefs may omit essential information.
Provider inconsistency	Different models may interpret the same rubric differently.
Privacy	Additional measurements could introduce unnecessary data retention.
Maintenance cost	Provider-specific usage information may change over time.
Benchmark overfitting	Improvements on a fixed evaluation set may not generalise to real tasks.
9. Out of scope
This proposal does not currently recommend:

Automatic submission of requests.
Automatically applying reasoning effort recommendations.
Mandatory model switching.
Automatic transfer of conversation history.
Publisher-operated telemetry.
Guaranteed token or financial savings.
Replacing the existing Chat and Codex architecture.
Competing directly with comprehensive inline completion platforms.
These would require separate product and architectural decisions.

10. Open questions
Reasoning effort
How should the lowest suitable reasoning effort be established?
What constitutes an acceptable reduction in task quality, if any?
Should users be able to favour speed, quality or resource conservation?
Can previous task outcomes improve recommendations reliably?
How should assessment providers be compared across different target models?
Context handovers
Should structured briefs be optional or the default?
How should critical information be identified and preserved?
Would source-message references improve confidence in generated briefs?
Should different handover templates be available for different task types?
How should handover quality be evaluated independently of context reduction?
Measurements
Which usage measurements are reliably available from each provider?
What information should be retained between sessions?
Should historical metrics be opt-in?
How can task success be measured without collecting unnecessary user information?
Would an optional session summary provide enough value to justify its complexity?
Product direction
Should Conatus primarily optimise resource consumption, output quality or developer control?
Which of the three proposed directions provides the most immediate user benefit?
Should the evaluation framework remain an internal development tool or become a user-facing capability?
What evidence would justify proceeding with each initiative?
11. Competitive references
The following products and documentation provide useful reference points for future investigation.

Reference	Area of interest
SmartShift for Codex	Complexity assessment, outcome signals and usage reporting.
VS Code automatic model selection	Model routing and automatic selection.
VS Code language models	Reasoning effort and model configuration.
Cline Plan and Act	Planning, implementation and context continuity.
Claude Code for VS Code	Agent interaction, approvals and task presentation.
OpenAI Codex	First-party coding workflows and context integration.
External products evolve. Their current capabilities should be verified before making implementation or competitive positioning decisions.

12. Decision record
To be completed when this proposal is revisited.

Item	Decision
Proposal A — Effort Check	Pending
Proposal B — Selective handovers	Pending
Proposal C — Transparent metrics	Pending
Evaluation programme	Pending
Implementation priority	Pending
Review date	Not scheduled
Review notes
Reserved for future discussion.

13. Guiding principle
Help developers choose the right amount of reasoning, provide the right context and understand the results — without taking control away from them.

Proposed Codex task
Title: Add draft product direction proposal to project documentation

Scope: Documentation only.

Instructions
Create docs/product-direction-proposal.md using the draft proposal above.
Preserve its status as a draft for future consideration.
Use Australian English and the existing Conatus terminology.
Review the existing documentation to ensure the proposal distinguishes current functionality from potential improvements.
Include relative links to effort-check.md and architecture.md.
Retain the competitive references, open questions and pending decision record.
If the repository has an established documentation index, add a single link to the draft proposal there. Otherwise, leave existing documents unchanged.
Do not modify application behaviour, source code, configuration, dependencies, version numbers or release notes.
Do not treat the proposal as an approved roadmap or implementation specification.
Acceptance checks
[ ] The proposal exists at docs/product-direction-proposal.md.
[ ] All three product initiatives are documented.
[ ] The document is clearly marked as a draft.
[ ] Existing capabilities are not misrepresented as proposed new features.
[ ] Illustrative measurements are not presented as actual results.
[ ] Privacy and user-control requirements are preserved.
[ ] Relative documentation links resolve correctly.
[ ] Markdown formatting is consistent with existing documentation.
[ ] The repository diff contains documentation changes only.
[ ] Run the repository's required checks and report any failures separately.
Existing documentation to respect
The proposal has been prepared with the existing design in mind, particularly:

[Effort Check UX — Conversation modes and handovers](docs/effort-check.md#L5-L14)
[Effort Check UX — Composer and recommendations](docs/effort-check.md#L20-L34)
[Effort Check UX — Assessment privacy and diagnostics](docs/effort-check.md#L38-L46)
[Technical direction — Linked conversations](docs/architecture.md#linked-conversations)
[Technical direction — Draft assessment](docs/architecture.md#draft-assessment)
[Technical direction — Recommendation rubric](docs/architecture.md#checker-model-and-recommendation-rubric)
[Repository guidance](AGENTS.md#L1-L12)
Ready for review and execution in Codex. The proposed task is deliberately limited to preserving these ideas in the project documentation. You can then return to the decision record later without committing to any of the suggested development work.