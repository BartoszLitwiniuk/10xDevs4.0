<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Logowanie kontem Google i przekierowanie niezalogowanych

- **Plan**: context/changes/google-sign-in/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-27
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 3 observations
- **Triage**: complete 2026-12-27 — all 6 FIXED (F2 full smoke with the flag pending CI)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

Success criteria evidence (2026-12-27, checkout = main @ 4128c55, code identical to merge 8b1324d): `npm run lint` exit 0; `npx astro check` 0 errors / 0 warnings; `npm run build` exit 0; production anonymous `/` → 302 `/auth/signin`; CI (`ci` + `smoke`) green on 8b1324d, bc81015, 4128c55. Manual rows 1.6, 2.5, 4.2–4.4 were confirmed by the user during implementation (curl evidence for 2.5; preview/production sign-in for 4.2–4.4).

## Findings

### F1 — Free text from `?error=` shown on the sign-in page

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/auth/signin.astro:6,17; src/pages/api/auth/signin.ts:13,18; src/pages/api/auth/signup.ts:13,18
- **Detail**: The page renders `Astro.url.searchParams.get("error")` verbatim inside the real sign-in card. It is escaped (no XSS), but anyone can send a link like `https://bartbell.vercel.app/auth/signin?error=Konto zablokowane, napisz na …` and show their own text in the app's UI (content spoofing / phishing aid). The password routes also forward raw Supabase `error.message` (English backend wording) into the same parameter.
- **Fix**: Redirect with a fixed code (`?error=oauth_failed|unavailable|invalid_credentials`) and map codes to Polish messages in `signin.astro`; ignore unknown codes. Also removes the duplicated `SIGN_IN_ERROR` constant (google.ts:6, callback.ts:6).
  - Strength: Removes attacker-controlled text from the UI and backend wording leaks in one change; message wording lives in one place.
  - Tradeoff: Touches 5 files (google, callback, signin, signup, signin.astro) and the smoke assertion for the wrong-password step (`/auth/signin?error=` prefix still matches).
  - Confidence: HIGH — the parameter is only produced by these 4 routes.
  - Blind spot: None significant.
- **Decision**: FIXED — error codes in `src/lib/auth-errors.ts`; verified: unknown `?error=` text not rendered, known code shows Polish message

### F2 — Prefix `/api/auth/` keeps the password API public on production

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:5,8
- **Detail**: Every route under `/api/auth/` is public, including `POST /api/auth/signup` and `/api/auth/signin`. On production this is safe only because the Supabase Email provider is disabled in the dashboard; re-enabling it (one toggle) would reopen password sign-up that bypasses Google (FR-001). Any future file added under `src/pages/api/auth/` also becomes public automatically.
- **Fix A ⭐ Recommended**: Exact allowlist of the four routes, and the password routes return 404 unless a server env flag (e.g. `ALLOW_PASSWORD_AUTH=true`, set only in CI/local `.env`) is on.
  - Strength: Production no longer depends on a dashboard toggle; FR-001 "no password in the app" holds in code.
  - Tradeoff: New env var in `astro.config.mjs` schema, CI workflow `.env` and `.env.example`; one more thing to set when running smoke locally.
  - Confidence: MED — straightforward, but the CI smoke job must be updated in the same change.
  - Blind spot: Not checked whether Vercel Preview should allow passwords (it shares the production Supabase, so it should not).
- **Fix B**: Exact allowlist only (`/api/auth/google`, `/api/auth/signout`, `/api/auth/signin`, `/api/auth/signup`).
  - Strength: One-file change; future routes under `/api/auth/` are protected by default.
  - Tradeoff: Password routes stay public on production; protection still relies on the Supabase dashboard setting.
  - Confidence: HIGH — middleware-only change, smoke unaffected.
  - Blind spot: None significant.
- **Decision**: FIXED via Fix A — exact allowlist in middleware; `ALLOW_PASSWORD_AUTH` (default false) gates signin/signup (404 JSON); CI smoke `.env` sets it true. Verified locally: gated 404, `/api/auth/other` 401; full smoke with the flag to be confirmed by CI on the PR

### F3 — Page language still `en`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/layouts/Layout.astro:14
- **Detail**: Plan Phase 1 §3 required page `lang` in Polish; `Layout.astro` still renders `<html lang="en">`, so screen readers and browser translation treat the Polish sign-in and start screens as English.
- **Fix**: Change to `<html lang="pl">` in `Layout.astro` (all pages are Polish).
- **Decision**: FIXED — `<html lang="pl">` in Layout.astro

### F4 — Supabase outage silently signs users out

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:15-18
- **Detail**: The `error` returned by `supabase.auth.getUser()` is ignored; a network/Auth failure becomes "anonymous", redirecting signed-in users to `/auth/signin` with nothing in the logs (production logs live 1 h).
- **Fix**: Log `error` with `console.error` when it is not the normal "no session" case; keep treating the user as anonymous.
- **Decision**: FIXED — middleware logs `getUser()` errors except `AuthSessionMissingError` (name + status only)

### F5 — Mixed-language and duplicated error messages

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/pages/api/auth/signin.ts:13; signup.ts:13; google.ts:6; callback.ts:6
- **Detail**: Password routes say "Supabase is not configured" (English) while Google routes use Polish; `SIGN_IN_ERROR` is defined twice. Resolved automatically by F1's fix.
- **Fix**: Covered by F1 (error codes mapped in one place).
- **Decision**: FIXED — resolved by F1 (messages centralised in `src/lib/auth-errors.ts`)

### F6 — Unplanned but benign changes not recorded in the plan

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: eslint.config.js; src/pages/api/auth/signup.ts:13,18; scripts/smoke.mjs:44,79-85; README.md (Email confirmation section)
- **Detail**: Four changes outside the plan text: ESLint ignores `.claude/**` (user-approved in phase 1), signup error redirect moved from deleted `/auth/signup` to `/auth/signin`, smoke gained `locationExact`/`locationIncludes` matchers, README email-confirmation note reworded. All are necessary or tightening; none breaks "What We're NOT Doing". `context/deployment/deploy-plan.md:93` still says the app "currently has email+password" (historical, now stale).
- **Fix**: Add a short "Deviations" note to the plan listing these four changes.
- **Decision**: FIXED — `## Deviations` section added to plan.md
