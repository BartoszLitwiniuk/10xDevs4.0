<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Widok `/` na tokenach i współdzielonych komponentach

- **Plan**: context/changes/plans-view-design-tokens/plan.md
- **Scope**: Full plan (commits `9044df9`, `e721c0a`, `65e9ef8`, `d6cad20`)
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-29
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 5 observations (runda 1: F1-F2, runda 2: F3-F7)
- **Note**: rundę 1 wykonał agent, który pisał kod. Rundę 2 wykonało na commitach `430d192..f4bb95d` dwóch niezależnych subagentów (zgodność z planem; bezpieczeństwo i jakość), bez wglądu w ten raport. Ustalenia F3 i F4 główny agent potwierdził uruchomieniem.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Udokumentowane odstępstwa od planu (bez wpływu na cel): link używa `cn(buttonVariants(...))`, bo samo `buttonVariants()` nie rozstrzyga konfliktu klas; pakiet `cn` dodany przez shadcn CLI został usunięty; `AGENTS.md` jest dowiązaniem do `CLAUDE.md`, więc blok UI jest jeden.

Kontrole uruchomione ponownie: lint, `astro check`, build, smoke — wszystkie przechodzą. Zbudowana funkcja uruchomiona lokalnie zwraca 404 dla `/dev/kitchen-sink`. Punkt ręczny 3.9 (ten sam test na podglądzie Vercela) potwierdzony przez użytkownika 2026-12-29 w PR #10.

## Findings

### F1 — Smoke test nie wykryje już awarii listy planów

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/smoke.mjs (krok „home renders for signed-in user")
- **Detail**: Krok sprawdza tylko status 200. Przed zmianą błąd `listPlans` dawał 500 i test padał. Teraz `/` łapie błąd i zwraca 200 z komunikatem, więc np. brak migracji lub zła polityka RLS w CI przejdzie niezauważona. Plan tego nie przewidział.
- **Fix**: Dodać do kroku sprawdzenie treści: świeże konto musi zobaczyć „Nie masz jeszcze planu".
- **Decision**: FIXED

### F2 — Komentarz w global.css wskazuje ścieżkę, która zniknie po archiwizacji

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/styles/global.css:44
- **Detail**: Komentarz odsyła do `context/changes/plans-view-design-tokens/plan.md`, a `/10x-archive` przenosi folder do `context/archive/`.
- **Fix**: Zastąpić ścieżkę samym identyfikatorem zmiany `plans-view-design-tokens`.
- **Decision**: FIXED

## Runda 2 — niezależny przegląd

Bramki uruchomione ponownie na `f4bb95d`: lint, `astro check`, build i smoke przechodzą; skan literałów daje 0 w trzech plikach. Żaden element planu nie jest pominięty, a granice zakresu są zachowane.

Punkty ręczne 1.5, 1.6, 2.8, 3.9 i 4.6 nie mają osobnego dowodu w repo. Użytkownik potwierdził je w rozmowie przed odhaczeniem, więc nie są ustaleniem.

### F3 — Reguła tokenów po cichu pomija widoki z `[id]` w ścieżce

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: eslint.config.js:75-92
- **Detail**: Wpisy `files` to wzorce glob, więc `[id]` oznacza klasę znaków. Po dopisaniu `src/pages/plans/[id].astro` do `tokenOnlyFiles`, zgodnie z `CLAUDE.md`, lint jest zielony, ale reguła nie działa. Potwierdzone przez `calculateConfigForFile`. Trzy obecne pliki nie mają nawiasów, więc dziś nic nie jest przepuszczane.
- **Fix**: Uciekać nawiasy w kodzie: `files: tokenOnlyFiles.map((file) => file.replace(/[[\]]/g, "\\$&"))`.
- **Decision**: FIXED

### F4 — Wzorzec ESLint przepuszcza część zakazanych literałów

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: eslint.config.js:82-87
- **Detail**: Przechodzą m.in. `border-t-red-500`, `border-x-white/10`, `ring-offset-black`, `placeholder-gray-400`, `w-[50%]` i `h-[calc(100vh-4rem)]`, choć `CLAUDE.md` ich zabrania.
- **Fix**: Dopasowywać nazwę koloru zamiast listy prefiksów oraz dowolną wartość w nawiasach. Sprawdzone: łapie powyższe przykłady, a w trzech plikach ma 0 trafień.
- **Decision**: FIXED

### F5 — „Wyloguj" ma ciemniejsze tło, niż zapowiadał plan

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/pages/index.astro:45
- **Detail**: Wariant `outline` daje tło ok. 6% bieli (hover 10%) zamiast 10% (hover 20%). Brief wymienia tylko zmianę rozmiaru tekstu. Opis PR #10 podaje tę różnicę.
- **Fix**: Zaakceptować wspólny wariant i dopisać różnicę do `plan-brief.md`.
- **Decision**: FIXED

### F6 — `text-primary` jest za ciemny na tekst

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/styles/global.css:54, src/components/ui/button.tsx:19
- **Detail**: Według obliczeń recenzenta `--primary` jako tekst ma 3,48:1 na tle i 2,49:1 na karcie, poniżej 4,5:1. Według recenzenta wariant `link` nie jest dziś nigdzie użyty.
- **Fix**: Dopisać do UI contract w `CLAUDE.md`, że `primary` jest kolorem wypełnienia, nie tekstu.
- **Decision**: FIXED

### F7 — `CLAUDE.md` błędnie opisuje listę publicznych ścieżek

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: CLAUDE.md (Auth flow), src/middleware.ts:5-13
- **Detail**: Sprzed tej zmiany. Dokument mówi o prefiksie `/api/auth/`, a kod ma dokładną listę, więc nowa trasa pod tym prefiksem jest chroniona. Kod jest bezpieczniejszy niż opis.
- **Fix**: Poprawić opis w `CLAUDE.md` na dokładną listę ścieżek.
- **Decision**: FIXED
