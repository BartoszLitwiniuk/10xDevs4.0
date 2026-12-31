<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Workout Set Logging (S-03)

- **Plan**: context/changes/workout-set-logging/plan.md
- **Scope**: Phases 1-3 of 4 (przed migracją na hostowanym Supabase)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-31
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 5 warnings, 3 observations
- **Triage**: Fixed F1-F8

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Zakres: `eaf005a..8887129` (po rebase). Wszystkie zaplanowane elementy istnieją, a lista „What We're NOT Doing" jest zachowana. Dodatki bez wpływu na zakres: `useContinuedWorkout.ts`, `workout-api.ts`, obsługa fokusu, szerszy typ `readJson`. Izolacja użytkowników (RLS, granty kolumnowe) bez uwag.

## Success criteria evidence (2026-12-31)

- `npm run lint`, `npx astro check`, `npm run build`, `npx supabase db lint`: pass
- `npm run smoke` na porcie 4322: pass; `plans.ts` bez różnic względem `origin/main`
- `npx supabase migration list --local`: `20261231173000` zastosowana i najpóźniejsza
- Kroki ręczne potwierdził użytkownik; 3.5-3.12 przeszły w headless Chrome (375 px), stany z 3.13 obejrzano na zrzucie
- Nie sprawdzano: przejścia kitchen sink klawiszem Tab, czytnika ekranu, prawdziwego telefonu (faza 4)
- F1-F6 wynikają z analizy kodu; przed poprawkami nie odtwarzano ich w przeglądarce

## Findings

### F1 — Spóźnione żądanie może nadpisać lub usunąć nowszy zapis

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useWorkout.ts:41-46; src/lib/services/workouts.ts:122-159
- **Detail**: Po 10 s przeglądarka przestaje czekać, ale serwer może dokończyć zapis później. Przykład: usunięcie serii przekracza limit, użytkownik zmienia zdanie, edytuje serię i widzi „zapisana", a spóźnione usunięcie kasuje ją z bazy. Podobnie stara edycja może nadpisać nowszą. Potrzebne są naraz: przekroczony limit, zmiana decyzji i odwrócona kolejność. Zwykłe „Ponów" bez zmian jest bezpieczne.
- **Fix A ⭐ Recommended**: Limit czasu zapytań zapisu do Supabase po stronie serwera (ok. 8 s, krótszy niż w przeglądarce)
  - Strength: Mała zmiana bez schematu; serwer zwykle kończy pracę, zanim użytkownik może zmienić decyzję.
  - Tradeoff: Zmniejsza ryzyko, ale go nie usuwa: nie obejmuje żądań opóźnionych w sieci.
  - Confidence: MEDIUM — wybór zależy od tego, jak rzadkie są takie opóźnienia.
  - Blind spot: Nie sprawdzono, czy przerwanie żądania przerywa zapytanie w Postgresie.
- **Fix B**: Kolumna `revision` w `workout_sets`; baza odrzuca zmiany starsze niż zapisane
  - Strength: Usuwa problem nadpisania i spóźnionego usunięcia; schemat jest najtańszy do zmiany przed `db push`.
  - Tradeoff: Nowa migracja, zmiany w API, hooku i smoke; seria usunięta przed spóźnionym pierwszym zapisem nadal może wrócić.
  - Confidence: MEDIUM — znany wzorzec, ale więcej kodu niż wymaga MVP.
  - Blind spot: Edycja tej samej serii w dwóch kartach wymaga osobnej decyzji.
- **Decision**: FIXED (Fix A) — limit 8 s na zapis, zmianę i usunięcie serii. Test z zablokowanym wierszem: błąd po 8,5 s, bez spóźnionego zapisu, „Ponów" zapisuje. Baza sama też przerywa zapytania użytkownika po 8 s (`statement_timeout`), więc ten test nie rozróżnia obu limitów. Żądania opóźnione w sieci pozostają zaakceptowanym ryzykiem

### F2 — Serie można zmieniać podczas startu i kończenia treningu

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/workouts/WorkoutView.tsx:118-132; src/components/hooks/useWorkout.ts:163-174
- **Detail**: `busy` blokuje tylko przyciski treningu. Edycja serii w trakcie „Rozpocznij nowy trening" znika z ekranu po odpowiedzi serwera, więc jej nieudany zapis nie pokaże żadnego błędu. Seria dodana w trakcie „Zakończ trening" może dostać 409 i nigdy się nie zapisze.
- **Fix**: Objąć listę ćwiczeń elementem z `inert={busy}`.
- **Decision**: FIXED — `inert={busy}` na liście ćwiczeń; sprawdzone w Chrome przy opóźnionym kończeniu

### F3 — „Ponów" i „Odśwież stronę" bez wyjścia, gdy zapis nie może się udać

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/components/workouts/SetRow.tsx; src/lib/workout-api.ts:27-32
- **Detail**: Po 409 `workout_finished` i po 404 `set_not_found` przy edycji „Ponów" zawsze zwraca ten sam błąd, a rada „Odśwież stronę" kasuje wpisane wartości. Edycja serii po usunięciu planu nie wspomina o planie, choć „Desired End State" tego wymaga: API zwraca wtedy `set_not_found`.
- **Fix**: Dla tych dwóch kodów pokazać „Usuń" zamiast „Ponów" i zmienić komunikaty: „Trening jest już zakończony, tej serii nie da się dodać." oraz „Ta seria już nie istnieje. Mogła zostać usunięta razem z planem."
  - Strength: Zawsze jest działające wyjście, a treść zgadza się z planem.
  - Tradeoff: Odchodzi od zapisu planu, że 409 prosi o odświeżenie.
  - Confidence: HIGH — usunięcie takiego wiersza już dziś działa (404 przy DELETE to sukces).
  - Blind spot: Po 409 ekran nadal pokazuje trening w toku; „Zakończ trening" go wyrówna.
- **Decision**: FIXED — „Usuń" zamiast „Ponów" dla `workout_finished` i `set_not_found`, nowe komunikaty; oba przypadki sprawdzone w Chrome. Świadome odejście od zapisu planu o odświeżeniu przy 409

### F4 — „Zakończ trening" po cichu odrzuca wpisaną, niezapisaną serię

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/workouts/WorkoutView.tsx:134-139; src/components/workouts/ExerciseCard.tsx:84-97
- **Detail**: Użytkownik wpisuje ostatnią serię, nie klika „Zapisz" i kończy trening. Formularz znika z wartościami, a do zakończonego treningu nie można dodać serii.
- **Fix**: Zablokować „Zakończ trening", gdy formularz serii jest otwarty, z podpowiedzią „Zapisz lub anuluj otwartą serię".
  - Strength: Chroni ostatnią serię; ten sam wzorzec co blokada przy niezapisanych seriach.
  - Tradeoff: Dodatkowe stuknięcie, gdy formularz został otwarty przypadkiem.
  - Confidence: HIGH — zachowanie wynika wprost z kodu.
  - Blind spot: None significant.
- **Decision**: FIXED — otwarty formularz (nowej lub edytowanej serii) blokuje zakończenie i start nowego treningu, z podpowiedzią

### F5 — Pytanie „Kontynuuj" może wrócić w trakcie treningu

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/hooks/useContinuedWorkout.ts:3-24
- **Detail**: Zapamiętana data jest porównywana przy każdym renderze. Po kontynuowaniu starego treningu, odświeżeniu strony i przejściu przez północ serie znikają za pytaniem. Dane nie giną, bo „Kontynuuj" je przywraca. Data jest też liczona w strefie telefonu, a serwer używa Europe/Warsaw.
- **Fix**: Odczytać zapamiętany wybór raz na załadowanie strony i liczyć datę w Europe/Warsaw.
- **Decision**: FIXED — data ustalana raz na załadowanie strony, w Europe/Warsaw; sprawdzone z przesuniętym zegarem

### F6 — Fokus trafia w złe miejsce w dwóch przypadkach

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/workouts/ExerciseCard.tsx:28-33, 61-73, 99-107
- **Detail**: Po usunięciu serii fokus ginie, bo przycisk „Dodaj serię" jest już na ekranie i `autoFocus` nie działa. Po przejściu z formularza nowej serii do edycji istniejącej fokus może zabrać przycisk zamiast formularza.
- **Fix**: Czyścić `returnFocus` przy otwieraniu formularza i po usunięciu ustawiać fokus przez ref.
- **Decision**: FIXED — po usunięciu fokus na „Dodaj serię", a gdy go nie ma, na nazwie ćwiczenia; pierwszy wariant i formularz edycji sprawdzone w Chrome

### F7 — Smoke nie sprawdza części izolacji użytkowników

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/smoke.mjs:249-260
- **Detail**: Drugie konto próbuje tylko edycji serii i startu treningu. Brakuje usunięcia serii, zakończenia treningu i dodania serii do cudzego treningu. Reguły w bazie wyglądają poprawnie, więc chodzi o ochronę przed regresją.
- **Fix**: Dodać trzy kroki obok istniejących.
- **Decision**: FIXED — trzy kroki izolacji i kontrola, że cudze konto nic nie zmieniło; przy podstawieniu własnego konta kroki kończą się błędem

### F8 — Drobne braki w komunikatach

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/workouts/SetRow.tsx:53-55; src/components/workouts/SetForm.tsx:97; src/components/workouts/WorkoutView.tsx:58-69
- **Detail**: Czytnik ekranu nie słyszy udanego zapisu; `22,555` jest odrzucane bez informacji o 2 miejscach po przecinku; baner sesji nie mówi, że trzeba wrócić na to samo konto (inne konto pokaże „Ten trening już nie istnieje" i ukryje niezapisane serie).
- **Fix**: Ogłaszać „Zapisano", dopisać limit miejsc po przecinku i „tym samym kontem".
- **Decision**: FIXED — jeden stały region `role="status"` ogłasza zapis i usunięcie, uzupełnione komunikaty; bez testu z czytnikiem ekranu
