# Lista planów i usuwanie planu (S-05) Implementation Plan

## Overview

Użytkownik widzi na `/` swoje plany z datą i godziną dodania i może usunąć plan po potwierdzeniu, które ostrzega o utracie historii treningów (FR-002, FR-007). Lista już istnieje. Ta zmiana dokłada uprawnienie DELETE w bazie, endpoint, UI usuwania i pokrycie w smoke.

## Current State Analysis

- `/` renderuje `PlanList.astro` z danych `listPlans`, od najnowszego (`src/pages/index.astro:13-22`, `src/lib/services/plans.ts:31-38`). FR-002 jest w praktyce spełnione.
- `plans` ma tylko `grant select, insert` oraz polityki SELECT i INSERT (`supabase/migrations/20261228120000_plan_import.sql:74,88-94`). Usunięcie jest dziś niemożliwe.
- Nazwa planu to data dodania (`create_plan`), więc plany z tego samego dnia mają tę samą nazwę. `created_at` jest już w `PlanSummary`, ale nie jest pokazywane.
- W repo nie ma okna dialogowego (`src/components/ui/`: `button`, `card`, `LibBadge`).
- `scripts/smoke.mjs` rozmawia wyłącznie z aplikacją i nie potrafi utworzyć planu, bo import wymaga OpenAI.
- Równolegle powstaje S-03 (`workout-set-logging`) w osobnym worktree. Obie zmiany korzystają z jednej lokalnej bazy Supabase (`project_id = "10x-astro-starter"`, te same porty).

## Desired End State

Każdy wiersz listy pokazuje nazwę planu, pod nią „dodano 28.12.2026, 18:42”, a obok kosz 48 px. Kosz otwiera okno z ostrzeżeniem o utracie historii treningów i przyciskami „Anuluj” oraz „Usuń plan”. Po usunięciu lista się odświeża, a po ostatnim planie pokazuje „Nie masz jeszcze planu”. Plan znika razem z jednostkami i ćwiczeniami. Nikt nie może usunąć cudzego planu.

Weryfikacja: `npm run smoke` przechodzi z nowymi krokami, a scenariusz ręczny działa na telefonie na adresie preview.

### Key Discoveries:

- Jednostki i ćwiczenia mają `on delete cascade` (`20261228120000_plan_import.sql:26,38`). Akcje referencyjne Postgresa omijają RLS i nie wymagają grantów użytkownika na tabelach podrzędnych, więc wystarczy uprawnienie na `plans`.
- Komentarz w migracji S-02 zapowiada polityki DELETE w S-05 (`20261228120000_plan_import.sql:4`).
- Błędy API mają kształt `{ error: { code, message } }` (`context/foundation/lessons.md`). `apiError` jest dziś lokalne w `src/pages/api/plans/import.ts:18`, a `isApiError` i `readJson` w `src/components/hooks/useImportPlan.ts:13-29`.
- Niepoprawny uuid nie może dać 500 (`getPlan` obsługuje `22P02`, `src/lib/services/plans.ts:50`).
- Grant i polityka nie zmieniają `src/db.types.ts`.

## What We're NOT Doing

- Zmiany w `src/pages/plans/[id]/days/[dayId].astro` (należy do S-03) ani w widoku planu `plans/[id].astro`.
- Granty lub polityki DELETE na `plan_days` i `plan_exercises`; polityki UPDATE (S-06).
- Kosz z przywracaniem, „Cofnij”, miękkie usuwanie, usuwanie wielu planów naraz.
- Zmiana nazwy planu (FR-005), wyszukiwanie, sortowanie, stronicowanie.
- Osobny komunikat, gdy plan usunięto już w innej karcie: lista po prostu się odświeża.
- Rozróżnianie planów dodanych w tej samej minucie.
- Tabele treningów i ich klucze obce (S-03).

## Implementation Approach

Baza decyduje o dostępie: endpoint usuwa klientem użytkownika, a RLS zawęża DELETE do jego wierszy. Brak usuniętego wiersza oznacza 404, tak samo dla planu nieistniejącego i cudzego. UI to mała wyspa React na wiersz, osadzona w `PlanList.astro`. Po sukcesie strona ładuje się ponownie z serwera, więc nie ma drugiego źródła stanu listy.

## Critical Implementation Details

- **Kolejność migracji i wspólna baza**: migracja S-05 musi mieć wcześniejszy timestamp niż migracja S-03. Lokalnie stosuj ją przez `npx supabase migration up`. Jeśli polecenie zgłosi wersję nieznaną w tym worktree (S-03 zastosowało już swoją), zatrzymaj się i zapytaj użytkownika. Nigdy nie uruchamiaj `supabase db reset` ani `migration repair` bez jego zgody.
- **Kontrakt dla S-03**: każdy klucz obcy z tabel treningów do `plans`, `plan_days` lub `plan_exercises` musi mieć `on delete cascade`. Inaczej usunięcie planu z historią skończy się błędem 23503.
- **Strefa czasowa i hydratacja**: Vercel działa w UTC, a nazwa planu powstaje w `Europe/Warsaw`. Formatuj datę na serwerze z jawną strefą `Europe/Warsaw` i przekaż do wyspy gotowy tekst.
- **Zamykanie okna**: `AlertDialogAction` z Radix zamyka okno od razu po kliknięciu. Okno musi zostać otwarte do odpowiedzi serwera, żeby pokazać oczekiwanie lub błąd.

## Phase 1: Baza, API i smoke

### Overview

Właściciel może usunąć swój plan przez API, a smoke dowodzi działania, kaskady i izolacji.

### Changes Required:

#### 1. Migracja DELETE

**File**: `supabase/migrations/20261231120000_plan_delete.sql`

**Intent**: Pozwolić właścicielowi usunąć własny plan. Nic więcej: tabele podrzędne czyści kaskada.

**Contract**: `grant delete on public.plans to authenticated` oraz polityka `plans_delete_own` (`for delete to authenticated using (user_id = (select auth.uid()))`). Bez zmian dla `anon`.

#### 2. Usuwanie w serwisie

**File**: `src/lib/services/plans.ts`

**Intent**: Dodać usuwanie obok pozostałych operacji na planach.

**Contract**: `deletePlan(supabase, id): Promise<boolean>`; `true` gdy usunięto wiersz, `false` gdy planu nie ma lub jest cudzy; inny błąd bazy rzuca wyjątek jak `listPlans`. Zapytanie zwraca usunięte `id`, bo samo DELETE pod RLS nie zgłasza braku wiersza.

#### 3. Wspólne funkcje błędów API

**File**: `src/lib/api-error.ts` (nowy), `src/pages/api/plans/import.ts`, `src/components/hooks/useImportPlan.ts`

**Intent**: Przenieść istniejące `apiError`, `isApiError` i `readJson` w jedno miejsce, zamiast kopiować je do drugiego endpointu i hooka. Zachowanie importu bez zmian.

**Contract**: Eksporty o obecnych sygnaturach; moduł nie importuje niczego serwerowego, bo używa go też przeglądarka.

#### 4. Endpoint

**File**: `src/pages/api/plans/[id].ts` (nowy)

**Intent**: Udostępnić usuwanie planu interfejsowi.

**Contract**: `prerender = false`, eksport `DELETE`; `id` walidowane jako uuid przez zod z `astro/zod`. Odpowiedzi:

| Przypadek | Odpowiedź |
| --- | --- |
| Usunięto | 204 bez treści |
| `id` nie jest uuid | 400 `validation_error` |
| Brak planu lub cudzy plan | 404 `plan_not_found` |
| Brak konfiguracji Supabase | 503 `service_unavailable` |
| Błąd bazy | 500 `delete_failed` i `console.error` bez danych użytkownika |

Anonimowe żądanie zatrzymuje middleware (401).

#### 5. Smoke

**File**: `scripts/smoke.mjs`, `package.json`, `eslint.config.js` (tylko jeśli skrypt użyje nowego globala), `README.md`

**Intent**: Dodać helper tworzący plan przez `create_plan` bez OpenAI i pokryć usuwanie. S-03 użyje tego samego helpera.

**Contract**: Helper loguje użytkownika bezpośrednio w Supabase (`/auth/v1/token?grant_type=password`), woła `/rest/v1/rpc/create_plan` z jego tokenem, a potem odczytuje przez REST jednostki i ćwiczenia, bo RPC zwraca tylko id planu. Zwraca id planu, jednostek i ćwiczeń w kolejności `position`, z ćwiczeniami przypisanymi do swojej jednostki. Czyta `SUPABASE_URL` i `SUPABASE_KEY`; skrypt `smoke` dostaje `--env-file-if-exists=.env`. Brak zmiennych lub host inny niż `localhost`/`127.0.0.1` kończy skrypt czytelnym błędem przed utworzeniem kont. Bez nowych zależności.

Nowe kroki:
- anonimowe DELETE → 401;
- plan utworzony helperem jest widoczny na `/`;
- DELETE niepoprawnego id → 400 `validation_error`;
- DELETE planu drugiego konta → 404 `plan_not_found`, a drugie konto nadal ma swój plan;
- DELETE własnego planu → 204, `/` znów pokazuje „Nie masz jeszcze planu”, a REST nie zwraca już żadnej jednostki ani ćwiczenia o id z helpera;
- ponowne DELETE → 404 `plan_not_found`.

### Success Criteria:

#### Automated Verification:

- Migracja stosuje się na lokalnej bazie bez resetu: `npx supabase migration up`
- Lint bazy bez uwag: `npx supabase db lint`
- Lint i typy przechodzą: `npm run lint && npx astro check`
- Build przechodzi: `npm run build`
- Smoke z nowymi krokami przechodzi na lokalnym serwerze: `npm run smoke`

#### Manual Verification:

- Migracja zawiera tylko grant i politykę DELETE na `plans`, a jej timestamp jest wcześniejszy niż migracji w worktree S-03

**Implementation Note**: Po tej fazie zatrzymaj się na ręczne potwierdzenie, zanim zaczniesz następną.

---

## Phase 2: UI usuwania

### Overview

Użytkownik usuwa plan z listy na telefonie, z ostrzeżeniem i czytelnym błędem.

### Changes Required:

#### 1. Okno potwierdzenia

**File**: `src/components/ui/alert-dialog.tsx` (przez `npx shadcn@latest add alert-dialog`)

**Intent**: Dodać standardowe okno z obsługą fokusu, Esc i czytników ekranu.

**Contract**: `cn` importowane z `@/lib/utils`, pakiet `cn` odinstalowany, jeśli CLI go doda. CLI nie może nadpisać `button.tsx`, bo zniknąłby rozmiar `touch`.

#### 2. Hook usuwania

**File**: `src/components/hooks/useDeletePlan.ts` (nowy)

**Intent**: Wysłać jedno żądanie DELETE i obsłużyć wynik według wzorca `useImportPlan`, bez automatycznych ponowień.

**Contract**: Stany `idle | pending | error`. 204 oraz 404 `plan_not_found` → przejście na `/`, stan `pending` trwa do przeładowania. 401 → `/auth/signin`. Pozostałe odpowiedzi i brak sieci → błąd z kodem.

#### 3. Przycisk z oknem

**File**: `src/components/plans/DeletePlanButton.tsx` (nowy)

**Intent**: Kosz w wierszu, który otwiera potwierdzenie i prowadzi przez oczekiwanie oraz błąd.

**Contract**: Props `planId`, `planName`, `addedAt` (gotowy tekst). Kosz ma pole 48 × 48 px i etykietę dostępności z nazwą planu i godziną. Treść okna: tytuł „Usunąć plan?”, opis „Usuniesz plan {planName} (dodano {addedAt}) razem z całą historią treningów. Tej operacji nie można cofnąć.”, przyciski `touch` „Anuluj” i „Usuń plan” (wariant `destructive`). Podczas oczekiwania oba przyciski są nieaktywne i okna nie da się zamknąć. Błąd pojawia się w oknie jako `role="alert"`, a „Usuń plan” pozwala spróbować ponownie. Tylko role tokenów.

#### 4. Lista planów

**File**: `src/components/plans/PlanList.astro`

**Intent**: Pokazać godzinę dodania i umieścić kosz w wierszu.

**Contract**: Kosz jest obok linku, nie wewnątrz niego. Pod nazwą tekst „dodano DD.MM.RRRR, GG:MM” w `Europe/Warsaw`. Długie nazwy nadal się łamią i nie wypychają kosza poza ekran. Stany pusty i błędu bez zmian.

#### 5. Kitchen sink i lint tokenów

**File**: `src/pages/dev/kitchen-sink.astro`, `eslint.config.js`

**Intent**: Pokazać nowe stany i objąć nowy komponent regułą literałów.

**Contract**: Wiersze z koszem i godziną renderują się z prawdziwych komponentów, a okno otwiera się kliknięciem. Przykładowe id nie są uuid, więc potwierdzenie daje 400 i pokazuje stan błędu bez usuwania danych; opisz to na stronie. `DeletePlanButton.tsx` trafia do `tokenOnlyFiles`.

### Success Criteria:

#### Automated Verification:

- Lint i typy przechodzą, także reguła tokenów dla nowego komponentu: `npm run lint && npx astro check`
- Build przechodzi: `npm run build`
- Smoke nadal przechodzi: `npm run smoke`
- Pliki S-03 nietknięte: `git diff --stat main -- ":(literal)src/pages/plans/[id]/days"` nic nie zwraca

#### Manual Verification:

- Na szerokości telefonu usunięcie planu działa, a „Anuluj” i Esc niczego nie usuwają
- Dwa plany z tego samego dnia da się odróżnić po godzinie na liście i w oknie
- Bez sieci okno pokazuje błąd, a po jej powrocie ponowienie usuwa plan
- Usunięcie planu skasowanego wcześniej w innej karcie odświeża listę bez błędu
- Kitchen sink pokazuje kosz, okno i stan błędu, a fokus klawiatury jest widoczny i wraca na kosz po anulowaniu

**Implementation Note**: Po tej fazie zatrzymaj się na ręczne potwierdzenie, zanim zaczniesz następną.

---

## Phase 3: Wdrożenie przed S-03

### Overview

Migracja trafia do hostowanej bazy przed kodem, a S-05 wchodzi do `main` przed S-03.

### Changes Required:

#### 1. Migracja w hostowanym Supabase

**File**: brak zmian w plikach

**Intent**: Zastosować uprawnienie przed merge. Preview i produkcja mają wspólną bazę, więc bez tego nie da się sprawdzić preview.

**Contract**: Najpierw `npx supabase db push --dry-run`, który ma pokazać tylko `20261231120000_plan_delete`. Potem `npx supabase db push` wyłącznie po wyraźnej zgodzie użytkownika. Jeśli worktree nie jest połączony z projektem, użytkownik uruchamia `npx supabase link`.

#### 2. Dokumentacja

**File**: `context/deployment/deploy-plan.md`, `CLAUDE.md`, `AGENTS.md`

**Intent**: Zapisać zastosowaną migrację i nowe wymaganie smoke.

**Contract**: Wiersz „Database migrations” wymienia `20261231120000_plan_delete` z datą. Opis `npm run smoke` w `CLAUDE.md` i `AGENTS.md` mówi, że wymaga lokalnych `SUPABASE_URL` i `SUPABASE_KEY`. `AGENTS.md` jest dowiązaniem do `CLAUDE.md`: edytuj `CLAUDE.md`, zachowaj dowiązanie i sprawdź, że oba pokazują nową treść.

### Success Criteria:

#### Automated Verification:

- Próbny push pokazuje tylko migrację S-05: `npx supabase db push --dry-run`
- Checki `ci` i `smoke` na PR są zielone: `gh pr checks`

#### Manual Verification:

- Użytkownik zatwierdził `npx supabase db push` i migracja jest zastosowana
- Na preview, na telefonie, usunięcie testowego planu działa, a pozostałe plany zostają
- PR S-05 jest scalony do `main` przed PR S-03

---

## Testing Strategy

### Unit Tests:

- Brak: projekt nie ma runnera testów i ta zmiana go nie wprowadza.

### Integration Tests:

- Smoke obejmuje pełną ścieżkę API na prawdziwej bazie: utworzenie, izolację kont, usunięcie, kaskadę i ponowne usunięcie.

### Manual Testing Steps:

1. Utwórz dwa plany jednego dnia i sprawdź godziny na liście.
2. Otwórz okno, anuluj przyciskiem i Esc; oba plany zostają.
3. Usuń jeden plan i sprawdź, że drugi nadal się otwiera.
4. Otwórz listę w dwóch kartach, usuń plan w pierwszej, potem ten sam w drugiej.
5. Wyłącz sieć, potwierdź usunięcie, włącz sieć i ponów.
6. Usuń ostatni plan i sprawdź pusty stan.

## Performance Considerations

Każdy wiersz ładuje małą wyspę, ale wszystkie dzielą jeden pakiet JS. Lista ma kilka planów. Kaskada korzysta z indeksów unikalnych `(plan_id, position)` i `(day_id, position)`.

## Migration Notes

- Migracja tylko dodaje uprawnienie, więc działający kod produkcyjny pozostaje zgodny. Wycofanie to nowa migracja z `drop policy` i `revoke delete`.
- Usunięte plany są nie do odzyskania z poziomu aplikacji. Vercel rollback nie przywraca danych.
- Wymagania wstępne tego worktree: `nvm use`, `npm ci`, uruchomiony Docker z lokalnym Supabase oraz `.env` z lokalnymi wartościami i `ALLOW_PASSWORD_AUTH=true`. Jeśli port 4321 zajmuje S-03, uruchom serwer na innym i ustaw `BASE_URL`.

## References

- PRD: `context/foundation/prd.md` (FR-002, FR-007, Access Control)
- Roadmapa: `context/foundation/roadmap.md`, blok S-05
- Wzorzec endpointu: `src/pages/api/plans/import.ts`
- Wzorzec hooka: `src/components/hooks/useImportPlan.ts`
- Schemat i RLS: `supabase/migrations/20261228120000_plan_import.sql`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Baza, API i smoke

#### Automated

- [x] 1.1 Migracja stosuje się na lokalnej bazie bez resetu: `npx supabase migration up` — c8bcdce
- [x] 1.2 Lint bazy bez uwag: `npx supabase db lint` — c8bcdce
- [x] 1.3 Lint i typy przechodzą: `npm run lint && npx astro check` — c8bcdce
- [x] 1.4 Build przechodzi: `npm run build` — c8bcdce
- [x] 1.5 Smoke z nowymi krokami przechodzi na lokalnym serwerze: `npm run smoke` — c8bcdce

#### Manual

- [x] 1.6 Migracja zawiera tylko grant i politykę DELETE na `plans`, a jej timestamp jest wcześniejszy niż migracji w worktree S-03 — c8bcdce

### Phase 2: UI usuwania

#### Automated

- [x] 2.1 Lint i typy przechodzą, także reguła tokenów dla nowego komponentu: `npm run lint && npx astro check` — 87db3a9
- [x] 2.2 Build przechodzi: `npm run build` — 87db3a9
- [x] 2.3 Smoke nadal przechodzi: `npm run smoke` — 87db3a9
- [x] 2.4 Pliki S-03 nietknięte: `git diff --stat main -- ":(literal)src/pages/plans/[id]/days"` nic nie zwraca — 87db3a9

#### Manual

- [x] 2.5 Na szerokości telefonu usunięcie planu działa, a „Anuluj” i Esc niczego nie usuwają — 87db3a9
- [x] 2.6 Dwa plany z tego samego dnia da się odróżnić po godzinie na liście i w oknie — 87db3a9
- [x] 2.7 Bez sieci okno pokazuje błąd, a po jej powrocie ponowienie usuwa plan — 87db3a9
- [x] 2.8 Usunięcie planu skasowanego wcześniej w innej karcie odświeża listę bez błędu — 87db3a9
- [x] 2.9 Kitchen sink pokazuje kosz, okno i stan błędu, a fokus klawiatury jest widoczny i wraca na kosz po anulowaniu — 87db3a9

### Phase 3: Wdrożenie przed S-03

#### Automated

- [x] 3.1 Próbny push pokazuje tylko migrację S-05: `npx supabase db push --dry-run` — ac47221
- [x] 3.2 Checki `ci` i `smoke` na PR są zielone: `gh pr checks` — ac47221

#### Manual

- [x] 3.3 Użytkownik zatwierdził `npx supabase db push` i migracja jest zastosowana — ac47221
- [x] 3.4 Na preview, na telefonie, usunięcie testowego planu działa, a pozostałe plany zostają — ac47221
- [x] 3.5 PR S-05 jest scalony do `main` przed PR S-03 — ac47221
