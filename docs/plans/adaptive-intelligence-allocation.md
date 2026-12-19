# Adaptive Intelligence Allocation

## Goal

Make adaptive intelligence allocation the primary long-term purpose of Conatus: dynamically allocate local and cloud capabilities, reasoning effort and relevant context throughout a task to achieve reliable outcomes with minimum unnecessary resource consumption.

**Next priority** · Implement this plan, starting with model and effort recommendations in Effort Check. Defer further benchmark testing and [Codex versus Cona comparisons](vscode-codex-vs-cona.md) until the adaptive implementation is ready to evaluate. Keep the focused verification needed to deliver each milestone.

[Codebase refactoring](completed/codebase-refactoring.md) is complete. Context allocation and adaptive execution follow the initial advisory scope.

Maintain the unified Guide/Work experience as the secondary objective and first host for the allocation engine. Continue improving that experience while a suitable unified ChatGPT/Codex interface is unavailable; reassess its role as supported external integrations evolve. Do not recreate Codex execution capabilities unnecessarily.

## Milestones

- [ ] M1 - **Establish the Effort Check baseline and define the model and effort recommendation contract**
- [ ] M2 - **Recommend and apply a supported model and effort pair in Effort Check**
- [ ] M3 - **Evaluate context preparation and allocation quality** — measure brief fidelity, classification accuracy, completed-task quality and total overhead against fixed configurations and existing Effort Check.
- [ ] M4 - **Introduce bounded adaptive execution** — prototype opt-in, reviewed policies for eligible subtasks, progressive escalation and de-escalation at supported boundaries; retain explicit destination and approval controls.
- [ ] M5 - **Add outcome feedback and budget awareness** — correlate actual usage and verification outcomes with decisions, distinguish estimates from observed data and adapt recommendations within user-approved limits.
- [ ] M6 - **Evaluate and consolidate** — compare end-to-end outcomes with baselines, document trade-offs, verify privacy and failure recovery, and decide whether to retain, revise or disable each adaptive capability.

## Decisions and dependencies

### Product direction

Build on [product direction](../product-direction-proposal.md), [architecture](../architecture.md) and [Effort Check](../effort-check.md), rather than replacing the existing features. The allocation engine should be independently testable and provider-neutral, with Guide/Work as its first host. Prefer existing components and narrow interfaces before introducing abstractions.

Conventional routing chooses a model before a request. Conatus should eventually allocate intelligence at meaningful task boundaries, observe outcomes and reconsider allocation where supported. Do not assume a Codex turn can change model or effort mid-execution; verify supported protocol boundaries and use explicit checkpoints or subsequent turns.

### First delivery · Effort Check model and effort recommendations

Effort Check currently assesses the draft against the selected target model’s supported efforts. The composer and task preview keep their effort choices separate, and assessment providers have their own settings. Start with that effort-only behaviour as the benchmark baseline. Keep the assessment model independent of the model recommended for the reply or task.

Assess the intended outcome, work involved and verification needs. Recommend one model and effort pair with a short reason. Retain the selected model when it fits. Suggest another model when its task fit, latency or usage justifies a change. Treat family and effort as separate choices. For example, a small edit with a clear test could suit Luna at Low, a routine feature with tests could suit Sol at Medium, and a difficult cross-service blocker could justify either more effort on Sol or a move to Astra. These are scenarios to evaluate using available models, supported settings and observed outcomes. A material ambiguity still produces a focused question.

Use the active mode’s current catalogue to limit candidates to the selected provider and permitted capabilities. Validate effort against the exact candidate model. When the checker lacks enough evidence to recommend a different model, keep the existing effort-only advice. Start with the Work composer, then apply the same contract to Guide and the reviewed Work task preview using their own catalogues. The first delivery is advisory, including when a user asks for advice about a blocker. Automated blocker recovery has its own approval and is tracked in the [Guide and Work redesign](guide-work-redesign.md).

Keep the composer chip compact. The disclosure shows the model and effort in one action, such as **Use GPT‑6.2 Sol · Medium**. Applying sets both for the current draft and updates the visible selection. Send remains a separate action and uses the current committed selection when assessment is pending. Reuse the existing per-draft effort and submission lifecycle so applying a recommendation preserves the user’s saved defaults. A draft, mode, provider, catalogue, selected model or context change invalidates earlier advice. Revalidate the whole pair before applying it. If model support changes, keep the existing selection and make a fresh check available.

For the first evaluation, compare fixed defaults and current effort-only advice with model-and-effort advice on the same drafts and clean Work fixtures. Include a precise edit, an intermittent failure and an ambiguous request. Compare Sol at Medium with Sol at High to isolate the effort setting, and Sol at Medium with Astra at Medium to compare model choice at the same named setting. Record verified completion, retries, assessment overhead, total usage and elapsed time. Use focused tests for unsupported pairs, stale responses, cancellation and applying a pair atomically. Verify keyboard use, narrow-sidebar layout and sending before or after applying in the VS Code development host.

### Principles

1. Minimum sufficient intelligence: select the least resource-intensive approach that meets the task's quality and risk requirements.
2. Progressive escalation: escalate for material complexity, failed verification or insufficient evidence, not merely model self-reported uncertainty.
3. Dynamic de-escalation: return to economical inference or deterministic tools when advanced reasoning is no longer required.
4. Outcome-driven allocation: judge complete outcomes, including retries and human intervention.
5. Continuous collaboration: preserve the reviewed context and task continuity across Guide and Work.
6. Provider independence: separate policy and outcome evaluation from provider-specific dispatch.
7. User agency: recommendations are advisory by default. Any future automatic allocation requires explicit opt-in with bounded authority, visible decisions and cancellation.

### Proposed decision flow

Request → intent, complexity, ambiguity and risk assessment → relevant context selection → eligible model/effort/provider decision → reviewed execution → verification → accept, clarify, escalate or de-escalate.

A decision should record the intended outcome, task phase, eligible capabilities, rationale, uncertainty, context provenance, estimated cost/latency where available, approval requirements and policy version. An outcome record should distinguish completed, partial, failed, cancelled and unknown results, with observed verification and usage where available. Use stable correlation identifiers and reject stale decisions. Do not log secrets or unnecessary prompt content.

Example allocation (illustrative, not verified):

| Phase | Candidate allocation |
| --- | --- |
| Interpret request | Local rules or SLM |
| Identify relevant files | Deterministic search plus local assistance |
| Resolve architectural trade-offs | More capable model or higher effort |
| Routine implementation | Economical capable model |
| Run tests | Deterministic tools through approved execution |
| Diagnose complex failures | Escalate if evidence warrants it |
| Summarise verified changes | Local or economical model |

### Preserve existing safety and UX contracts

- Keep Guide and Work routing explicit. Effort Check must remain independent of Send and cannot invoke tools, grant access, route requests or start tasks.
- Preserve committed effort, draft edits, reviewable handovers, separate histories, destination-specific permissions and task reconciliation. Applying advice remains deliberate. Any new automation policy is a separate, explicitly reviewed feature, not a silent change to Effort Check.
- Local processing must never silently fall back to cloud. Cloud context transfer must be authorised. Respect workspace trust and existing approval boundaries.
- Validate model and effort against live provider capabilities; unknown capability means abstain or request review rather than invent support. Do not replay ambiguous or interrupted tasks automatically.
- Maintain budgets and stop conditions for retries, token consumption, elapsed time and tool calls; report exhausted budgets and unresolved outcomes.
- Separate authentication, service and environment failures from evidence of reasoning difficulty.

### Measurement and evaluation

Start with representative personal development and conversational tasks: questions, documentation, narrow implementation, tests, debugging, refactoring, architecture, ambiguous follow-ups and multi-step tasks. Use fixed repository snapshots, acceptance checks, repeated runs and recorded model/runtime versions, context, settings and hardware. Compare existing Effort Check, fixed effort/model defaults, local-only where feasible, and adaptive allocation.

Measure task success and quality, total input/cached/output tokens where exposed, observed or estimated resource costs, time to successful completion, assessment overhead, retries, escalations/de-escalations, context fidelity and human intervention. Include failures in the comparison. On Apple silicon, record local runtime, quantisation, context, latency and memory pressure. Evaluate quality independently of the routing model's confidence. Agree quality thresholds and budget limits before comparative testing; do not claim savings merely from shorter prompts or cheaper individual calls.

Usage accounting must distinguish included subscription allowance, purchased credits, API charges and local inference. Do not infer exact weekly subscription balances from public credit rates, or assume unlimited ChatGPT Instant usage applies to a custom integration. Verify current supported authentication, model catalogue, metering and rate-card semantics before implementation. Store dated rate data and mark missing measurements unknown.

Official references to recheck at activation:
- [Shared ChatGPT and Codex usage limits](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits)
- [ChatGPT rate card](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business)
- [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source)

### Acceptance and delivery

For each milestone use focused unit and integration coverage, run `npm run check` and `git diff --check`, and perform relevant live Extension Development Host verification. Test stale decisions, unsupported efforts, unavailable local providers, consent boundaries, cancellation, budget exhaustion, incorrect low-effort recommendations and unknown task outcomes. Update architecture, UX specification, README and changelog only as warranted by implemented behaviour. Do not claim performance gains before measurement.

## Next action

M1 - **Establish the Effort Check baseline and define the model and effort recommendation contract**

## Activity

### 2026-12-18 · Plan queued

Recorded the agreed strategic direction: adaptive intelligence allocation is the primary objective; unified collaborative and agentic interaction remains the secondary objective. Milestone sequencing and evaluation safeguards are proposed for review at activation. No runtime changes are authorised by this entry.

### 2026-12-20 · Initial Effort Check scope

- Updated · M1 - **Establish the Effort Check baseline and define the model and effort recommendation contract**
- Evidence · The current UX and assessment host validate effort against one selected target. The first delivery keeps the existing explicit apply and Send actions and extends advice to a model and effort pair.
