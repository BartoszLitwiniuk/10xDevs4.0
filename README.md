# 10x Astro Starter

![](./public/template.png)

A modern, opinionated starter template for building fast, accessible web applications.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication and backend-as-a-service
- [Vercel](https://vercel.com/) - Serverless deployment (Node.js functions, region `fra1`)

## Prerequisites

- Node.js v26.13.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/przeprogramowani/10x-astro-starter.git
cd 10x-astro-starter
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below.

4. Create a `.env` file for local secrets (or pull them from a linked Vercel project with `npx vercel env pull .env.local`):

```bash
cp .env.example .env
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm run smoke` - Smoke test the auth flow, plan deletion and workouts against a running server (`BASE_URL`, defaults to `http://localhost:4321`) and local Supabase
- `npm run parse-check` - Manual check of the plan parser on fixture plans (calls OpenAI, costs money, not run in CI); put real coach plans in the gitignored `scripts/fixtures/plans/local/`

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ └── assets/ # Static assets
├── public/ # Public assets
├── vercel.json # Vercel config (function region)
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

`npx supabase start` applies the migrations in `supabase/migrations/` to the local database; apply new ones with `npx supabase migration up`. Git worktrees share this database, so do not run `db reset` without asking. For the hosted project, run `npx supabase db push` only after approval, and before merging code that needs the new schema.

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` file (and to the Vercel project for deployments):

| Variable       | Description                                                |
| -------------- | ---------------------------------------------------------- |
| `SUPABASE_URL` | Project URL from Supabase dashboard → Settings → API       |
| `SUPABASE_KEY` | `anon` public key from Supabase dashboard → Settings → API |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
```

### OpenAI API key (plan import)

Plan import parses the pasted text with an OpenAI model. Set `OPENAI_API_KEY` in `.env` (and in Vercel). It is optional: without it the app runs, but `POST /api/plans/import` returns `503` with code `import_unavailable`.

### Email confirmation in local development

The password API needs sign-in right after sign-up. Local Supabase (`supabase/config.toml`) has email confirmation off, and the smoke test runs only against it. To use the password API by hand with a cloud project:

1. Open the Supabase dashboard for your project
2. Go to **Authentication → Email → Confirm email**
3. Toggle it **off**

### Auth routes

The UI offers Google sign-in only.

| Route                                       | Description                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/auth/signin`                              | Public sign-in page with the "Zaloguj się przez Google" button                                   |
| `POST /api/auth/google`                     | Starts Google sign-in (302 to the Supabase authorize URL)                                        |
| `/auth/callback`                            | OAuth callback; exchanges the code for a session and redirects to `/`                            |
| `/`                                         | Protected start page                                                                             |
| `POST /api/auth/signout`                    | Signs out and redirects to `/auth/signin`                                                        |
| `POST /api/auth/signup`, `/api/auth/signin` | Email/password API for CI/local smoke tests only — no UI; returns 404 unless `ALLOW_PASSWORD_AUTH=true` (never set on Vercel); production also has the Email provider disabled |

Route protection is handled in `src/middleware.ts`: every route requires sign-in except the public allowlist (`/auth/signin`, `/auth/callback` and the `/api/auth/` prefix). Anonymous page requests redirect to `/auth/signin`; anonymous `/api/*` requests get `401` JSON.

## Deployment

This project deploys to [Vercel](https://vercel.com/) (Hobby plan, functions in `fra1`) via the Vercel GitHub integration:

- every PR gets a preview deployment;
- merging to `main` deploys production (merge only through PRs with green `ci` and `smoke` checks).

Manual deploys and rollback:

```bash
npx vercel          # preview deployment
npx vercel --prod   # production deployment
npx vercel rollback # back to the previous production deployment
```

Set `SUPABASE_URL`, `SUPABASE_KEY` and `OPENAI_API_KEY` in the Vercel project for Production and Preview with `npx vercel env add <NAME> <environment>`. Env changes apply only to new deployments. See `context/foundation/infrastructure.md` and `context/deployment/deploy-plan.md`.

## Smoke test

`scripts/smoke.mjs` is a dependency-free Node script that checks the access rules (public sign-in page, anonymous redirect and `401`, Google sign-in redirect to Supabase) and walks a signed-in path through the password API (sign-up, sign-in, protected `/`, workouts, plan deletion, sign-out) over HTTP. Test plans are created directly in Supabase with `create_plan`, so no OpenAI key is needed. Run it against the dev server after dependency upgrades:

```bash
npm run dev
BASE_URL=http://localhost:4321 npm run smoke
```

It needs the local Supabase (`npx supabase start`) with all migrations applied. The script reads `SUPABASE_URL` and `SUPABASE_KEY` from `.env` (the same values the dev server uses) and stops before creating any account when they are missing or when the host of `SUPABASE_URL` or `BASE_URL` is not `localhost`/`127.0.0.1`. The dev server also reads `.env.local`, which overrides `.env`: it must not point to a cloud project during the smoke test. Set `ALLOW_PASSWORD_AUTH=true` in `.env`, otherwise the password API returns 404 and the sign-up step fails.

> **Note:** this script exists primarily to guard the development of the starter itself — it is a fast sanity check that dependency upgrades did not break the build, the Vercel adapter or the Supabase auth flow. It is **not** a substitute for a real test suite. Once you build your own product on top of this starter, add proper tests (unit, integration, end-to-end) suited to your application.

## CI

GitHub Actions runs two jobs on every push and PR to `main`:

- **ci** — lint, `astro check` and build. Configure `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.
- **smoke** — starts a local Supabase via the Supabase CLI, builds with the Vercel adapter, starts `astro dev` (the Vercel adapter has no `astro preview`) and runs `npm run smoke` against it. No secrets required.

## License

MIT
