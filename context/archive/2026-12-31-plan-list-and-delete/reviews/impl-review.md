<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Lista planów i usuwanie planu (S-05)

- **Plan**: context/changes/plan-list-and-delete/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-31
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 4 observations
- **Triage**: Fixed F1, F2, F3, F4

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Zakres: `7c71d9f..ac47221` (PR #12, merge `a775f74`). Dodatki poza planem, bez wpływu na zakres: `reset()` w `useDeletePlan`, fokus na oknie podczas oczekiwania, status S-05 w roadmapie. Pakiet `radix-ui` wynika z planowanego `shadcn add alert-dialog`; podniósł `@radix-ui/react-slot` 1.5.0 → 1.5.6.

## Success criteria evidence (2026-12-31)

- `npm run lint`: 0 błędów (6 ostrzeżeń `no-console`); `npx astro check`: 0 błędów; `npm run build`: pass; `npx supabase db lint`: bez uwag
- `npm run smoke`: 24/24 na lokalnym Supabase; kontrola celowego uszkodzenia `deletePlan` w fazie 1 dała 2 błędy
- `npx supabase migration up` nieuruchamiane ponownie: we wspólnej lokalnej bazie jest już późniejsza migracja S-03 (`20261231173000`), której nie ma w tym worktree. `migration list --local` pokazuje migrację S-05 jako zastosowaną
- `npx supabase db push --dry-run`: hostowana baza aktualna; `gh pr checks 12`: `ci`, `smoke`, Vercel pass
- Widok dnia bez zmian w całym zakresie
- Kroki ręczne potwierdził użytkownik; 2.5–2.9 przeszły też w headless Chrome (390 px), poza powrotem fokusu w kitchen sink, który sprawdzono na `/`
- Nie sprawdzano: czytnika ekranu, `npm audit`

## Findings

### F1 — Okno może się zablokować, gdy żądanie wisi

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useDeletePlan.ts:28,35-38; src/components/plans/DeletePlanButton.tsx:41-46
- **Detail**: Podczas oczekiwania okna nie da się zamknąć, a `fetch` nie ma limitu czasu. Przy słabym zasięgu użytkownik czeka, aż przeglądarka się podda, albo musi odświeżyć stronę. Podobnie po 401: stan zostaje `pending`, więc powrót przyciskiem Wstecz może przywrócić zablokowane okno. Ścieżka w kodzie jest potwierdzona, zachowania przeglądarki nie odtwarzano.
- **Fix**: Dodać `signal: AbortSignal.timeout(15_000)` (trafia do istniejącej gałęzi `network_error`, a ponowienie jest bezpieczne) i wywołać `reset()` przed przejściem na `/auth/signin`.
- **Decision**: FIXED — limit 15 s i `reset()` przy 401; w headless Chrome zawieszone żądanie odblokowało okno po 15 s. Powrotu przyciskiem Wstecz po 401 nie testowano

### F2 — README przeczy sobie w sprawie smoke na bazie w chmurze

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: README.md:137
- **Detail**: Fragment o potwierdzaniu e-maili opisuje użycie projektu w chmurze dla API haseł używanego przez smoke. Smoke odrzuca teraz każdy host poza lokalnym (README.md:184), więc ta zmiana wprowadziła sprzeczność.
- **Fix**: Zaznaczyć w tym fragmencie, że projekt w chmurze dotyczy tylko ręcznej pracy z API haseł, a smoke wymaga lokalnego Supabase.
- **Decision**: FIXED — fragment README dotyczy teraz tylko ręcznej pracy z API haseł

### F3 — Blokada smoke nie widzi bazy, której używa serwer

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/smoke.mjs:10-21
- **Detail**: Smoke czyta tylko `.env`, a `astro dev` także `.env.local`, które ma pierwszeństwo. Gdy `.env.local` wskazuje na chmurę albo `BASE_URL` na zdalny serwer, blokada przepuszcza, a rejestracja konta idzie przez aplikację do innej bazy. Dziś szkoda jest mało prawdopodobna: w tym worktree nie ma `.env.local`, na produkcji Email jest wyłączony, a API haseł zwraca 404.
- **Fix**: Wymagać lokalnego hosta także w `BASE_URL` i dopisać w README, że `.env.local` nie może wskazywać na chmurę podczas smoke.
- **Decision**: FIXED — smoke wymaga lokalnego `BASE_URL` (sprawdzone ze zdalnym adresem), README ostrzega przed `.env.local`

### F4 — Czytnik ekranu nie ogłasza trwającego usuwania

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/plans/DeletePlanButton.tsx:66,84-87
- **Detail**: Oczekiwanie pokazują tylko spinner i `aria-busy`. `ImportPlanForm.tsx:69-73` używa w tym samym stanie tekstu `role="status"`.
- **Fix**: Dodać w oknie tekst `role="status"` „Usuwam plan…” na czas oczekiwania.
- **Decision**: FIXED — tekst `role="status"` dla czytników ekranu, zawsze obecny w oknie; sprawdzono treść, bez testu z czytnikiem
