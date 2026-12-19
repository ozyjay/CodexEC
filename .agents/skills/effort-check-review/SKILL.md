---
name: effort-check-review
description: Review changes to Conatus draft assessment, thinking effort recommendations, or the compact Effort Check composer control. Use when implementing or validating those behaviours.
---

Read [the UX spec](../../../docs/effort-check.md) for the agreed interaction. Consult [technical direction](../../../docs/architecture.md) when the change touches the extension host, Codex protocol or draft processing.

Check that the purpose describes an outcome and that the work summary explains what Codex would need to do. Compare a precise small edit, an intermittent failure and an ambiguous improvement request. Look for effort recommendations grounded in the actual work, including a focused question when different interpretations would lead to different work.

For implementation changes, check the full path from typing to sending. Exercise a draft edit and a model switch while an assessment is pending. Verify that delayed results cannot be applied, the available effort choices follow the model, and the user can use the current effort while assessment is pending.

For live checks, follow the [Conatus debugging workflow](../../../AGENTS.md#debugging-conatus) and use **Run Conatus** (F5) in VS Code.

For composer changes, exercise the narrow sidebar, keyboard disclosure and Escape. Check that the draft stays editable, the collapsed control fits in the toolbar and applying the suggestion updates the selector.

When writing or reviewing a project plan, follow [milestone numbering](../../../AGENTS.md#milestone-numbering). Start with `- [ ] M1 - Outcome`, continue with `M2 - ` and preserve the prefix in review records.
