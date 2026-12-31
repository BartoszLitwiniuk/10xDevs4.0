# Repository Guidelines

Bartbell: mobile-first web app that turns pasted text gym plans into clickable workouts and logs sets per user. Requirements: @context/foundation/prd.md; stack decision: @context/foundation/tech-stack.md.

## Hard rules

- Take product behavior (FRs, business rules, non-goals) from @context/foundation/prd.md; do not add features it does not list.
- Enable RLS on every new Supabase table with per-operation, per-role policies; a user must only reach their own rows.
- API routes must export `const prerender = false`.
- Never commit `.env`, `.env*.local` or `.vercel/`.
- Run `nvm use` before any npm command: Astro refuses Node < 22.23.4 and the shell default may be older (`.nvmrc` pins 26.13.0).

## Commands

- `npm run dev` — dev server at `localhost:4321`; runs detached, manage with `npx astro dev status|logs|stop`
- `npm run build` — production build; the first build on a fresh `node_modules` can fail in Vite dependency optimization — rerun once
- `npm run lint` — ESLint with type-checked rules
- `npm run smoke` — auth, plan-delete and workout smoke test against a running server (`BASE_URL`); needs local `SUPABASE_URL`/`SUPABASE_KEY` in `.env` (refuses any other host) and creates test accounts; run after dependency upgrades
- `npm run parse-check` — manual plan-parser check against OpenAI (costs money, never in CI); real coach plans go in gitignored `scripts/fixtures/plans/local/`
- Other scripts (`lint:fix`, `format`): @package.json

Pre-commit: husky + lint-staged (`lint-staged` in @package.json).

## Architecture

Astro 7 full SSR, React 19 islands, Tailwind 4, Supabase auth, shadcn/ui on Vercel (Hobby, functions in `fra1`, `@astrojs/vercel` with `maxDuration: 60`). Platform rationale: @context/foundation/infrastructure.md; deployed state: @context/deployment/deploy-plan.md.

### Auth flow

- `src/lib/supabase.ts` — cookie-based SSR client; reads `SUPABASE_URL`/`SUPABASE_KEY` from `astro:env/server` (schema in `astro.config.mjs`).
- Sign-in UI is Google-only: `/auth/signin` posts to `POST /api/auth/google` (302 to Supabase authorize URL); `GET /auth/callback` exchanges the code and redirects to `/`.
- `src/middleware.ts` — sets `context.locals.user` on every request; everything is protected except the public allowlist (`PUBLIC_PATHS`, an exact list: `/auth/signin`, `/auth/callback` and `/api/auth/google|signout|signin|signup`; a new route under `/api/auth/` is protected until added). Anonymous pages → 302 `/auth/signin`; anonymous `/api/*` → 401 JSON; signed-in `/auth/signin` → 302 `/`.
- `/` (`src/pages/index.astro`) is the protected start page.
- Password API (`POST /api/auth/signup|signin`) has no UI and exists for CI/local smoke only: it returns 404 unless `ALLOW_PASSWORD_AUTH=true` (set only in CI/local `.env`, never on Vercel); production Supabase also has the Email provider disabled.
- Without `SUPABASE_URL`/`SUPABASE_KEY`, `createClient` returns `null`: the app still runs, every request is anonymous and protected routes redirect to `/auth/signin`.
- Auth endpoints/pages: `src/pages/api/auth/`, `src/pages/auth/`.

### Key conventions

- **Astro components** for static content/layout; **React components** only when interactivity is needed.
- **Tailwind classes**: merge conditional classes with `cn()` from `@/lib/utils`; never concatenate class strings.
- **shadcn/ui**: `src/components/ui/`; add with `npx shadcn@latest add [name]`.
- **UI contract** (theme is dark-only: `class="dark"` in `Layout.astro`):
  - Color and radius values live in `src/styles/global.css` (`.dark` holds values, `@theme inline` publishes them). In views use roles (`bg-primary`, `text-muted-foreground`), never palette classes, hex/rgb or arbitrary values like `p-[13px]`. `primary` is a fill color: too dark for text (`text-primary`, `Button` variant `link`).
  - Check `src/components/ui/` before creating a component. After `npx shadcn@latest add`, import `cn` from `@/lib/utils` and uninstall the `cn` package if the CLI added it.
  - Touch controls use `size="touch"` (48px). A link styled as a button in `.astro` is `<a class:list={cn(buttonVariants({ size: "touch" }))}>`; `<Button asChild>` renders it unstyled there.
  - States (default, hover, focus, disabled, error, empty, loading) are reviewed on `/dev/kitchen-sink` (dev only, needs sign-in); add new states there.
  - A view cleaned of literals goes on the `tokenOnlyFiles` list in `eslint.config.js`.
- **API routes**: use uppercase `GET`, `POST` exports; validate input with zod imported from `astro/zod` (zod is not a direct dependency).
- **Supabase migrations**: `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`. Apply to hosted Supabase with `npx supabase db push` only after approval, and before merging code that needs them. After a migration, regenerate `src/db.types.ts` with `npm run db:types` (local Supabase running).
- **React**: no Next.js directives ("use client" etc.). Extract hooks to `src/components/hooks/`.
- **Services/helpers** go in `src/lib/` (or `src/lib/services/` for extracted business logic).
- **Shared types** (entities, DTOs) go in `src/types.ts`.

### Environment

- Env vars: copy `.env.example` to `.env`, or `npx vercel env pull .env.local` (linked project). Runtime values live in Vercel project env (Production / Preview), not in GitHub secrets.
- `OPENAI_API_KEY` (plan import parser) is optional: without it `POST /api/plans/import` returns 503 `import_unavailable`.
- Local Supabase: `npx supabase start` (requires Docker). All git worktrees share this one database: apply migrations with `npx supabase migration up`, never run `db reset` without asking
- Deploy: merge a PR to `main` → Vercel Git integration deploys production; PRs get preview URLs. Manual: `npx vercel` (preview), `npx vercel --prod`; rollback: `npx vercel rollback`. `astro preview` does not work with the Vercel adapter.

## Testing

No unit or e2e test runner is set up yet; `npm run smoke` is the only automated test.

## CI

`.github/workflows/ci.yml` runs on push/PR to `main`: lint, `astro check`, build (repo secrets `SUPABASE_URL`, `SUPABASE_KEY`) and a smoke job against local Supabase.
<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 2, Lekcja 3

Przejrzyj kod wygenerowany przez AI przed scaleniem, korzystając z **łańcucha przeglądu implementacji**:

```
/10x-implement -> /10x-impl-review -> triage -> (/10x-lesson | fix | skip | disagree)
```

`/10x-impl-review` jest głównym tematem lekcji. Przegląd jest bramką jakości, a nie poleceniem naprawienia każdego znaleziska.

### Router zadań — od czego zacząć

| Umiejętność | Użyj jej, gdy |
| --- | --- |
| **Przegląd kodu (główny temat lekcji)** | |
| `/10x-impl-review <change-id>` | Zaimplementowano kod i chcesz przeprowadzić ustrukturyzowany przegląd przed scaleniem. Umiejętność sprawdza zgodność z planem, dyscyplinę zakresu, bezpieczeństwo i jakość, architekturę, spójność wzorców oraz kryteria sukcesu, a następnie przedstawia ustalenia do selekcji. |
| **Wynik powtarzającej się lekcji** | |
| `/10x-lesson` | Ustalenie ujawnia powtarzającą się regułę projektu lub wzorzec błędów agenta. Zapisz je w `context/foundation/lessons.md` zamiast traktować je jako jednorazową notatkę. |

### Dyscyplina selekcji

- Dotkliwość określa, jak poważne jest ustalenie. Wpływ określa, jak duże znaczenie ma teraz decyzja.
- Prawidłowe wyniki: napraw teraz, napraw inaczej, pomiń, zaakceptuj jako ryzyko, zapisz jako powtarzającą się regułę (`/10x-lesson`), nie zgódź się.
- Naprawiaj krytyczne ustalenia. Nie poświęcaj godzin na obserwacje o niskim wpływie tylko dlatego, że agent je znalazł.
- Świadome pomijanie ustaleń o niskim wpływie jest prawidłowym wynikiem przeglądu, a nie zaniedbaniem.
- Jeśli nie zgadzasz się z ustaleniem, zapisz dlaczego. Błędne rozumowanie agenta również jest sygnałem.

### Granice przeglądu

- Ta lekcja dotyczy przeglądu zaimplementowanego kodu. Nie tworzy planu, nie wykonuje nowych faz ani nie uczy przeglądu CI.
- Strategia testowania i bramki jakości zostaną wprowadzone w Module 3.
- Nie używaj `/10x-contract` jako wyniku selekcji w tej lekcji.

### Ścieżki używane przez tę lekcję

- `context/changes/<change-id>/plan.md` — oczekiwany kontrakt implementacji
- `context/changes/<change-id>/reviews/` — wynik przeglądu
- `context/foundation/lessons.md` — powtarzające się lekcje

Umiejętności nie mogą zapisywać do `context/archive/`. Zarchiwizowane zmiany są niezmienne; jeśli rozwiązana ścieżka docelowa zaczyna się od `context/archive/`, przerwij z komunikatem: "Ta zmiana jest zarchiwizowana. Zamiast tego otwórz nową zmianę za pomocą `/10x-new`."

<!-- END @przeprogramowani/10x-cli -->
