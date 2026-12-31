# First deploy of Bartbell to Vercel

## Context

`context/foundation/infrastructure.md` (2026-12-20) chose **Vercel Hobby, functions in `fra1`**, over the scaffolded Cloudflare Workers target, mainly because plan import needs about 60 s per request and Cloudflare Free allows 10 ms of CPU. The repo is still wired for Cloudflare: `@astrojs/cloudflare` in `astro.config.mjs`, plus `wrangler.jsonc`, the `wrangler` devDependency, `.dev.vars`, a CI smoke job that runs `astro preview`, and docs that say "Cloudflare". `tech-stack.md` still says `deployment_target: cloudflare-pages`.

Goal: move the app to the Vercel adapter, deploy it (first a preview, then production), and connect the existing hosted Supabase. Then make GitHub the single deploy path: the Vercel Git integration, with `main` protected by required CI checks. Finally, update docs and contracts so agents don't follow outdated Cloudflare instructions. The approved plan is saved to `context/deployment/deploy-plan.md`.

Decisions you made: a hosted Supabase project **already exists**. Deploy path: **Vercel Git integration + required checks**. **Fix the CI smoke job in this change.**

Versions checked: `@astrojs/vercel` 12.0.2 (peer `astro ^7.0.0`), `vercel` CLI 69.6.0, Node 26 (`.nvmrc` 26.13.0).

## Step 1: Code migration (agent, local; always run `nvm use` first)

1. Swap the adapter:
   - Run `npm install @astrojs/vercel@^12.0.2`, then `npm uninstall @astrojs/cloudflare wrangler`.
   - In `astro.config.mjs`, use `import vercel from "@astrojs/vercel"` and `adapter: vercel({ maxDuration: 60 })`. Keep the `env.schema` unchanged: `astro:env/server` reads Vercel env vars at runtime.
2. Delete `wrangler.jsonc`. Ignore the leftover `.wrangler/`. In `.gitignore`, replace the `# cloudflare` block with `.vercel/` and `.env*.local`, and keep `.dev.vars` ignored in case old copies are still around.
3. Add `vercel.json`: `{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["fra1"] }`.
4. In `package.json`, add `"engines": { "node": "26.x" }`.
5. Local checks: `npm run lint`, `npx astro check`, `npm run build`. Rerun the build once if Vite dependency optimization fails. Confirm that `.vercel/output/` appears.
6. Smoke script: rewrite the comment in `scripts/smoke.mjs` so it no longer mentions Cloudflare. The test logic stays the same.

## Step 2: CI rework (`.github/workflows/ci.yml`)

- **ci job**: no changes besides the build itself now using the Vercel adapter.
- **smoke job**: replace `npm run preview` (`astro preview` is not documented for `@astrojs/vercel`).
  - First, check locally whether `astro preview` works with the new adapter. If it does, keep it.
  - If it doesn't, the job runs `npm run build` (to prove the production build works), then starts `npx astro dev --port 4321` against the local Supabase and runs `BASE_URL=http://localhost:4321 npm run smoke`. Write `.env` only and drop `cp .env .dev.vars`.
  - Rename the step to "Run smoke test against local server".
- This job never touches the production Supabase. It creates test accounts, so it must not run against production.

## Step 3: Manual gates (you do these; the agent waits)

1. **Vercel account** (Hobby) logged in with GitHub. Run `! npx vercel@69 login` in this session.
2. **Supabase**: from the hosted project, have `SUPABASE_URL` and the anon/publishable `SUPABASE_KEY` ready. Check the project's region; Frankfurt is recommended. If it isn't in Frankfurt, note it as a known risk (latency).
3. **Supabase Auth → URL Configuration**: after the first deploy, set the Site URL to the production domain (`https://<project>.vercel.app`) and add `https://*-<team>.vercel.app/**` to the Redirect URLs (for previews).

## Step 4: Link the project and set secrets (agent runs, you provide values)

1. `npx vercel@69 link`: create the project `bartbell` on your personal scope. This creates `.vercel/project.json`, which is ignored by git.
2. Env vars, entered interactively by you so the values never appear in the conversation:
   - `! npx vercel@69 env add SUPABASE_URL production` and `... preview`
   - `! npx vercel@69 env add SUPABASE_KEY production` and `... preview`
   - The LLM key is not needed yet; it comes in the import milestone.
3. `npx vercel@69 env ls`: the agent checks that 4 entries are listed, without reading their values.

## Step 5: First deploy (CLI)

1. **Preview**: run `npx vercel@69` and record the preview URL.
2. Verify the preview (read-only, no account creation):
   - `curl -sI <url>/` returns 200.
   - `curl -sI <url>/dashboard` returns 302 with `location: /auth/signin`.
   - `curl -sI <url>/auth/signin` returns 200.
   - In a browser, you sign in with a real account and `/dashboard` renders. This confirms the env vars work; otherwise the app runs anonymous-only.
   - If the preview is behind Vercel Authentication, verify through the browser while logged in to Vercel, or use `vercel curl`.
3. `npx vercel@69 inspect <url>`: confirm the function region is `fra1`.
4. **Production**: run `npx vercel@69 --prod` **only after you approve**. Then repeat the 3 curl checks against `https://<project>.vercel.app`.

## Step 6: Single deploy path (Git integration + checks)

1. `npx vercel@69 git connect` (or Dashboard → Settings → Git) links `BartoszLitwiniuk/10xDevs4.0`. Production branch: `main`. PRs get previews.
2. In the Vercel dashboard (you do this), Deployment Protection: turn on Vercel Authentication for previews.
3. Protect `main` on GitHub. The agent proposes the commands and you approve:
   `gh api -X PUT repos/BartoszLitwiniuk/10xDevs4.0/branches/main/protection` with required checks `ci` and `smoke`, PRs required, and admin enforcement off so a solo dev can still push in an emergency. Caveat: a direct push to `main` would still deploy. The rule is to merge only through a PR.
4. The CI secrets `SUPABASE_URL`/`SUPABASE_KEY` in GitHub stay in place; the `ci` job's build uses them. No `VERCEL_TOKEN` is needed.

## Step 7: Docs and contracts (same change)

- `CLAUDE.md` + `AGENTS.md`:
  - Replace "on Cloudflare Workers" with "on Vercel (Hobby, fra1)".
  - Env: `.env` from `.env.example`, or `vercel env pull .env.local`.
  - Deploy: push/merge to `main` (Vercel Git); manually `npx vercel` / `npx vercel --prod`; rollback with `npx vercel rollback`.
  - Remove `.dev.vars` from the hard rules.
- `README.md`: Tech stack, `.dev.vars` setup, the `wrangler.jsonc` line in the tree, the Deployment section, and the smoke/CI description.
- `context/foundation/tech-stack.md`: set `deployment_target: vercel`, and in the narrative change "Cloudflare Pages" to Vercel, with a pointer to `infrastructure.md`.
- `.env.example`: no change.
- Create `context/deployment/deploy-plan.md`: a copy of this approved plan, plus a "Deployed state" section (production URL, preview URL, region, which env vars are set in which environment, date, deploy path).

## Step 8: Commit

Work on branch `chore/vercel-deploy` and open a PR to `main`. That PR is the first test of the Git integration: a Vercel preview plus green `ci`/`smoke`. You merge it, which triggers the production deploy from `main`. The commit message ends with the Co-Authored-By line.

## Verification (end-to-end)

- Locally: `npm run lint`, `npx astro check` and `npm run build` pass. The smoke test passes against the local server with local Supabase (`npx supabase start`).
- On the PR: `ci` and `smoke` are green, and the Vercel bot posts a preview URL.
- In production after the merge: `/` returns 200, `/dashboard` returns 302 to `/auth/signin`, and a real sign-in shows `/dashboard`. `vercel inspect` shows `fra1`, and `vercel logs <prod-url>` shows no errors.
- Rollback check (read-only): `npx vercel@69 ls --prod` lists the deployment that `vercel rollback` could return to.

## Out of scope

Plan import / LLM key, Google OAuth (FR-001: the app currently has email+password from the starter), Vercel MCP, monitoring and usage alerts.

## Execution notes

- 2026-12-20: `astro preview` exits immediately with `@astrojs/vercel` ("Preview server process exited before becoming ready"), so the CI smoke job runs `astro dev --background` against local Supabase. The local smoke run passed 8/8.
- Build output: `.vercel/output/functions/_render.func/.vc-config.json` has `runtime: nodejs26.x` and `maxDuration: 60`. The region comes from `vercel.json` (`fra1`).
- The `preview` npm script was removed (not supported by the adapter).

## Deployed state

| Item | Value |
|---|---|
| Date | 2026-12-20 |
| Vercel project | `bartbell` (Hobby, personal scope) |
| Production URL | https://bartbell.vercel.app |
| First deployment | `bartbell-5c78esxz2-bartbell.vercel.app` (CLI deploy from branch `chore/vercel-deploy`, commit `4f626ae`) |
| Function region | `fra1` (confirmed by `vercel inspect`: `λ _render [fra1]`) |
| Env vars (Production) | `SUPABASE_URL`, `SUPABASE_KEY`, `OPENAI_API_KEY` (Secret; `OPENAI_API_KEY` added 2026-12-28 for plan import) |
| Env vars (Preview) | `SUPABASE_URL`, `SUPABASE_KEY`, `OPENAI_API_KEY` (Secret), same Supabase project as production |
| Database migrations (production Supabase) | `20261228120000_plan_import` applied 2026-12-28 with `npx supabase db push` (change `plan-import`): `plans`, `plan_days`, `plan_exercises`, `import_failures`, `create_plan`; `20261231120000_plan_delete` applied 2026-12-31 (change `plan-list-and-delete`): DELETE grant and owner policy on `plans`; `20261231173000_workout_set_logging` applied 2026-12-31 (change `workout-set-logging`): `workouts`, `workout_sets` |
| Deployment Protection | Vercel Authentication on by default: deployment URLs redirect to Vercel SSO; the production alias is public |
| Current production | `bartbell-lyzf5bwjg-bartbell.vercel.app`: the first deployment from `main` via Vercel Git (merge of PR #1, `978e4f2`), region `fra1` |
| Deploy path | Vercel Git integration with `BartoszLitwiniuk/10xDevs4.0` (public repo): every PR gets a preview, merge to `main` deploys production. `main` is protected: PR required (0 approvals), required checks `ci` + `smoke` (strict), no force-push or deletion, `enforce_admins: false` |
| Supabase region | `eu-central-1` (Frankfurt), the same region as the Vercel functions (`fra1`) |
| Sign-in check | 2026-12-20: user created an account, signed in, `/dashboard` renders on production |
| Auth providers (production Supabase) | Since 2026-12-27 (change `google-sign-in`): **Google only**. The Google OAuth client lives in Google Cloud and its credentials are only in the Supabase dashboard. The Email provider is **disabled**; the password API works only against local Supabase (CI smoke, local dev). Redirect URLs: `https://bartbell.vercel.app/**`, `https://bartbell-*-bartbell.vercel.app/**`, `https://bartbell-git-*-bartbell.vercel.app/**` |

### Deviation from plan

The plan was preview first, then `--prod` after approval. `vercel deploy` (without `--prod`) was **automatically assigned to production** because it was the project's first deployment. Vercel documents this behaviour; later deployments are previews. The verification checks were then run against production: `/` 200, `/dashboard` 302 → `/auth/signin`, `/auth/signin` 200.

### Incident: Invalid API key

The first production deployment answered sign-up with `Invalid API key`: the wrong value had been entered for `SUPABASE_KEY`. Sensitive Vercel variables can't be read back (`env pull` returns a placeholder), so the user replaced the key (`env rm` + `env add`, Production and Preview) and production was redeployed. Check without creating an account: POST `/api/auth/signin` with a non-existent e-mail returns `Invalid login credentials`, which means the key is accepted by Supabase.

### CI fix

The first `smoke` run on PR #1 failed before the app started: `supabase/setup-cli` with `version: latest` installed Supabase CLI v3, which rejects `[inbucket]` in `supabase/config.toml`. Fix: pin the CLI in CI to `2.122.0` (the same version as the `supabase` devDependency). Upgrading to CLI v3 is a separate change that includes migrating `config.toml` (`inbucket` → `local_smtp`).

### Repository visibility

The repo was made public by the user (2026-12-20), because GitHub Free offers branch protection only for public repos.

### Final verification (2026-12-20, after merging PR #1)

- Production from the Vercel Git integration: `/` 200, `/dashboard` 302 → `/auth/signin`, `/auth/signin` 200, sign-in probe with a non-existent account → `Invalid login credentials` (key OK), `λ _render [fra1]`, no errors in `vercel logs`.
- Deployment Protection (Vercel Authentication) enabled for previews; preview Redirect URL added in Supabase Auth.
- Rollback: `npx vercel rollback` (Hobby: to the previous production deployment, `bartbell-np72nl7w6`).
