# Logowanie kontem Google i przekierowanie niezalogowanych — Implementation Plan

## Overview

Roadmap item S-01 (`google-sign-in`, milestone M-1). Users sign in only with their Google account through Supabase OAuth; the first sign-in creates the account (FR-001). An anonymous user sees only the sign-in screen, and every other path redirects to it (PRD §Access Control). `/` becomes a protected Polish start screen that later slices (S-02, S-05) will fill. The starter's e-mail/password sign-in disappears from the UI but stays as an API for the CI smoke test and local work.

## Current State Analysis

- Auth is the starter's e-mail/password flow: `src/pages/api/auth/signin.ts` (`signInWithPassword`), `signup.ts` (`signUp`, redirects to `/auth/confirm-email`), `signout.ts` (redirects to `/`), plus React forms in `src/components/auth/`.
- `src/lib/supabase.ts:5` builds a cookie-based `@supabase/ssr` server client (`getAll`/`setAll` on Astro cookies). The client stores the PKCE code verifier in cookies, so a server-side OAuth start + callback works without a browser client.
- `src/middleware.ts:4` protects only `PROTECTED_ROUTES = ["/dashboard"]`; `/` (`src/pages/index.astro` → `Welcome.astro` → `Topbar.astro`) is a public starter page.
- `scripts/smoke.mjs` signs up and signs in with e-mail/password against local Supabase (CI `smoke` job), then checks `/dashboard` and sign-out.
- No Google provider in `supabase/config.toml`; production Supabase (`eu-central-1`) has only the Email provider. Production Site URL is `https://bartbell.vercel.app`; preview wildcard redirect URL was added on 2026-12-20 (`context/deployment/deploy-plan.md`).
- One e-mail/password account exists on production (created 2026-12-20).

## Desired End State

- `/auth/signin` (Polish) shows a single "Zaloguj się przez Google" button. Signing in with Google lands the user on `/`; a first-time Google user gets an account automatically.
- An anonymous request to any page other than `/auth/signin` and `/auth/callback` redirects to `/auth/signin`. An anonymous request to any `/api/*` route outside `/api/auth/*` gets `401` with `{ error: { code: "unauthorized", message } }`.
- A signed-in user visiting `/auth/signin` is redirected to `/`. `/` shows a Polish start screen with their e-mail and a "Wyloguj" button. Sign-out lands on `/auth/signin`.
- `/dashboard`, `/auth/signup`, `/auth/confirm-email` and the password forms no longer exist. `POST /api/auth/signin` and `POST /api/auth/signup` still exist (test/local only). The production Supabase Email provider is disabled, so they cannot be used on production.
- CI `ci` and `smoke` pass; the smoke test covers the new redirects, the Google start redirect and the signed-in path via the password API.

Verify: CI green on the PR; on the Vercel preview and on production, a real Google sign-in reaches `/` and sign-out returns to `/auth/signin`.

### Key Discoveries:

- `src/lib/supabase.ts:9` — `createServerClient` with Astro cookie adapter; reuse it for `signInWithOAuth` and `exchangeCodeForSession`, which need the same request's cookies (PKCE verifier).
- `src/middleware.ts:21` — redirect logic to invert into a public allowlist.
- `scripts/smoke.mjs:43` — step list to update; it asserts `status` + `location` prefix, which suits a `302` to the Supabase authorize URL.
- `src/layouts/Layout.astro:3` uses `Banner.astro` + `config-status.ts` (keep). `Welcome.astro` and `Topbar.astro` are used only by `index.astro` (remove).
- `context/foundation/lessons.md` — JSON API errors must be `{ error: { code, message } }`, `code` in snake_case.
- `CLAUDE.md` hard rule — every API route exports `const prerender = false`.

## What We're NOT Doing

- No Google provider in local `supabase/config.toml`: Google sign-in is tested on Vercel previews and production only. Local dev and CI use the password API.
- No other identity providers. No account linking UI or account deletion.
- No `next`/return-to parameter after sign-in: the callback always goes to `/` (avoids an open redirect).
- No removal of the password API routes. They stay for CI/local, and the production Email provider is disabled in the Supabase dashboard.
- No content on `/` beyond greeting and sign-out (plans arrive with S-02/S-05).
- No translation of non-auth starter UI beyond what this change touches.

## Implementation Approach

Server-side OAuth with PKCE, reusing the existing SSR client. A POST route starts the flow and redirects to the Supabase authorize URL. A GET page route exchanges the `code` for a session cookie and redirects to `/`. The middleware switches from a protect-list to a public allowlist, so new pages from later slices are protected by default. UI changes are confined to the sign-in page and `/`.

## Critical Implementation Details

- **Callback origin.** Build `redirectTo` from the incoming request origin (`context.url.origin`), not from a hard-coded URL, so previews return to their own deployment. Each origin must match a Supabase Redirect URL entry (production URL and the preview wildcard).
- **Same-request cookies.** `exchangeCodeForSession` must run with the client created from the callback request, so the PKCE verifier cookie set during the start step is readable. Session cookies written via `setAll` must be on the redirect response (Astro `context.cookies` handles this when redirecting via `context.redirect`).

## Phase 1: Google sign-in flow and Polish sign-in page

### Overview

Add the OAuth start and callback routes and replace the sign-in page with a Polish Google-only screen. Remove the password UI pages.

### Changes Required:

#### 1. OAuth start route

**File**: `src/pages/api/auth/google.ts` (new)

**Intent**: Start Google sign-in: ask Supabase for the provider URL and redirect the browser there.

**Contract**: `export const prerender = false`; `POST` → `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${context.url.origin}/auth/callback` } })` → `302` to `data.url`. When Supabase is not configured or returns an error, redirect to `/auth/signin?error=<Polish message>`.

#### 2. OAuth callback

**File**: `src/pages/auth/callback.ts` (new)

**Intent**: Finish sign-in: exchange the one-time `code` for a session and land the user on `/`.

**Contract**: `export const prerender = false`; `GET` reads `code` (and the provider's `error`/`error_description` when the user cancels). Success: `exchangeCodeForSession(code)` → `302 /`. Missing code, provider error or exchange error → `302 /auth/signin?error=<Polish message>`, e.g. "Logowanie przez Google nie powiodło się. Spróbuj ponownie."

#### 3. Sign-in page (Polish, Google only)

**File**: `src/pages/auth/signin.astro`, new `src/components/auth/GoogleSignInButton.astro` (or inline form)

**Intent**: Sign-in screen with the app name, a short Polish line and one "Zaloguj się przez Google" button (form `POST /api/auth/google`). Show the `?error=` message with the existing `ServerError` styling. Remove the sign-up link.

**Contract**: No React island is needed (plain form POST). Page `lang` and texts in Polish.

#### 4. Remove password UI

**Files**: delete `src/pages/auth/signup.astro`, `src/pages/auth/confirm-email.astro`, `src/components/auth/SignInForm.tsx`, `src/components/auth/SignUpForm.tsx`, plus `FormField.tsx` and `PasswordToggle.tsx` and `SubmitButton.tsx` if unused afterwards (keep `ServerError.tsx` if reused).

**Intent**: Password sign-in disappears from the UI (FR-001: no password in the app).

**Contract**: `src/pages/api/auth/signup.ts` success redirect changes from `/auth/confirm-email` to `/auth/signin` (page no longer exists); `signin.ts` and `signup.ts` stay otherwise unchanged and gain `export const prerender = false`.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Type check passes: `npx astro check`
- Production build passes: `npm run build`
- `POST /api/auth/google` on the local dev server returns `302` with a `location` containing `/auth/v1/authorize?provider=google` and `redirect_to=http%3A%2F%2Flocalhost%3A4321%2Fauth%2Fcallback`
- `GET /auth/callback` without `code` returns `302` to `/auth/signin?error=`

#### Manual Verification:

- `/auth/signin` on a phone-sized viewport shows only the Polish Google button (and the error message when `?error=` is present)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Protect every route and add the start screen

### Overview

Switch the middleware to deny-by-default, make `/` the signed-in start screen, and remove the starter's public pages.

### Changes Required:

#### 1. Deny-by-default middleware

**File**: `src/middleware.ts`

**Intent**: Everything requires a session except the sign-in flow; API routes answer with JSON instead of a redirect; a signed-in user does not see the sign-in page.

**Contract**: replace `PROTECTED_ROUTES` with a public allowlist: exact `/auth/signin`, `/auth/callback`, and prefix `/api/auth/`. Anonymous + non-public path: if it starts with `/api/` → `Response.json({ error: { code: "unauthorized", message: "Wymagane logowanie" } }, { status: 401 })`, else `302 /auth/signin`. Signed-in + `/auth/signin` → `302 /`. `context.locals.user` handling is unchanged.

#### 2. Start screen at `/`

**File**: `src/pages/index.astro`; delete `src/pages/dashboard.astro`, `src/components/Welcome.astro`, `src/components/Topbar.astro`

**Intent**: Polish start screen for signed-in users: app name, "Zalogowano jako <e-mail>", "Wyloguj" button (form `POST /api/auth/signout`). Mobile-first layout using existing `Layout.astro`.

**Contract**: page reads `Astro.locals.user` (always set here thanks to the middleware).

#### 3. Sign-out target

**File**: `src/pages/api/auth/signout.ts`

**Intent**: After sign-out, land on the sign-in screen directly instead of bouncing through `/`.

**Contract**: redirect `/` → `/auth/signin`; add `export const prerender = false`.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Type check passes: `npx astro check`
- Production build passes: `npm run build`
- Anonymous `GET /` and `GET /anything` return `302` to `/auth/signin`; anonymous `GET /api/anything` returns `401` with body `{"error":{"code":"unauthorized",...}}`

#### Manual Verification:

- Locally (password API + local Supabase), the signed-in `/` shows the Polish start screen with the e-mail, and "Wyloguj" lands on `/auth/signin`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Smoke test and docs

### Overview

Make the CI smoke test cover the new behaviour and update agent/human docs that describe the old flow.

### Changes Required:

#### 1. Smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Keep a signed-in path in CI (via the password API) and assert the new access rules.

**Contract**: steps:
- `/auth/signin` returns 200.
- Anonymous `/` returns 302 to `/auth/signin`.
- Anonymous `/api/does-not-exist` returns 401.
- `POST /api/auth/google` returns 302 to the Supabase authorize URL.
- Signup via API returns 302 to `/auth/signin`.
- Wrong password returns 302 to `/auth/signin?error=`.
- Correct password returns 302 to `/`.
- Signed-in `/` returns 200.
- Signed-in `/auth/signin` returns 302 to `/`.
- Sign-out returns 302 to `/auth/signin`.
- `/` after sign-out returns 302 to `/auth/signin`.

Update the header comment.

#### 2. Docs

**Files**: `CLAUDE.md` (§Auth flow; `AGENTS.md` is a symlink), `README.md` (§Auth routes)

**Intent**: Describe the Google-only UI, the public allowlist in `src/middleware.ts`, `/` as the protected start page, and the password API kept for CI/local only.

**Contract**: replace mentions of `PROTECTED_ROUTES` and `src/pages/dashboard.astro`; README auth table lists `/auth/signin`, `/auth/callback`, `/api/auth/google`, `/` and the test-only password API.

### Success Criteria:

#### Automated Verification:

- Smoke passes locally: `BASE_URL=http://localhost:4321 npm run smoke` (dev server + local Supabase)
- CI `ci` and `smoke` jobs pass on the PR

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Google/Supabase configuration and preview/production verification

### Overview

Manual configuration outside the repo, then end-to-end verification with a real Google account.

### Changes Required:

#### 1. Google Cloud (user)

**Intent**: Create the OAuth client Supabase uses.

**Contract**: OAuth consent screen (External, app name Bartbell, test users or published). Web OAuth client with Authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. Client ID and secret go only into the Supabase dashboard, never into the repo or the chat.

#### 2. Supabase production project (user)

**Intent**: Enable Google, disable password sign-in on production, allow the callback URLs.

**Contract**:
- Authentication → Sign In / Providers: Google enabled with the client ID and secret.
- Email provider disabled.
- URL Configuration → Redirect URLs include `https://bartbell.vercel.app/**` and the existing preview wildcard.

#### 3. Deployment record

**File**: `context/deployment/deploy-plan.md`

**Intent**: Record that production auth is Google-only and the Email provider is disabled.

**Contract**: one row/note under "Deployed state".

### Success Criteria:

#### Automated Verification:

- Production after merge: anonymous `https://bartbell.vercel.app/` returns `302` to `/auth/signin`

#### Manual Verification:

- On the PR's Vercel preview: Google sign-in completes and lands on `/` with the Google e-mail; "Wyloguj" returns to `/auth/signin`
- Cancelling on the Google consent screen returns to `/auth/signin` with the Polish error message
- On production after merge: Google sign-in with the same Gmail as the existing e-mail account reaches `/`, and a second Google account creates a new user (visible in Supabase → Users)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None (no unit test runner in the repo; out of scope).

### Integration Tests:

- `scripts/smoke.mjs` against `astro dev` + local Supabase in CI: access rules, Google start redirect, signed-in path via the password API.

### Manual Testing Steps:

1. On the PR preview, open `/` → redirected to `/auth/signin` → "Zaloguj się przez Google" → pick an account → lands on `/` with the e-mail.
2. Open `/auth/signin` while signed in → redirected to `/`.
3. "Wyloguj" → `/auth/signin`; `/` redirects again.
4. Start Google sign-in and cancel → `/auth/signin` with the Polish error.

## Performance Considerations

The middleware already calls `supabase.auth.getUser()` per request. Unchanged.

## Migration Notes

- The existing production e-mail account: when the user signs in with Google using the same verified e-mail, Supabase links the identities automatically. Once the Email provider is disabled, password sign-in on production stops working by design.
- Rollback: `npx vercel rollback` restores the previous production deployment. If production must accept passwords again, re-enable the Email provider in Supabase.

## References

- Roadmap: `context/foundation/roadmap.md` (S-01)
- PRD: `context/foundation/prd.md` (FR-001, §Access Control)
- Deployed state: `context/deployment/deploy-plan.md`
- SSR client: `src/lib/supabase.ts:5`; middleware: `src/middleware.ts:6`; smoke: `scripts/smoke.mjs:43`

## Deviations

Recorded after the implementation review (`reviews/impl-review.md`, 2026-12-27).

During implementation (outside the plan text, all benign):
- `eslint.config.js` ignores `.claude/**` (agent tooling, approved in phase 1).
- `src/pages/api/auth/signup.ts` error redirects point to `/auth/signin` (the planned deletion of `/auth/signup` would otherwise break them).
- `scripts/smoke.mjs` gained `locationExact` / `locationIncludes` matchers to assert the planned steps precisely.
- `README.md` email-confirmation note reworded for the password API.

Review fixes (after merge of PR #4):
- F1: sign-in errors travel as fixed codes mapped in `src/lib/auth-errors.ts`; unknown `?error=` text is not rendered.
- F2: middleware uses an exact public allowlist; the password API returns 404 unless `ALLOW_PASSWORD_AUTH=true` (CI/local only).
- F3: `Layout.astro` renders `lang="pl"`.
- F4: middleware logs `getUser()` errors other than a missing session.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Google sign-in flow and Polish sign-in page

#### Automated

- [x] 1.1 Lint passes: `npm run lint` — 2a11169
- [x] 1.2 Type check passes: `npx astro check` — 2a11169
- [x] 1.3 Production build passes: `npm run build` — 2a11169
- [x] 1.4 `POST /api/auth/google` returns 302 to the Supabase Google authorize URL with the local callback — 2a11169
- [x] 1.5 `GET /auth/callback` without `code` returns 302 to `/auth/signin?error=` — 2a11169

#### Manual

- [x] 1.6 `/auth/signin` on a phone-sized viewport shows only the Polish Google button and the error message — 2a11169

### Phase 2: Protect every route and add the start screen

#### Automated

- [x] 2.1 Lint passes: `npm run lint` — 73da4b3
- [x] 2.2 Type check passes: `npx astro check` — 73da4b3
- [x] 2.3 Production build passes: `npm run build` — 73da4b3
- [x] 2.4 Anonymous pages redirect to `/auth/signin` and anonymous `/api/*` returns 401 JSON — 73da4b3

#### Manual

- [x] 2.5 Signed-in `/` shows the Polish start screen and "Wyloguj" lands on `/auth/signin` — 73da4b3

### Phase 3: Smoke test and docs

#### Automated

- [x] 3.1 Smoke passes locally against dev server + local Supabase — 65815a5
- [x] 3.2 CI `ci` and `smoke` jobs pass on the PR — 65815a5

### Phase 4: Google/Supabase configuration and preview/production verification

#### Automated

- [x] 4.1 Production anonymous `/` returns 302 to `/auth/signin` — 8b1324d

#### Manual

- [x] 4.2 Google sign-in on the PR preview lands on `/` and sign-out returns to `/auth/signin` — 441306c
- [x] 4.3 Cancelling Google consent returns to `/auth/signin` with the Polish error — 441306c
- [x] 4.4 Production Google sign-in works for the existing Gmail and creates a new user for a second account — 8b1324d
