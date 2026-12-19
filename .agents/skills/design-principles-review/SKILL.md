---
name: design-principles-review
description: Evaluate a proposed feature or architecture against software design principles and turn trade-offs into practical acceptance checks before implementation.
---

Read the relevant product contract and architecture decisions. Identify the user promise most likely to break, then trace the proposed happy path and one failure or cancellation path. Distinguish agreed requirements from open product decisions.

Choose the principles that materially change the design. For example, use separation of concerns to decide who owns an operation, information hiding to decide what crosses a boundary, and least surprise to decide what a user sees after a partial failure.

For Conatus, a new assessment provider raises concrete questions. What leaves the editor and when? Which layer validates the result? Can the user still send while checking? Which action commits effort? Use the existing Effort Check review for detailed composer behaviour.

Return a recommendation, its main trade-off and observable checks at the cheapest reliable test level. State which checks require a live host. Avoid scoring a design by the number of principles it satisfies.

When writing or reviewing a project plan, follow [milestone numbering](../../../AGENTS.md#milestone-numbering). Start with `- [ ] M1 - Outcome`, continue with `M2 - ` and preserve the prefix in review records.
