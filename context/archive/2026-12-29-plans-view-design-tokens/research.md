---
date: 2026-12-29T19:07:48+0100
researcher: Claude (Opus 5.6)
git_commit: 430d192f4508dfd94d386087be23f4c7640af1e3
branch: main
repository: 10xDevs4.0
topic: "Audyt UI widoku / — tokeny, współdzielone komponenty, stany"
tags: [research, ui, design-tokens, index-astro, button]
status: complete
last_updated: 2026-12-29
last_updated_by: Claude (Opus 5.6)
last_updated_note: "Zachowanie Button asChild w .astro potwierdzone renderem"
---

# Research: audyt UI widoku `/`

## Research Question

Dwukierunkowy audyt `src/pages/index.astro` (źródło → widoki, widok → źródło), weryfikacja 5 kandydatów na zarzuty, zrzuty desktop i mobile, wpływ zmian tokenów na `ImportPlanForm`.

## Summary

- Widok ma 17 trafień skanu literałów w 10 liniach, 0 klas tokenów i 0 importów z `src/components/ui`. Źródło tokenów (`src/styles/global.css:6-111`) jest kompletne i poprawnie opublikowane, ale poza `button.tsx` i bazą w `global.css:117-124` nic go w `src` nie czyta.
- Kandydaci 1, 3, 4 i 5 potwierdzeni. Kandydat 2 potwierdzony częściowo: brak `.dark` jest faktem, ale obecny natywny fokus na `/` jest w Chrome dobrze widoczny.
- **Pułapka dla planu:** przejście na `Button` albo samo dodanie `.dark` pogorszy fokus. Pierścień `Button` (`ring-ring/50`) ma 2,42–2,67:1 na jasnych tokenach i 1,72–1,89:1 na ciemnych. Wartość `--ring` trzeba zmienić przed podmianą przycisków.
- Kontrast tekstu na `/` jest dobry (zmierzone elementy: co najmniej 5,54:1), więc zmiana nie naprawia czytelności tekstu; ma jej nie pogorszyć.

## Charges

| #   | Kategoria                         | Plik:linia                                                                                        | Wpływ na użytkownika                                                                                                                              | Poprawka                                                                                                                                                                             |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Brakujące tokeny                  | `src/pages/index.astro:13,16,21,28,29,31,38,50,55` (i utility `src/styles/global.css:113-115`)    | Każdy nowy ekran dostaje własne odcienie, więc aplikacja wygląda niespójnie między listą planów a treningiem.                                     | Nadać istniejącym tokenom wartości obecnego wyglądu i użyć ról w widoku (mapa niżej).                                                                                                |
| C2  | Brakujące tokeny                  | `src/layouts/Layout.astro:14`, `src/styles/global.css:25,41,59`, `src/components/ui/button.tsx:8` | Po przejściu na `Button` osoba używająca klawiatury gorzej zobaczy, który element jest aktywny (pierścień poniżej 3:1).                           | Włączyć `.dark` w `Layout.astro` i w tej samej fazie ustawić w `.dark` `--ring` tak, by pierścień z alfą 50% miał ≥ 3:1 na tle i na karcie.                                          |
| C3  | Brakujący współdzielony komponent | `src/pages/index.astro:19-25`, `src/pages/index.astro:53-58`                                      | Przyciski na kolejnych ekranach różnią się rozmiarem, zaokrągleniem i fokusem, a podmiana 1:1 zmniejszyłaby cel dotyku z 48 px do najwyżej 40 px. | Dodać do `buttonVariants` rozmiar 48 px; link stylować przez `buttonVariants()`, przycisk przez `Button`.                                                                            |
| C4  | Brakujący współdzielony komponent | `src/pages/index.astro:28`, `src/pages/index.astro:38`                                            | Usuwanie planu (S-05) i zapis serii (S-03) powielą ręczne karty, więc te same elementy zaczną wyglądać różnie.                                    | Dodać `card` przez `npx shadcn@latest add card` i użyć na `/`; wiersz listy zbudować z tokenów. Pozostałe widoki: deferred (jeden widok na zmianę).                                  |
| C5  | Przypadkowa architektura          | `src/pages/index.astro:9`, `src/lib/services/plans.ts:34`, brak `src/pages/500.astro`             | Przy błędzie bazy użytkownik traci cały ekran i nie wie, czy jego plany przepadły ani co zrobić.                                                  | Obsłużyć błąd `listPlans` w widoku: komunikat z tokenem `destructive` i „Spróbuj ponownie”, nagłówek i wylogowanie zostają. Globalna `500.astro`: deferred, dotyczy wszystkich tras. |

## Detailed Findings

### Źródło → widoki

- `:root` (`global.css:6-39`) i `.dark` (`global.css:41-73`) trzymają wartości, `@theme inline` (`global.css:75-111`) publikuje je przez `var()`. Podział jest poprawny.
- W `src` nic nie ustawia klasy `dark` (grep `class="dark` i `.dark` trafia tylko w `global.css`); `<html>` jej nie ma (`Layout.astro:14`).
- Jedyny import z `src/components/ui`: `ImportPlanForm.tsx:3`. `ui/LibBadge.astro` nie jest nigdzie importowany.
- `bg-purple-600` powtarza się w 4 plikach: `index.astro:21`, `404.astro:12`, `GoogleSignInButton.astro:8`, `ImportPlanForm.tsx:64`. Utility `bg-cosmic` używa 6 stron.
- Jasne `--background` (biel) maluje `body` (`global.css:121-123`) pod `bg-cosmic`. Wniosek, niesprawdzony na urządzeniu: przy przeciągnięciu strony poza krawędź może błysnąć biel.

### Widok → źródło

| Literał                                         | Linie      | Rola docelowa                                                        |
| ----------------------------------------------- | ---------- | -------------------------------------------------------------------- |
| `bg-cosmic`, `text-white`                       | 13         | `bg-background` (lub gradient zbudowany z tokenu), `text-foreground` |
| gradient `from-blue-200 to-purple-200`          | 16         | `text-foreground` albo `text-primary`; decyzja wizualna              |
| `bg-purple-600`, `hover:bg-purple-500`          | 21         | `Button` `default`: `bg-primary text-primary-foreground`             |
| `border-white/10 bg-white/10 backdrop-blur-xl`  | 28         | `Card`: `bg-card border-border`                                      |
| `text-blue-100/80`                              | 29, 31, 49 | `text-muted-foreground`                                              |
| `border-white/10 bg-white/5 hover:bg-white/15`  | 38         | `bg-secondary`/`hover:bg-accent`, `border-border`                    |
| `text-white`                                    | 50         | `text-foreground`                                                    |
| `border-white/20 bg-white/10 hover:bg-white/20` | 55         | `Button` `outline` lub `secondary`                                   |

Obecne neutralne wartości `.dark` nie oddają tego wyglądu: `--primary` to jasna szarość, nie fiolet (`global.css:48`), a `--background` jest neutralne, nie granatowe (`global.css:42`). Bez zmiany wartości widok stałby się szary.

### Kontrast

Zmierzone w Chrome headless na wyrenderowanych stronach. Zakres = oba kolory gradientu `bg-cosmic` (`#0a0e1a`, `#0f1529`), warstwy półprzezroczyste złożone na canvasie.

| Element na `/`                  | Kontrast    |
| ------------------------------- | ----------- |
| „Dodaj plan” (biel na fiolecie) | 5,54        |
| „Twoje plany” na karcie         | 7,77–8,37   |
| wiersz planu                    | 11,83–12,97 |
| „Zalogowano jako”               | 9,73–10,14  |
| „Wyloguj”                       | 13,85–15,07 |

Tytuł „Bartbell” (tekst gradientowy) nie był mierzony.

| Fokus                                     | na tle    | na karcie |
| ----------------------------------------- | --------- | --------- |
| `ring/50`, tokeny jasne (dziś w `Button`) | 2,67      | 2,42–2,52 |
| `ring/50`, obecne `.dark`                 | 1,86–1,89 | 1,72–1,79 |
| `--ring` pełny, tokeny jasne              | 7,01–7,45 | 5,36–5,85 |
| `--ring` pełny, obecne `.dark`            | 3,82–4,06 | 2,92–3,19 |

Próg odniesienia dla wskaźnika fokusu: 3:1.

Kontrolki na `/` nie mają stylu fokusu. Dostają `outline: 1px auto` z kolorem z `global.css:119`, który Chrome rysuje jako wyraźny biały kontur (`screenshots/focus-0.png`, `focus-1.png`). Safari i Firefox nie były sprawdzane.

### Przyciski i komponenty

- Oba przyciski i wiersze planów mają na `/` zmierzone 48 px. Największy rozmiar `Button` to `lg` = `h-10`, czyli 40 px (`button.tsx:21-26`). `ImportPlanForm.tsx:64` obchodzi to przez `min-h-12`.
- `Button asChild` nie zadziała poprawnie w pliku `.astro`: domyślnie `@astrojs/react` przekazuje dzieci jako element `StaticHtml` (`node_modules/@astrojs/react/dist/static-html.js`, `server.js:73-77`), więc `Slot` nie styluje `<a>`. Potwierdzone renderem podczas planowania (2026-12-29): link wychodzi bez klas. Dla linku bezpieczne jest `class={buttonVariants(...)}`, już eksportowane (`button.tsx:50`).

### Stany widoku `/`

| Stan          | Dziś                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| default       | OK: `screenshots/mobile-data.png`, `desktop-data.png`                                                                                                 |
| hover         | jest, z literałów                                                                                                                                     |
| focus-visible | natywny kontur, widoczny w Chrome                                                                                                                     |
| disabled      | brak kontrolki, która bywa wyłączona: N/A                                                                                                             |
| error         | brak (C5)                                                                                                                                             |
| empty         | jest tekst „Nie masz jeszcze planu” (`index.astro:31`), bez następnego kroku w karcie; „Dodaj plan” widać w nagłówku (`screenshots/mobile-empty.png`) |
| loading       | strona SSR bez pobierania po stronie klienta: N/A                                                                                                     |

Wejście bez logowania: 302 do `/auth/signin` (sprawdzone żądaniem; `middleware.ts:53`).

### Błąd bazy

Symulowana odpowiedź 500 z PostgREST dała na `/` HTTP 500 i nakładkę deweloperską `listPlans failed`. W produkcji Astro szuka trasy 500, a gdy jej nie ma, zwraca `new Response(null, { status })`, czyli pustą odpowiedź (`node_modules/astro/dist/core/errors/default-handler.js:122-124`). Zachowania na Vercelu nie uruchamiano.

### Wpływ na `ImportPlanForm`

- Przełączenie samej klasy `.dark` na `/plans/new` nie zmieniło kontrastu tekstu żadnego z 6 zmierzonych elementów, bo formularz nadpisuje kolory literałami.
- Zmienił się pierścień fokusu przycisku „Importuj plan”: ciemniejszy, z `oklch(0.708)` na `oklch(0.556)` przy alfie 50% (`screenshots/import-focus-light.png`, `import-focus-dark.png`).
- Nadpisania w `ImportPlanForm.tsx:64` wygrywają z wariantem `default`, więc fioletowy `--primary` nie zmieni tego przycisku. Uproszczenie tej linii: deferred, inny widok.

## Code References

- `src/pages/index.astro:13-61` - audytowany widok
- `src/styles/global.css:6-124` - źródło tokenów
- `src/components/ui/button.tsx:7-33` - warianty i rozmiary
- `src/lib/services/plans.ts:29-36` - `listPlans` rzuca wyjątek przy błędzie

## Historical Context

- `context/archive/2026-12-27-plan-import/plan.md:12` - styl `bg-cosmic` przejęto jako istniejący wygląd ekranu startowego.
- `context/foundation/roadmap.md:144` - S-05 rozbuduje tę samą listę o usuwanie.

## Metoda i ograniczenia

- Zrzuty: Chrome headless, 390×844 i 1280×800, skala 2. Dane i logowanie z atrapy API Supabase (fikcyjny użytkownik), bo podczas pomiarów Docker nie działał. Kod widoku był prawdziwy.
- Potwierdzenie na lokalnym Supabase nie doszło do skutku: `supabase start` nie pobrał obrazu `postgrest:v17.2` (not found w trzech rejestrach). Nie zmienia to zarzutów, ale zablokuje lokalny smoke test w fazie implementacji.
- Nie sprawdzano fizycznego telefonu ani innych przeglądarek.

## Decyzje dla `/10x-plan`

Rozstrzygnięte 2026-12-29 w `plan.md`: obecny fiolet i granat; tło z gradientem, tytuł jednolity.

1. Zachować fioletowo-granatowy wygląd jako wartości tokenów (rekomendacja) czy przejść na neutralny motyw shadcn?
2. Zostawić gradient tła i tytułu czy uprościć do jednolitych kolorów?
