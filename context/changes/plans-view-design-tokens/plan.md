# Widok `/` na tokenach i współdzielonych komponentach — plan implementacji

## Overview

Widok `/` przestaje używać literałów kolorów i ręcznych przycisków. Czyta tokeny z `src/styles/global.css`, używa `Button` i `Card` oraz pokazuje błąd bazy zamiast tracić cały ekran. Plan realizuje zarzuty C1–C5 z `research.md`.

## Current State Analysis

- `src/pages/index.astro` ma 17 trafień skanu literałów w 10 liniach, 0 klas tokenów i 0 importów z `src/components/ui`.
- Tokeny są poprawnie opublikowane (`global.css:75-111`), ale nic nie włącza `.dark`, a jego wartości są szare, nie fioletowo-granatowe.
- Pierścień fokusu `Button` (`ring-ring/50`) ma dziś 2,42–2,67:1, a po samym włączeniu `.dark` spadłby do 1,72–1,89:1.
- Największy `Button` ma 40 px; widok używa 48 px.
- `listPlans` rzuca wyjątek (`src/lib/services/plans.ts:34`), a widok go nie łapie.

## Desired End State

Ekran `/` wygląda prawie jak dziś (granat, fiolet, ta sama hierarchia), ale każdy kolor pochodzi z tokenu. Przy awarii bazy karta pokazuje komunikat i „Spróbuj ponownie”, a nagłówek i wylogowanie działają. Stany widać na `/dev/kitchen-sink` (tylko w dev). Literał koloru w oczyszczonym widoku zatrzymuje `npm run lint`.

### Key Discoveries:

- `Button asChild` w pliku `.astro` renderuje link bez żadnych stylów (sprawdzone renderem). Link stylujemy przez `class={buttonVariants(...)}`.
- `Button` z ikoną i tekstem renderuje się w `.astro` bez dodatkowego opakowania (sprawdzone renderem), więc `gap` działa.
- `--ring: oklch(0.87 0 0)` przy alfie 50% daje co najmniej 3,23:1 na tle, karcie i wierszu listy (obliczone dla obu kolorów gradientu). `purple-400` daje najwyżej 2,55:1.
- `no-restricted-syntax` z selektorami `Literal` i `TemplateElement` wykrywa wszystkie 10 linii w `index.astro` (sprawdzone próbną konfiguracją).
- Standardowy `button.tsx` z shadcn zawiera `ring-[3px]` i `text-white`, dlatego `src/components/ui/` nie wchodzi w zakres reguły ESLint.

## What We're NOT Doing

- Przerabianie pozostałych widoków (`/plans/new`, `/plans/[id]`, dni, `404`, logowanie). Sprawdzamy tylko, czy się nie zepsuły.
- Upraszczanie nadpisań w `ImportPlanForm.tsx:64` (deferred: inny widok).
- Globalna `500.astro` (deferred: dotyczy wszystkich tras).
- Nowa paleta, przełącznik motywu, `shadcn init`, narzędzie do testów zrzutów ekranu.
- Usuwanie planu (S-05) ani inne funkcje spoza PRD.
- Zmiana tekstu pustego stanu: „Nie masz jeszcze planu” zostaje, a „Dodaj plan” jest w nagłówku.

## Implementation Approach

Najpierw źródło wartości, potem widok, potem stany, na końcu zabezpieczenie. Fokus jest naprawiony w fazie 1, zanim widok zacznie używać `Button`. Aplikacja ma jeden, ciemny motyw: klasa `dark` jest na stałe na `<html>`, a `:root` dostaje tylko nowy `--background-mid`.

## Critical Implementation Details

- **State sequencing** — klasa `dark` i nowe wartości `.dark` muszą trafić do tego samego commita. Sama klasa pogarsza fokus na `/plans/new`.
- **Debug & observability** — `/` i `/dev/kitchen-sink` wymagają zalogowania. Dziś `supabase start` pada na nieistniejącym obrazie `postgrest:v17.2`; prawdopodobne źródło to `supabase/.temp/rest-version` (ignorowany przez git, powstaje po podpięciu projektu hostowanego). CI działa na repo bez tego pliku. Przed zmianą tego pliku zapytaj użytkownika.

## Phase 1: Tokeny i komponenty

### Overview

Tokeny opisują obecny wygląd, `Button` ma rozmiar dotykowy, a `Card` jest w repo. Żaden ekran nie zmienia się zauważalnie poza pierścieniem fokusu.

### Changes Required:

#### 1. Wartości tokenów

**File**: `src/styles/global.css`

**Intent**: Nadać `.dark` kolory, które ekrany mają dziś jako literały, i dopisać komentarz, skąd pochodzą. Obecne wpisy `:root` i `@theme inline` zostają.

**Contract**: Zmieniane wartości w `.dark`; pozostałe tokeny bez zmian.

| Token                                                                                                        | Wartość                            | Odpowiada                   |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------- | --------------------------- |
| `--background`                                                                                               | `oklch(0.166 0.026 269.4)`         | `#0a0e1a`                   |
| `--background-mid` (nowy, tylko dla `bg-cosmic`)                                                             | `oklch(0.201 0.041 269.8)`         | `#0f1529`                   |
| `--card`                                                                                                     | `oklch(1 0 0 / 10%)`               | `bg-white/10`               |
| `--popover`                                                                                                  | `oklch(0.201 0.041 269.8)`         | nieprzezroczyste tło warstw |
| `--foreground`, `--card-foreground`, `--popover-foreground`, `--secondary-foreground`, `--accent-foreground` | `oklch(1 0 0)`                     | `text-white`                |
| `--primary`                                                                                                  | `oklch(0.558 0.288 302.321)`       | `purple-600`                |
| `--primary-foreground`                                                                                       | `oklch(1 0 0)`                     | `text-white`                |
| `--secondary`                                                                                                | `oklch(1 0 0 / 5%)`                | `bg-white/5`                |
| `--accent`                                                                                                   | `oklch(1 0 0 / 15%)`               | `hover:bg-white/15`         |
| `--muted-foreground`                                                                                         | `oklch(0.932 0.032 255.585 / 80%)` | `text-blue-100/80`          |
| `--input`                                                                                                    | `oklch(1 0 0 / 20%)`               | `border-white/20`           |
| `--ring`                                                                                                     | `oklch(0.87 0 0)`                  | nowa: fokus ≥ 3:1           |

`--border` (`10%` bieli) już pasuje. `--background-mid` musi istnieć też w `:root`, z wartością `oklch(1 0 0)`. Utility `bg-cosmic` buduje gradient z `var(--background)` i `var(--background-mid)` zamiast z hexów.

#### 2. Włączenie motywu

**File**: `src/layouts/Layout.astro`

**Intent**: Włączyć ciemne tokeny wszędzie, bo cała aplikacja jest ciemna.

**Contract**: `<html lang="pl" class="dark">`.

#### 3. Rozmiar dotykowy przycisku

**File**: `src/components/ui/button.tsx`

**Intent**: Dać wspólny rozmiar 48 px, żeby widoki nie nadpisywały wysokości.

**Contract**: Nowy wariant `size: "touch"`: wysokość 48 px, `rounded-lg`, `text-base`, `px-4` także przy ikonie. Istniejące rozmiary i warianty bez zmian.

#### 4. Karta

**File**: `src/components/ui/card.tsx`

**Intent**: Dodać standardowy komponent przez `npx shadcn@latest add card`. Nie nadpisywać `button.tsx`, jeśli CLI o to zapyta.

**Contract**: Eksporty shadcn (`Card`, `CardHeader`, `CardTitle`, `CardContent`…), bez nowych zależności w `package.json`.

### Success Criteria:

#### Automated Verification:

- `npm run lint` przechodzi
- `npx astro check` przechodzi
- `npm run build` przechodzi
- `package.json` nie ma nowych zależności

#### Manual Verification:

- `/`, `/plans/new`, `/plans/[id]`, dzień planu, 404 i logowanie wyglądają jak wcześniej
- Fokus przycisku „Importuj plan” na `/plans/new` jest wyraźnie widoczny

**Implementation Note**: Po tej fazie zatrzymaj się na ręczne potwierdzenie.

---

## Phase 2: Widok `/` na tokenach

### Overview

Widok korzysta z ról i wspólnych komponentów. Skan literałów spada z 17 do 0.

### Changes Required:

#### 1. Lista planów jako komponent

**File**: `src/components/plans/PlanList.astro`

**Intent**: Wydzielić kartę z listą i pustym stanem, żeby kitchen sink renderował ten sam kod co widok, a S-05 miał jedno miejsce na usuwanie.

**Contract**: Props `{ plans: PlanSummary[] }` (typ z `src/types.ts`). Używa `Card`; wiersz to link min. 48 px z `bg-secondary`, `hover:bg-accent`, `border-border`. Nagłówek sekcji pozostaje `h2`; nazwa planu może się łamać. Zachować obecne odstępy i `rounded-2xl` karty przez `className`.

#### 2. Widok

**File**: `src/pages/index.astro`

**Intent**: Zastąpić literały rolami, a ręczne przyciski wspólnymi.

**Contract**: „Dodaj plan” to `<a class={buttonVariants({ size: "touch" })}>` (nie `asChild`). „Wyloguj” to `Button` z `type="submit"`, `variant="outline"`, `size="touch"`, na pełną szerokość. Tytuł: `text-foreground`, bez gradientu. Tekst pomocniczy: `text-muted-foreground`. Tło: `bg-cosmic`.

#### 3. Fokus linków listy

**File**: `src/components/plans/PlanList.astro`

**Intent**: Wiersze listy mają ten sam pierścień co `Button`, zamiast zależeć od przeglądarki.

**Contract**: `focus-visible` z tokenem `ring`, w tej samej postaci co `button.tsx:8`. Grubość bez wartości arbitralnej (`ring-3`).

### Success Criteria:

#### Automated Verification:

- Skan literałów z `/10x-ui` na `index.astro` i `PlanList.astro` zwraca 0 trafień
- `npm run lint` przechodzi
- `npx astro check` przechodzi
- `npm run build` przechodzi

#### Manual Verification:

- `/` przy 390 px i na desktopie zachowuje układ i kolory względem zrzutów z researchu
- Oba przyciski i wiersze planów mają 48 px wysokości
- Klawisz Tab pokazuje wyraźny fokus na „Dodaj plan”, każdym planie i „Wyloguj”
- „Dodaj plan”, wejście w plan i „Wyloguj” działają

**Implementation Note**: Po tej fazie zatrzymaj się na ręczne potwierdzenie.

---

## Phase 3: Stany i kitchen sink

### Overview

Awaria bazy ma własny stan, a wszystkie stany widoku można obejrzeć na jednej stronie.

### Changes Required:

#### 1. Stan błędu

**File**: `src/components/plans/PlanList.astro`

**Intent**: Odróżnić „nie udało się wczytać” od „nie masz planów”.

**Contract**: `plans: PlanSummary[] | null`; `null` oznacza błąd. Karta pokazuje `role="alert"` z tekstem „Nie udało się wczytać planów” (`text-destructive`, z ikoną, więc nie tylko kolorem) i link „Spróbuj ponownie” do `/` w stylu `buttonVariants` `outline`/`touch`.

#### 2. Obsługa wyjątku

**File**: `src/pages/index.astro`

**Intent**: Złapać błąd `listPlans`, zapisać go w logu serwera i przekazać `null`.

**Contract**: Kontrakt `listPlans` bez zmian (nadal rzuca). Log przez `console.error`, jak w `src/middleware.ts:29`, bez e-maila i danych planu. Odpowiedź ma status 200, a nagłówek i stopka renderują się normalnie.

#### 3. Kitchen sink

**File**: `src/pages/dev/kitchen-sink.astro`

**Intent**: Pokazać stany obok siebie na prawdziwych komponentach, jako dowód teraz i punkt porównania dla następnych zmian.

**Contract**: Gdy `import.meta.env.DEV` jest fałszywe, zwraca 404. Renderuje `PlanList` z danymi (w tym długa nazwa), pusty i z błędem oraz `Button` w `default`, `outline` i `disabled`. Dane są fikcyjne. Middleware bez zmian: strona wymaga zalogowania.

Macierz stanów:

| Stan                  | Gdzie pokazany                                                                  |
| --------------------- | ------------------------------------------------------------------------------- |
| default, empty, error | sekcje `PlanList` na stronie                                                    |
| hover, focus-visible  | te same kontrolki, najechane i wybrane klawiaturą; osobne zrzuty                |
| disabled              | `Button disabled` na stronie; na `/` N/A, bo żadna kontrolka nie bywa wyłączona |
| loading               | N/A: strona SSR bez pobierania danych w przeglądarce                            |

#### 4. Zrzuty

**File**: `context/changes/plans-view-design-tokens/screenshots/after/`

**Intent**: Zapisać bramkę wizualną dla przeglądu.

**Contract**: Kitchen sink i `/` w 390×844 oraz 1280×800, plus hover i fokus. Tylko fikcyjne konto i dane, bo repo jest publiczne.

### Success Criteria:

#### Automated Verification:

- Skan literałów na `index.astro`, `PlanList.astro` i `kitchen-sink.astro` zwraca 0 trafień
- `npm run lint` przechodzi
- `npx astro check` przechodzi
- `npm run build` przechodzi
- Przy błędzie API bazy `/` zwraca 200 z „Nie udało się wczytać planów” i „Wyloguj”
- Przy pustej liście `/` pokazuje „Nie masz jeszcze planu”, bez komunikatu błędu
- Zmierzony pierścień fokusu ma co najmniej 3:1 na tle, karcie i wierszu

#### Manual Verification:

- Zrzuty desktop i mobile wszystkich stanów są zaakceptowane
- `/dev/kitchen-sink` na podglądzie Vercela zwraca 404 po zalogowaniu

**Implementation Note**: Po tej fazie zatrzymaj się na ręczne potwierdzenie. Punkt o podglądzie Vercela można domknąć dopiero po otwarciu PR.

---

## Phase 4: Utrwalenie

### Overview

Następny agent zna źródło tokenów, a linter zatrzymuje powrót literałów.

### Changes Required:

#### 1. Reguła ESLint

**File**: `eslint.config.js`

**Intent**: Zablokować literały kolorów i wartości arbitralne w oczyszczonych plikach, w pre-commit i CI.

**Contract**: `no-restricted-syntax` na poziomie `error`, selektory `Literal` i `TemplateElement`, wzorzec ze skanu `/10x-ui`, komunikat wskazujący `src/styles/global.css`. Zakres to jawna lista: `src/pages/index.astro`, `src/components/plans/PlanList.astro`, `src/pages/dev/kitchen-sink.astro`, z komentarzem, że kolejne oczyszczone widoki się tu dopisuje. `src/components/ui/` jest poza zakresem.

#### 2. Reguły agenta

**File**: `CLAUDE.md`, `AGENTS.md`

**Intent**: Dopisać krótki blok UI w „Key conventions”, identyczny w obu plikach.

**Contract**: Poza blokiem `<!-- BEGIN @przeprogramowani/10x-cli -->`. Treść: tokeny są w `global.css` (`.dark` to jedyny używany motyw); przed utworzeniem komponentu sprawdź `src/components/ui/`; bez literałów kolorów i wartości arbitralnych w widokach; link jako przycisk przez `buttonVariants()`, nie `asChild` w `.astro`; kontrolki dotykowe `size="touch"`; stany na `/dev/kitchen-sink`; oczyszczony widok dopisz do reguły ESLint.

### Success Criteria:

#### Automated Verification:

- `npm run lint` przechodzi
- Tymczasowe `bg-purple-600` w `index.astro` powoduje błąd lintera, po czym jest cofnięte
- Blok UI jest identyczny w `CLAUDE.md` i `AGENTS.md`, poza blokiem 10x-cli
- `npx astro check` i `npm run build` przechodzą
- `npm run smoke` przechodzi lokalnie albo w jobie `smoke` w CI

#### Manual Verification:

- Treść reguł UI jest zaakceptowana

---

## Testing Strategy

### Unit Tests:

- Brak runnera w repo i nie dodajemy go w tej zmianie.

### Integration Tests:

- `npm run smoke` sprawdza logowanie i render `/` dla zalogowanego.
- Stan błędu i pusty: atrapa API Supabase w katalogu tymczasowym (jak w researchu), poza repo.

### Manual Testing Steps:

1. Zaloguj się i przejdź `/` klawiaturą od „Dodaj plan” do „Wyloguj”.
2. Wejdź w plan i w dzień, wróć; sprawdź tło i czytelność.
3. Na `/plans/new` wpisz tekst i ustaw fokus na „Importuj plan”.
4. Otwórz `/dev/kitchen-sink` w 390 px i na desktopie.

## Performance Considerations

`Button` i `Card` renderują się na serwerze bez dyrektywy `client:*`, więc `/` nie dostaje nowego JavaScriptu.

## Migration Notes

Bez zmian w bazie i zmiennych środowiskowych. Wycofanie to revert commitów; fazę 1 cofa się na końcu, bo pozostałe z niej korzystają.

## References

- Research i zarzuty: `context/changes/plans-view-design-tokens/research.md`
- Wzorzec fokusu: `src/components/ui/button.tsx:8`
- Wzorzec logowania błędu: `src/middleware.ts:27-30`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Tokeny i komponenty

#### Automated

- [x] 1.1 `npm run lint` przechodzi — 9044df9
- [x] 1.2 `npx astro check` przechodzi — 9044df9
- [x] 1.3 `npm run build` przechodzi — 9044df9
- [x] 1.4 `package.json` nie ma nowych zależności — 9044df9

#### Manual

- [x] 1.5 `/`, `/plans/new`, `/plans/[id]`, dzień planu, 404 i logowanie wyglądają jak wcześniej — 9044df9
- [x] 1.6 Fokus przycisku „Importuj plan” na `/plans/new` jest wyraźnie widoczny — 9044df9

### Phase 2: Widok `/` na tokenach

#### Automated

- [x] 2.1 Skan literałów z `/10x-ui` na `index.astro` i `PlanList.astro` zwraca 0 trafień — e721c0a
- [x] 2.2 `npm run lint` przechodzi — e721c0a
- [x] 2.3 `npx astro check` przechodzi — e721c0a
- [x] 2.4 `npm run build` przechodzi — e721c0a

#### Manual

- [x] 2.5 `/` przy 390 px i na desktopie zachowuje układ i kolory względem zrzutów z researchu — e721c0a
- [x] 2.6 Oba przyciski i wiersze planów mają 48 px wysokości — e721c0a
- [x] 2.7 Klawisz Tab pokazuje wyraźny fokus na „Dodaj plan”, każdym planie i „Wyloguj” — e721c0a
- [x] 2.8 „Dodaj plan”, wejście w plan i „Wyloguj” działają — e721c0a

### Phase 3: Stany i kitchen sink

#### Automated

- [x] 3.1 Skan literałów na `index.astro`, `PlanList.astro` i `kitchen-sink.astro` zwraca 0 trafień — 65e9ef8
- [x] 3.2 `npm run lint` przechodzi — 65e9ef8
- [x] 3.3 `npx astro check` przechodzi — 65e9ef8
- [x] 3.4 `npm run build` przechodzi — 65e9ef8
- [x] 3.5 Przy błędzie API bazy `/` zwraca 200 z „Nie udało się wczytać planów” i „Wyloguj” — 65e9ef8
- [x] 3.6 Przy pustej liście `/` pokazuje „Nie masz jeszcze planu”, bez komunikatu błędu — 65e9ef8
- [x] 3.7 Zmierzony pierścień fokusu ma co najmniej 3:1 na tle, karcie i wierszu — 65e9ef8

#### Manual

- [x] 3.8 Zrzuty desktop i mobile wszystkich stanów są zaakceptowane — 65e9ef8
- [x] 3.9 `/dev/kitchen-sink` na podglądzie Vercela zwraca 404 po zalogowaniu — 65e9ef8

### Phase 4: Utrwalenie

#### Automated

- [x] 4.1 `npm run lint` przechodzi — d6cad20
- [x] 4.2 Tymczasowe `bg-purple-600` w `index.astro` powoduje błąd lintera, po czym jest cofnięte — d6cad20
- [x] 4.3 Blok UI jest identyczny w `CLAUDE.md` i `AGENTS.md`, poza blokiem 10x-cli — d6cad20
- [x] 4.4 `npx astro check` i `npm run build` przechodzą — d6cad20
- [x] 4.5 `npm run smoke` przechodzi lokalnie albo w jobie `smoke` w CI — d6cad20

#### Manual

- [x] 4.6 Treść reguł UI jest zaakceptowana — d6cad20
