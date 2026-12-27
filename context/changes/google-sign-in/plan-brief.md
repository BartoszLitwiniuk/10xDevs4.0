# Logowanie kontem Google i przekierowanie niezalogowanych — Plan Brief

> Full plan: `context/changes/google-sign-in/plan.md`

## What & Why

Roadmap item S-01 (milestone M-1). FR-001 requires sign-in with an existing external identity provider account, with no password in the app, and the first sign-in creates the account. PRD §Access Control requires that an anonymous user sees only the sign-in screen and every other path redirects there.

## Starting Point

The app has the starter's e-mail/password sign-in (forms + `/api/auth/*`), a cookie-based Supabase SSR client and a middleware that protects only `/dashboard`; `/` is a public starter page. The CI smoke test signs in with a password against local Supabase.

## Desired End State

`/auth/signin` is a Polish screen with one "Zaloguj się przez Google" button. Google sign-in lands on `/`, a Polish start screen with the user's e-mail and "Wyloguj". Every other page redirects anonymous users to sign-in, and `/api/*` answers 401 JSON. Password sign-in is gone from the UI and disabled on production, but still works locally and in CI for the smoke test.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Password sign-in | Hidden from UI; API kept for CI/local; production Email provider disabled | Meets FR-001 for users while keeping CI's signed-in-path test (Google cannot run in CI). |
| What `/` is | Protected Polish start screen (greeting + sign-out); `/dashboard` and starter welcome removed | One home that S-02/S-05 will fill. |
| UI language | Polish | Users are the author and gym friends (Polish PRD). |
| Local Google testing | None; Google verified on Vercel preview and production | No Google secrets locally or in `config.toml`. |
| Access model | Public allowlist: `/auth/signin`, `/auth/callback`, `/api/auth/*` | New pages from later slices are protected by default. |
| Anonymous API calls | 401 `{ error: { code: "unauthorized", message } }` | Matches `lessons.md` JSON error rule; redirects make no sense for fetch. |
| After sign-in | Always `/`, no `next` parameter | Avoids an open redirect; only one destination exists today. |
| Callback URL | Built from the request origin | Previews return to their own deployment. |

## Scope

**In scope:**
- OAuth start (`POST /api/auth/google`) and callback (`GET /auth/callback`).
- Polish sign-in page and start screen.
- Deny-by-default middleware.
- Removal of the password UI pages.
- Smoke test and docs updates.
- Manual Google/Supabase configuration and preview/production checks.

**Out of scope:**
- Other identity providers.
- Google in local Supabase.
- Account linking UI.
- A return-to parameter.
- Any app content on `/`.
- Removing the password API.

## Architecture / Approach

Server-side OAuth with PKCE using the existing `@supabase/ssr` client:

1. The sign-in form POSTs to `/api/auth/google`.
2. The route calls `signInWithOAuth`, which sets the verifier cookie, then redirects to Supabase and on to Google.
3. Google returns to Supabase, which redirects to `/auth/callback?code=…`.
4. The callback calls `exchangeCodeForSession`, which sets the session cookies, then redirects to `/`.

The middleware switches from a protect-list to a public allowlist.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Google flow + Polish sign-in | OAuth routes, Google-only sign-in page, password UI removed | Callback cookie handling (PKCE verifier) |
| 2. Protect every route + start screen | Deny-by-default middleware, `/` start screen, sign-out → sign-in | Allowlist missing a needed public path |
| 3. Smoke + docs | CI covers redirects, Google start, signed-in path | Smoke drift vs new routes |
| 4. Config + preview/prod verification | Google client, Supabase provider, Email disabled, real sign-in checks | Redirect URL mismatch between origins and Supabase allowlist |

**Prerequisites:** Google Cloud account to create an OAuth client and access to the Supabase dashboard. Phase 4 manual steps are done by the user; secrets never enter the repo or the chat.
**Estimated effort:** ~1–2 sessions across 4 phases (Phase 4 mostly manual configuration).

## Open Risks & Assumptions

- Assumes Supabase auto-links the existing e-mail account with Google sign-in for the same verified Gmail. If it does not, the old account stays orphaned (harmless).
- Google consent screen in "Testing" mode allows only listed test users. Friends need to be added, or the app published.
- Preview deployments are behind Vercel Authentication. Testing Google on a preview requires being signed in to Vercel first.

## Success Criteria (Summary)

- A real Google account signs in on production and lands on `/`, and a new Google user gets an account automatically.
- An anonymous visitor cannot reach anything but the sign-in screen.
- CI stays green with the signed-in path still tested.
