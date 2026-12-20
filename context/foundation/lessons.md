# Lessons Learned

> Append-only register of recurring rules and patterns. Re-read at start by /10x-frame, /10x-research, /10x-plan, /10x-plan-review, /10x-implement, /10x-impl-review.

## Return JSON API errors as { error: { code, message } }

- **Context**: Any API route under `src/pages/api/` that returns JSON (not the form-redirect auth endpoints).
- **Problem**: Without the rule, agents returned `{ error: "<message>" }` with no machine-readable code in 3/3 fresh runs (A/B, 2026-12-20); the client cannot branch on error type and each endpoint drifts to its own shape.
- **Rule**: Return `Response.json({ error: { code, message } }, { status })` from API routes; `code` is snake_case (e.g. `validation_error`, `not_implemented`).
- **Applies to**: implement, impl-review
