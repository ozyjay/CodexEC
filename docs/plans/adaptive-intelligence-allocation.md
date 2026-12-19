# Adaptive Intelligence Allocation

## Goal

Make adaptive intelligence allocation the primary long-term purpose of Conatus: dynamically allocate local and cloud capabilities, reasoning effort and relevant context throughout a task to achieve reliable outcomes with minimum unnecessary resource consumption.

**Status: Queued — do not implement until the current [codebase refactoring plan](completed/codebase-refactoring.md) is completed and verified, and the developer explicitly activates this plan.** This is a documentation-only proposal, not a change to current runtime behaviour.

Maintain the unified Guide/Work experience as the secondary objective and first host for the allocation engine. Continue improving that experience while a suitable unified ChatGPT/Codex interface is unavailable; reassess its role as supported external integrations evolve. Do not recreate Codex execution capabilities unnecessarily.

## Milestones

- [ ] M1 - **Establish baseline and allocation contract** — inventory current Guide, Work, Effort Check, handover and usage capabilities after refactoring; define task-level and subtask-level decision contracts, permissions and measurable baselines.
- [ ] M2 - **Implement advisory allocation engine** — produce explainable model, effort, context and execution recommendations from local rules, Apple Foundation Models, Ollama or an explicitly enabled economical cloud checker; validate against live capabilities.
- [ ] M3 - **Evaluate context preparation and allocation quality** — measure brief fidelity, classification accuracy, completed-task quality and total overhead against fixed configurations and existing Effort Check.
- [ ] M4 - **Introduce bounded adaptive execution** — prototype opt-in, reviewed policies for eligible subtasks, progressive escalation and de-escalation at supported boundaries; retain explicit destination and approval controls.
- [ ] M5 - **Add outcome feedback and budget awareness** — correlate actual usage and verification outcomes with decisions, distinguish estimates from observed data and adapt recommendations within user-approved limits.
- [ ] M6 - **Evaluate and consolidate** — compare end-to-end outcomes with baselines, document trade-offs, verify privacy and failure recovery, and decide whether to retain, revise or disable each adaptive capability.

## Decisions and dependencies

### Product direction

Build on [product direction](../product-direction-proposal.md), [architecture](../architecture.md) and [Effort Check](../effort-check.md), rather than replacing the existing features. The allocation engine should be independently testable and provider-neutral, with Guide/Work as its first host. Prefer existing components and narrow interfaces before introducing abstractions.

Conventional routing chooses a model before a request. Conatus should eventually allocate intelligence at meaningful task boundaries, observe outcomes and reconsider allocation where supported. Do not assume a Codex turn can change model or effort mid-execution; verify supported protocol boundaries and use explicit checkpoints or subsequent turns.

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

M1 - **Establish baseline and allocation contract** — only after completion and verification of [codebase refactoring](completed/codebase-refactoring.md) and explicit activation. Inspect the resulting architecture, reuse the existing assessment and usage mechanisms, and define an advisory-first contract and benchmark protocol before writing execution changes.

## Activity

### 2026-12-18 · Plan queued

Recorded the agreed strategic direction: adaptive intelligence allocation is the primary objective; unified collaborative and agentic interaction remains the secondary objective. Milestone sequencing and evaluation safeguards are proposed for review at activation. No runtime changes are authorised by this entry.
