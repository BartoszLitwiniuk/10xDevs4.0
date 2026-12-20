---
project: bartbell
researched_at: 2026-12-20
recommended_platform: Vercel
runner_up: Cloudflare Workers
context_type: mvp
tech_stack:
  language: TypeScript
  framework: Astro 7 (SSR) + React 19
  runtime: Node.js 26 (Vercel Functions, Fluid compute)
---

## Recommendation

**Deploy on Vercel (Hobby plan, functions in `fra1`).**

Vercel scored highest on the agent-friendly criteria (5/5 Pass) and costs $0 at Bartbell's scale (a handful of users, 10k–100k requests/month), matching the "minimise cost" interview answer. Its decisive advantage over the scaffolded Cloudflare Workers target is the plan-import request: a Vercel function may run 60–300 s with ordinary Node semantics, while Cloudflare's free plan caps CPU at 10 ms per request. The user chose Vercel over Cloudflare after the anti-bias cross-check. Single-region use (Poland) and external Supabase mean edge distribution and co-located databases carry no weight.

Interview answers: persistent connections: don't know (the PRD excludes realtime and background jobs, so no hard filter); priority: minimise cost; prior platform familiarity: none; geography: single region; managed services: external providers fine (Supabase).

## Platform Comparison

Scoring: Pass = 2, Partial = 1, Fail = 0. Research date: 2026-12-20.

| Platform | CLI-first | Managed/Serverless | Agent-readable docs | Stable deploy API | MCP / Integration | Total | Est. cost | ~60 s import request |
|---|---|---|---|---|---|---|---|---|
| Vercel | Pass | Pass | Pass | Pass | Pass | 10 | $0 (Hobby) | OK — function limit 300 s |
| Cloudflare Workers | Pass | Pass | Pass | Partial | Pass | 9 | $0 / $5 | OK if client stays connected; 10 ms CPU on Free |
| Railway | Partial | Pass | Pass | Partial | Pass | 8 | ~$5 | OK — up to 15 min |
| Render | Partial | Pass | Pass | Pass | Partial | 8 | $0 (sleeps, ~1 min cold start) / $7 | OK — up to 100 min |
| Netlify | Partial | Partial | Pass | Pass | Pass | 8 | $0; EU region needs Pro ($20) | At the hard 60 s limit |
| Fly.io | Pass | Partial | Pass | Partial | Partial | 7 | ~$0–1 | Risk: stalled streams reset after ~30 s |

- **Vercel** — CLI covers deploy, rollback, promote and logs (`--follow` live tail is deprecated; Hobby keeps 1 h of runtime logs). Fluid compute is GA. `llms.txt` and `.md` docs pages. Official remote MCP (`mcp.vercel.com`) on all plans with Claude Code support. `@astrojs/vercel` 12.0.2 supports Astro 7.
- **Cloudflare Workers** — strongest CLI (`wrangler deploy/rollback/tail`) and the stack's scaffolded target. Partial on deploy stability: installed `@astrojs/cloudflare` 13.7.0 targets Astro 6 and must move to 15.0.0, and Pages is no longer supported by the adapter. Free plan: 10 ms CPU per request.
- **Railway** — rollback documented only in the dashboard; builder (Nixpacks → Railpack) and config format (`railway.json` → `.railway/railway.ts`) are both being migrated. EU (Amsterdam) only on paid plans.
- **Render** — no CLI rollback (API/dashboard; rollback also disables auto-deploy). Free instances sleep after 15 min with ~1 min cold start. MCP can only act on existing services; Blueprint tools are early access.
- **Netlify** — synchronous functions hard-capped at 60 s; function region outside `cmh` (Ohio) is Pro-only; each production deploy costs 15 of 300 free monthly credits.
- **Fly.io** — containers with auto-stop, not serverless; hosted MCP is beta; Warsaw region deprecated and a 2027 region consolidation (to 6 regions) is underway.

### Shortlisted Platforms

#### 1. Vercel (Recommended)

Full marks on all five criteria, $0 on Hobby, Node 26 supported (and the default), and the 60 s plan import fits comfortably via `maxDuration`. The cost is a one-time migration away from the Cloudflare scaffold (adapter swap, `wrangler.jsonc` removal, CI preview/smoke rework).

#### 2. Cloudflare Workers

Zero migration (already scaffolded) and $0, but the free plan's 10 ms CPU limit and the cancellation of in-flight work on client disconnect put the core import flow at risk; the adapter must be upgraded to 15.0.0 regardless. Remains the fallback if Vercel's Hobby terms or account-pause behaviour become a problem.

#### 3. Railway

Always-on Node container handles long requests with no redesign, at ~$5/month. Ranked below Cloudflare on cost and on agent operability (no CLI rollback, builder/config migrations in flight).

## Anti-Bias Cross-Check: Vercel

### Devil's Advocate — Weaknesses

1. **Whole-account pause on overage.** Hobby has no pay-as-you-go: exceeding any included limit (1M invocations, 4 CPU-h, 360 GB-h memory, 100 GB transfer) pauses the account with 503s until the next cycle. A retry loop or bot traffic during a workout would block set logging — directly against the "saved workout never lost" guardrail.
2. **Default region is `iad1` (Washington, D.C.).** If `fra1` is not set, every Supabase round-trip crosses the Atlantic; a request with 2–3 queries plus auth adds hundreds of ms to "add a set", breaking the "a few seconds per set" guardrail.
3. **Migration debt from the Cloudflare scaffold.** `astro.config.mjs` (adapter), `wrangler.jsonc`, the `wrangler` dev dependency, the CI smoke job (runs `astro preview`), `CLAUDE.md`/`AGENTS.md`, `README.md` and `tech-stack.md` all assume Cloudflare. Half-done migration leaves agents following stale instructions.
4. **Weak post-hoc debugging on Hobby.** Runtime logs are kept for 1 hour and live tail (`vercel logs --follow`) is deprecated; an intermittent import failure noticed the next day leaves no trace.
5. **Hobby terms: "personal or non-commercial use" only.** A private app for friends appears to fit, but "commercial" is undefined; any future monetisation forces Pro ($20/month).

### Pre-Mortem — How This Could Fail

The team switched to Vercel in the first week but kept the Vercel GitHub integration's default behaviour, so every push to `main` deployed even when CI failed. Region was left at `iad1`; logging a set took 1.5 s and friends went back to their spreadsheets. The CI smoke job still called `astro preview`, which stopped working after the adapter swap, so it was disabled "temporarily" and never restored — the auth regression it would have caught shipped two weeks later. The import endpoint had no `maxDuration`, so long plans hit the default limit until someone read the docs. Supabase and Vercel env vars drifted (set in GitHub secrets but not in the Vercel project), producing an anonymous-only production for a day. Finally, a buggy client retry loop during a gym session burned through the Hobby allowance and Vercel paused the account; with 1 h log retention, the cause was found only after the pause lifted. None of these were Vercel defects — each was an unexamined default carried over from the Cloudflare scaffold or left unset.

### Unknown Unknowns

- **Two deploy paths can coexist.** The Vercel GitHub app deploys on every push independently of GitHub Actions; unless disabled (or deploys run from Actions with `vercel deploy --prebuilt`), a red CI does not block production.
- **`astro preview` with `@astrojs/vercel` is not documented** in the adapter guide (unverified whether it works); the CI smoke job that runs the production preview likely needs `vercel build` + `vercel dev`/a preview deployment instead.
- **Environment variables live in the Vercel project**, separately for Production / Preview / Development, not in GitHub secrets; `astro:env/server` reads them at runtime. Use `vercel env pull` locally.
- **Region and duration are configured in different places:** `maxDuration` via the adapter (`vercel({ maxDuration: 60 })`), the function region via `vercel.json` `regions` / project settings — the Astro adapter guide documents no region option. The Supabase project should also be in an EU region (Frankfurt).
- **Hobby rollback only reaches the previous production deployment**, and rollback never reverts Supabase migrations or env vars. Preview deployments are public URLs unless Deployment Protection is enabled.

## Operational Story

- **Preview deploys**: the Vercel GitHub integration builds every PR/branch into a unique preview URL automatically; enable Vercel Authentication (Deployment Protection) so previews are not public. Preview env vars come from the Vercel "Preview" environment.
- **Secrets**: `SUPABASE_URL`, `SUPABASE_KEY` and the LLM API key live in Vercel project environment variables (`vercel env add <NAME> production|preview`); CI-only tokens (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`) live in GitHub Actions secrets. Rotate by updating the env var and redeploying (env changes apply only to new deployments).
- **Rollback**: `vercel rollback` (Hobby: to the previous production deployment only), undo with `vercel promote <deployment-url>`; takes seconds. Database migrations and env vars are not rolled back.
- **Approval**: a human approves promotion to production (merge to `main`), rotating Supabase/LLM keys, and any destructive Supabase migration. An agent may create preview deployments, read logs and deployment status, and run `vercel env pull` unattended.
- **Logs**: `vercel logs <deployment-url>` and `vercel inspect <deployment-url> --logs` for build output (read-only); Vercel MCP (`https://mcp.vercel.com`) exposes deployments and logs to the agent. Hobby retains runtime logs for 1 hour.

## Risk Register

| Risk | Source | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| Account paused on Hobby overage blocks set logging | Devil's advocate | L | H | Cap client retries (no automatic loops); watch Usage page weekly; Pro ($20) is the escape hatch. |
| Functions run in `iad1`, slow Supabase round-trips | Devil's advocate | M | H | Set `"regions": ["fra1"]` in `vercel.json` before first deploy; create the Supabase project in Frankfurt; verify with a timing check on "add set". |
| Production deploys bypass red CI | Unknown unknowns | M | M | Disable Git auto-deploy for production and deploy from GitHub Actions after lint/check/build/smoke pass, or require CI checks before merging to `main`. |
| CI smoke job breaks after adapter swap (`astro preview`) | Unknown unknowns | H | M | Rewrite the smoke job to run against a Vercel preview deployment URL (`BASE_URL`) instead of a local preview. |
| Plan import exceeds function duration | Research finding | L | H | Set `vercel({ maxDuration: 60 })` (Hobby allows up to 300 s); measure on a real plan in milestone 1 per `tech-stack.md`. |
| Env vars missing in Vercel environments → anonymous-only app | Pre-mortem | M | M | Add Supabase/LLM vars to Production and Preview via `vercel env add`; smoke test asserts that a protected route redirects only when signed out. |
| 1 h log retention hides intermittent failures | Devil's advocate | M | M | Log import failures (no plan text) to a Supabase table or return error codes the UI surfaces; investigate within the hour via `vercel logs`. |
| Hobby non-commercial clause | Devil's advocate | L | M | Keep Bartbell private and unmonetised; move to Pro before any commercial use. |
| Stale Cloudflare instructions mislead agents | Devil's advocate | H | M | In the migration change, update `CLAUDE.md`/`AGENTS.md`, `README.md`, `tech-stack.md` (`deployment_target`) and remove `wrangler.jsonc`/`wrangler`. |

## Getting Started

1. Swap the adapter (Astro 7.5.2 + `@astrojs/vercel` 12.0.2, peer `astro ^7.0.0`): `npx astro add vercel`, then remove `@astrojs/cloudflare`, `wrangler` and `wrangler.jsonc`, and set `adapter: vercel({ maxDuration: 60 })` in `astro.config.mjs`.
2. Pin the function region: add `vercel.json` with `{ "regions": ["fra1"] }`. Node 26 is Vercel's default; optionally add `"engines": { "node": "26.x" }` to `package.json` to match `.nvmrc`.
3. Link and configure the project: `npx vercel@69 login`, `npx vercel link`, then `npx vercel env add SUPABASE_URL production` and `npx vercel env add SUPABASE_KEY production` (repeat for `preview`); `npx vercel env pull .env.local` for local dev.
4. First deploy: `npx vercel` (preview URL), verify sign-in and a protected-route redirect, then `npx vercel --prod`.
5. Update CI: decide the single production deploy path (GitHub Actions with `vercel build` + `vercel deploy --prebuilt --prod` and `VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID` secrets, or Git integration gated by required checks), and repoint the smoke job at the preview URL.

## Out of Scope

The following were not evaluated in this research:
- Docker image configuration
- CI/CD pipeline setup
- Production-scale architecture (multi-region, HA, DR)
