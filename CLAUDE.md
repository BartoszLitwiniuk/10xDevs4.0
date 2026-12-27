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
- `npm run smoke` — auth-flow smoke test against a running server (`BASE_URL`); run after dependency upgrades
- Other scripts (`lint:fix`, `format`): @package.json

Pre-commit: husky + lint-staged (`lint-staged` in @package.json).

## Architecture

Astro 7 full SSR, React 19 islands, Tailwind 4, Supabase auth, shadcn/ui on Vercel (Hobby, functions in `fra1`, `@astrojs/vercel` with `maxDuration: 60`). Platform rationale: @context/foundation/infrastructure.md; deployed state: @context/deployment/deploy-plan.md.

### Auth flow

- `src/lib/supabase.ts` — cookie-based SSR client; reads `SUPABASE_URL`/`SUPABASE_KEY` from `astro:env/server` (schema in `astro.config.mjs`).
- Sign-in UI is Google-only: `/auth/signin` posts to `POST /api/auth/google` (302 to Supabase authorize URL); `GET /auth/callback` exchanges the code and redirects to `/`.
- `src/middleware.ts` — sets `context.locals.user` on every request; everything is protected except the public allowlist (`/auth/signin`, `/auth/callback`, prefix `/api/auth/`). Anonymous pages → 302 `/auth/signin`; anonymous `/api/*` → 401 JSON; signed-in `/auth/signin` → 302 `/`.
- `/` (`src/pages/index.astro`) is the protected start page.
- Password API (`POST /api/auth/signup|signin`) has no UI and exists for CI/local smoke only: it returns 404 unless `ALLOW_PASSWORD_AUTH=true` (set only in CI/local `.env`, never on Vercel); production Supabase also has the Email provider disabled.
- Without `SUPABASE_URL`/`SUPABASE_KEY`, `createClient` returns `null`: the app still runs, every request is anonymous and protected routes redirect to `/auth/signin`.
- Auth endpoints/pages: `src/pages/api/auth/`, `src/pages/auth/`.

### Key conventions

- **Astro components** for static content/layout; **React components** only when interactivity is needed.
- **Tailwind classes**: merge conditional classes with `cn()` from `@/lib/utils`; never concatenate class strings.
- **shadcn/ui**: `src/components/ui/`; add with `npx shadcn@latest add [name]`.
- **API routes**: use uppercase `GET`, `POST` exports; validate input with zod imported from `astro/zod` (zod is not a direct dependency).
- **Supabase migrations**: `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`.
- **React**: no Next.js directives ("use client" etc.). Extract hooks to `src/components/hooks/`.
- **Services/helpers** go in `src/lib/` (or `src/lib/services/` for extracted business logic).
- **Shared types** (entities, DTOs) go in `src/types.ts`.

### Environment

- Env vars: copy `.env.example` to `.env`, or `npx vercel env pull .env.local` (linked project). Runtime values live in Vercel project env (Production / Preview), not in GitHub secrets.
- Local Supabase: `npx supabase start` (requires Docker)
- Deploy: merge a PR to `main` → Vercel Git integration deploys production; PRs get preview URLs. Manual: `npx vercel` (preview), `npx vercel --prod`; rollback: `npx vercel rollback`. `astro preview` does not work with the Vercel adapter.

## Testing

No unit or e2e test runner is set up yet; `npm run smoke` is the only automated test.

## CI

`.github/workflows/ci.yml` runs on push/PR to `main`: lint, `astro check`, build (repo secrets `SUPABASE_URL`, `SUPABASE_KEY`) and a smoke job against local Supabase.
<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs - Moduł 2, Lekcja 2

Przekształć jeden element roadmapy w pierwszy cykl implementacji za pomocą **łańcucha planowania zmian**:

```
/10x-roadmap -> /10x-new -> /10x-plan -> /10x-plan-review -> /10x-implement
```

`/10x-new`, `/10x-plan`, `/10x-plan-review` i `/10x-implement` są głównym tematem lekcji. `/10x-frame` i `/10x-research` nie są tutaj wymaganymi rytuałami; są ścieżkami eskalacji wprowadzanymi w następnej lekcji.

### Router zadań - od czego zacząć

| Umiejętność | Użyj jej, gdy |
| --- | --- |
| **Konfiguracja zmiany (główny temat lekcji)** | |
| `/10x-new <change-id>` | Wybrano element roadmapy i potrzebny jest stabilny folder zmiany. Tworzy `context/changes/<change-id>/change.md`, aby planowanie, implementacja, postęp, commity i późniejszy przegląd miały wspólną tożsamość. Użyj PO wybraniu elementu roadmapy, PRZED `/10x-plan`. |
| **Planowanie (główny temat lekcji)** | |
| `/10x-plan <change-id>` | Masz folder zmiany i potrzebujesz planu implementacji możliwego do przeglądu. Odczytuje kontekst roadmapy, dokumenty podstawowe, dowody z codebase oraz wszelkie istniejące notatki dotyczące zmiany; zapisuje `plan.md` i `plan-brief.md` z fazami, kontraktami plików, kryteriami sukcesu oraz `## Progress`. |
| **Gotowość planu (główny temat lekcji)** | |
| `/10x-plan-review <change-id>` | Masz `plan.md` i potrzebujesz lekkiej kontroli gotowości przed rozpoczęciem kodowania. Użyj jej, aby wychwycić brakujący stan końcowy, słabe kontrakty, nieprawidłowo sformatowany postęp, dryf zakresu lub martwe punkty, zanim rozpoczną się zmiany w kodzie. |
| **Implementacja (główny temat lekcji)** | |
| `/10x-implement <change-id> phase <n>` | Masz zatwierdzony plan i chcesz wykonać jedną fazę z weryfikacją, ręczną bramką, rytuałem commitu oraz zapisaniem SHA w `## Progress`. |
| **Zamknięcie cyklu życia** | |
| `/10x-archive <change-id>` | Zmiana jest scalona lub celowo zamknięta. Przenieś ją z aktywnego `context/changes/` do stanu archiwalnego. |

### Jak łańcuch przekazuje pracę

- `/10x-new` tworzy trwałą tożsamość zmiany.
- `/10x-plan` przekształca tę tożsamość w kontrakt implementacyjny.
- `/10x-plan-review` sprawdza plan, zanim agent zmodyfikuje kod.
- `/10x-implement` wykonuje jedną zaplanowaną fazę, weryfikuje, prosi o ręczne potwierdzenie, gdy jest potrzebne, wykonuje commit i rejestruje postęp.

### Granice lekcji

- Plan jest domyślnym routerem po wyborze elementu roadmapy. Zacznij od `/10x-plan`, chyba że problem jest niejasny lub blokują Cię dowody zewnętrzne.
- Nie uruchamiaj `/10x-frame + /10x-research` jako ceremonii dla każdej zmiany.
- Nie przekształcaj tej lekcji w pełną, kompleksową budowę produktu. Punkt kontrolny z zaplanowanym i częściowo lub w pełni zaimplementowanym strumieniem jest prawidłowy.
- Przegląd kodu zaimplementowanego diffu należy do Lekcji 3 poprzez `/10x-impl-review`.
- Zamknięcie cyklu życia przez `/10x-archive` po scaleniu lub celowym zamknięciu zmiany.

### Ścieżki używane w tej lekcji

- `context/foundation/roadmap.md` - nadrzędna roadmapa
- `context/changes/<change-id>/change.md` - tożsamość zmiany
- `context/changes/<change-id>/plan.md` - kontrakt implementacyjny
- `context/changes/<change-id>/plan-brief.md` - skompresowane przekazanie
- `context/foundation/lessons.md` - powtarzające się reguły i pułapki
- `docs/reference/contract-surfaces.md` - rejestr nazw kluczowych dla działania systemu

Umiejętności nie mogą zapisywać do `context/archive/`. Zarchiwizowane zmiany są niezmienne; jeśli rozstrzygnięta ścieżka docelowa zaczyna się od `context/archive/`, przerwij z komunikatem: "This change is archived. Open a new change with `/10x-new` instead."

<!-- END @przeprogramowani/10x-cli -->
