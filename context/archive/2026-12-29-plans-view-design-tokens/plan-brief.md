# Widok `/` na tokenach i współdzielonych komponentach — Plan Brief

> Full plan: `context/changes/plans-view-design-tokens/plan.md`
> Research: `context/changes/plans-view-design-tokens/research.md`

## What & Why

Lista planów (`/`) ma kolory wpisane na sztywno i ręcznie robione przyciski, mimo że repo ma tokeny i `Button`. Porządkujemy to teraz, zanim zapis serii (S-03) i usuwanie planu (S-05) skopiują ten wzorzec.

## Starting Point

Widok ma 17 trafień skanu literałów i nie używa żadnego tokenu. Tokeny `.dark` istnieją, ale są szare i nic ich nie włącza. Błąd bazy zabiera użytkownikowi cały ekran.

## Desired End State

Ekran wygląda prawie jak dziś, ale każdy kolor ma jedno źródło. Przy awarii użytkownik widzi komunikat i „Spróbuj ponownie”, a reszta ekranu działa. Fokus klawiatury jest wyraźny, a powrót literałów zatrzymuje linter.

## Key Decisions Made

| Decision           | Choice                                              | Why (1 sentence)                                                  | Source          |
| ------------------ | --------------------------------------------------- | ----------------------------------------------------------------- | --------------- |
| Wygląd             | Obecny fiolet i granat jako wartości `.dark`        | Ekran pasuje do widoków, których nie przerabiamy.                 | Plan            |
| Gradienty          | Tło zostaje, tytuł jednolity                        | Tło jest wspólne dla 6 stron, a tytuł zyskuje mierzalny kontrast. | Plan            |
| Fokus              | `--ring: oklch(0.87 0 0)` przed podmianą przycisków | Obecne wartości dają mniej niż 3:1.                               | Research + Plan |
| Przyciski          | `Button` z nowym rozmiarem `touch` (48 px)          | Największy obecny ma 40 px.                                       | Research        |
| Stan błędu         | Komunikat w karcie                                  | Awaria nie udaje pustej listy i nie blokuje ekranu.               | Plan            |
| Kitchen sink       | `/dev/kitchen-sink`, 404 poza dev                   | Prawdziwe komponenty bez nowych zależności.                       | Plan            |
| Kontrola literałów | Reguła ESLint dla oczyszczonych plików              | Działa w pre-commit i CI bez nowych narzędzi.                     | Plan            |

## Scope

**In scope:** tokeny `.dark`, klasa `dark`, `Button` `touch`, `Card`, widok `/`, stan błędu, kitchen sink, reguła ESLint, zasady w `CLAUDE.md` i `AGENTS.md`.

**Out of scope:** pozostałe widoki (tylko kontrola regresji), globalna `500.astro`, nowa paleta, przełącznik motywu, testy zrzutów ekranu, usuwanie planu.

## Architecture / Approach

`global.css` (wartości) → `Button`/`Card` → `PlanList.astro` → `/` i `/dev/kitchen-sink`. Obie strony renderują ten sam `PlanList`, więc podgląd nie rozjedzie się z widokiem.

## Phases at a Glance

| Phase                    | What it delivers                        | Key risk                                                    |
| ------------------------ | --------------------------------------- | ----------------------------------------------------------- |
| 1. Tokeny i komponenty   | Wartości, klasa `dark`, `touch`, `card` | Tokeny działają globalnie, trzeba obejrzeć wszystkie ekrany |
| 2. Widok `/` na tokenach | Skan 17 → 0, wspólne komponenty         | Drobne różnice odstępów w karcie                            |
| 3. Stany i kitchen sink  | Stan błędu, podgląd, zrzuty             | Kitchen sink nie może działać na produkcji                  |
| 4. Utrwalenie            | ESLint i zasady UI                      | Nowe widoki trzeba dopisywać do listy                       |

**Prerequisites:** Node z `.nvmrc`; działające lokalne logowanie. Dziś `supabase start` pada na obrazie `postgrest:v17.2`.
**Estimated effort:** 4 fazy, każda z krótkim ręcznym sprawdzeniem.

## Open Risks & Assumptions

- Lokalny Supabase trzeba naprawić albo sprawdzać widok na atrapie API i na podglądzie Vercela.
- Fokus mierzono tylko w Chrome; Safari i Firefox nie były sprawdzane.
- Drobne widoczne zmiany: „Wyloguj” ma tekst 16 px zamiast 14 px oraz ciemniejsze tło i słabszą zmianę po najechaniu (wariant `outline`), a „Dodaj plan” po najechaniu ciemnieje zamiast jaśnieć.

## Success Criteria (Summary)

- Lista planów wygląda znajomo i działa na telefonie z celami dotyku 48 px.
- Awaria bazy daje jasny komunikat i możliwość ponowienia.
- Literał koloru w oczyszczonym widoku nie przejdzie przez `npm run lint`.
