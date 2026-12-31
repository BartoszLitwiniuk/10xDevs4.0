# Lista planów i usuwanie planu (S-05) — Plan Brief

> Full plan: `context/changes/plan-list-and-delete/plan.md`

## What & Why

Użytkownik ma widzieć swoje plany i móc usunąć niepotrzebny (FR-002, FR-007). Plany zmieniają się co 6–8 tygodni, a ponowiony import potrafi utworzyć duplikat, którego dziś nie da się skasować.

## Starting Point

Lista na `/` już działa, od najnowszego planu. Baza nie pozwala na DELETE, nie ma endpointu ani okna potwierdzenia, a plany z jednego dnia mają identyczne nazwy.

## Desired End State

Wiersz listy pokazuje nazwę, godzinę dodania i kosz. Kosz otwiera okno z ostrzeżeniem o utracie historii treningów. Po potwierdzeniu plan znika z jednostkami i ćwiczeniami, a lista się odświeża. Nikt nie usunie cudzego planu.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Uprawnienia | Tylko grant i polityka DELETE na `plans` | Tabele podrzędne czyści kaskada. | Kontrakt z S-03 |
| Potwierdzenie | Wymagane, z ostrzeżeniem o utracie historii | Przypadkowe dotknięcie kasowałoby tygodnie treningów. | Kontrakt z S-03 |
| Miejsce UI | `PlanList.astro`; widok dnia nietknięty | Nie koliduje z równoległą pracą S-03. | Kontrakt z S-03 |
| Kolejność | S-05 pierwszy, z wcześniejszym timestampem | Migracje stosują się po kolei na obu bazach. | Kontrakt z S-03 |
| Duplikaty nazw | „dodano DD.MM.RRRR, GG:MM” na liście i w oknie | Widać, który plan się usuwa. | Plan |
| Forma | Kosz 48 px i `AlertDialog` z shadcn | Fokus, Esc i czytniki ekranu działają od razu. | Plan |
| Plan już usunięty | API 404, UI odświeża listę | Cel jest osiągnięty, a ponowienie po utracie odpowiedzi jest bezpieczne. | Plan |
| Testy | Helper `create_plan` w smoke, bez OpenAI | Tani test na prawdziwej bazie, do użycia też w S-03. | Kontrakt z S-03 |

## Scope

**In scope:** migracja DELETE, `deletePlan`, `DELETE /api/plans/[id]`, okno i kosz, godzina dodania, kitchen sink, smoke, wdrożenie migracji, dokumentacja.

**Out of scope:** przywracanie planu, usuwanie wielu naraz, zmiana nazwy (FR-005), tabele treningów, widok planu i dnia, polityki UPDATE.

## Architecture / Approach

`PlanList.astro` → wyspa `DeletePlanButton` → `DELETE /api/plans/[id]` → `deletePlan` klientem użytkownika → RLS i kaskada. Po 204 lub 404 strona `/` ładuje się ponownie z serwera.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Baza, API i smoke | Bezpieczne usuwanie przez API z testem izolacji | Wspólna lokalna baza: S-03 mogło już zastosować swoją migrację |
| 2. UI usuwania | Kosz, okno, godzina, stany błędu | Okno zamyka się przed odpowiedzią serwera |
| 3. Wdrożenie przed S-03 | Migracja na produkcji, preview, dokumentacja | Kod w `main` przed migracją |

**Prerequisites:** Docker z lokalnym Supabase, `npm ci` i `.env` w tym worktree, zgoda na `supabase db push`.
**Estimated effort:** mały wycinek, 3 fazy z ręcznym potwierdzeniem po każdej.

## Open Risks & Assumptions

- Klucze obce S-03 do tabel planu muszą mieć `on delete cascade`, inaczej usunięcie planu z historią się nie uda.
- Nie wolno robić `db reset` bez pytania. Konflikt wersji migracji lokalnie zatrzymuje pracę do decyzji użytkownika.
- Dwa plany dodane w tej samej minucie nadal wyglądają tak samo.
- Preview i produkcja mają wspólną bazę, więc usunięcie na preview kasuje prawdziwe dane.

## Success Criteria (Summary)

- Na telefonie użytkownik usuwa właściwy plan i widzi odświeżoną listę.
- Anulowanie ani błąd sieci nie usuwają planu po cichu.
- Smoke potwierdza, że cudzego planu nie da się usunąć i że nie zostają osierocone dane.
