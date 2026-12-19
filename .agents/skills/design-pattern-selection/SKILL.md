---
name: design-pattern-selection
description: Select or challenge a coding design pattern when comparing implementation options for a specific design problem or proposed abstraction.
---

Identify what varies today and what must remain stable. Trace actual callers and name the owner of each decision. Compare a direct implementation with the most plausible pattern using the same example change, failure case and test.

- Consider an Adapter when different providers can expose the same meaningful result. Preserve distinctions such as skipped, failed and completed without advice.
- Consider a state machine when ordering makes transitions hard to reason about. Write the problematic event sequence first and check whether a single guard solves it.
- Consider a Strategy when callers genuinely swap behaviours under one contract. In Conatus, shared controls alone do not justify merging Chat history and Codex thread management.

Recommend the simplest option that handles the evidence. Explain its cost, what would justify revisiting it and how to verify the first incremental change. Keep analysis separate from permission to refactor.

When writing or reviewing a project plan, follow [milestone numbering](../../../AGENTS.md#milestone-numbering). Start with `- [ ] M1 - Outcome`, continue with `M2 - ` and preserve the prefix in review records.
