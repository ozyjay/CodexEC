---
name: design-smell-review
description: Diagnose design smells in existing code when reviewing maintainability, recurring bugs or refactoring priorities. Use observed behaviour and change costs to rank findings.
---

Start with a user action or a change that has proved difficult. Follow it across the modules that own the state, make decisions and display the result. Check tests and recent changes before assuming two similar branches serve the same purpose.

Look for information lost between layers, state with multiple writers, and independent operations sharing a single guard. For example, delay a Send acknowledgement and edit the next draft. Check separately whether the text survives and whether a one-off effort outlives the accepted submission.

For each material finding, cite the code, give the shortest reproduction or concrete maintenance cost, and propose the smallest correction and regression check. Separate confirmed failures from risks worth measuring. File length alone warrants no finding. In a review, leave implementation for an explicit change request.

When writing or reviewing a project plan, follow [milestone numbering](../../../AGENTS.md#milestone-numbering). Start with `- [ ] M1 - Outcome`, continue with `M2 - ` and preserve the prefix in review records.
