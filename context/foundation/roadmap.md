---
project: Bartbell
version: 1
status: draft
created: 2026-12-21
updated: 2026-12-31
prd_version: 1
main_goal: speed
top_blocker: time
milestone_id: first-gym-workout
milestone_seq: 1
milestone_status: open
---

# Roadmap: Bartbell

> Derived from `context/foundation/prd.md` (v1) + auto-researched codebase baseline.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-1: Pierwszy trening na siłowni z wklejonego planu** — Status: open

- **Intent:** Użytkownik loguje się kontem Google, wkleja tekstowy plan od trenera i przechodzi cały trening na siłowni, zapisując serie z podpowiedzią z poprzedniego treningu — bez Excela (główne kryterium sukcesu PRD, US-01).
- **Source materials:** `context/foundation/prd.md` (v1)
- **Done when:** every F-NN and S-NN below is `done`.
- **Scope anchors:** US-01; FR-001, FR-002, FR-003, FR-004, FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012 (all must-have FRs). FR-005 (nice-to-have) is parked.

## Vision recap

Osoby trenujące na siłowni dostają co 6–8 tygodni nowy plan jako luźny tekst (jedna linia = jedno ćwiczenie, schematy typu `15,12,10,8` czy `4x15`, niestandardowe nazwy ćwiczeń) i dziś przepisują go ręcznie do Excela albo muszą pamiętać, co zrobiły ostatnio. Bartbell zamienia wklejony tekst w klikalny trening, zapisuje każdą serię od razu i przy następnym treningu pokazuje poprzedni wynik.

## North star

**S-03: Użytkownik może przejść trening z wklejonego planu, zapisując serie (ciężar + powtórzenia), które zapisują się od razu** — to ten wycinek wprost realizuje główne kryterium sukcesu („cały trening na siłowni bez Excela”), więc przy celu „szybkość dostarczenia” idzie tak wcześnie, jak pozwala jedyna zależność (S-02, który dostarcza plan).

> „North star” (gwiazda przewodnia) oznacza tu najmniejszy wycinek end-to-end, którego dostarczenie udowadnia, że produkt działa — dlatego jest umieszczony tak wcześnie, jak pozwalają jego zależności, bo reszta ma znaczenie tylko wtedy, gdy on działa.

## At a glance

| ID   | Change ID              | Outcome (user can …)                                                                 | Prerequisites | PRD refs                           | Status   |
| ---- | ---------------------- | ------------------------------------------------------------------------------------ | ------------- | ---------------------------------- | -------- |
| S-01 | google-sign-in         | zalogować się kontem Google (pierwsze logowanie zakłada konto); bez logowania widzi tylko ekran logowania | —             | FR-001, Access Control             | done |
| S-02 | plan-import            | wkleić tekstowy plan i zobaczyć jednostki z ćwiczeniami oraz listę nierozpoznanych linii | —             | US-01, FR-003, FR-004, FR-008, NFR (import < 60 s) | done |
| S-03 | workout-set-logging    | przejść trening jednostki, dodając/edytując/usuwając serie zapisywane od razu, i zakończyć trening | S-02          | US-01, FR-009, FR-011, FR-012, NFR (seria nie ginie) | done        |
| S-04 | previous-result-hints  | zobaczyć wyszarzony wynik z poprzedniego treningu i wybrać podpowiedziany ciężar oraz powtórzenia | S-03          | US-01, FR-009, FR-010              | proposed |
| S-05 | plan-list-and-delete   | zobaczyć listę swoich planów i usunąć plan                                            | S-02          | FR-002, FR-007                     | done |
| S-06 | raw-plan-editor        | edytować surową strukturę zaimportowanego planu w ukrytym trybie zaawansowanym        | S-02          | FR-006                             | ready |

## Streams

Navigation aid — groups items that share a Prerequisites chain. Canonical ordering still lives in the dependency graph below; this table is the proposed reading order across parallel tracks.

| Stream | Theme               | Chain                      | Note                                                                                   |
| ------ | ------------------- | -------------------------- | -------------------------------------------------------------------------------------- |
| A      | Logowanie           | `S-01`                     | Samodzielny; obecne logowanie e-mailem daje już identyfikator użytkownika, więc nie blokuje importu — przy celu „szybkość” idzie równolegle ze strumieniem B. |
| B      | Pętla treningowa    | `S-02` → `S-03` → `S-04`   | Ścieżka do gwiazdy przewodniej i pełnego US-01; najkrótsza droga do głównego kryterium sukcesu. |
| C      | Zarządzanie planem  | `S-05`, `S-06`             | Dołącza do strumienia B na `S-02`; oba wycinki są niezależne od siebie i od S-03/S-04. |

## Baseline

What's already in place in the codebase as of `2026-12-21` (auto-researched + user-confirmed).
Foundations below assume these are present and do NOT re-scaffold them.

- **Frontend:** present — Astro 7 + React 19 + Tailwind 4 + shadcn/ui (`src/layouts/Layout.astro`, `src/components/ui/button.tsx`); only starter pages (`index`, `dashboard`).
- **Backend / API:** partial — Astro SSR API routes exist only for auth (`src/pages/api/auth/*`); no domain routes.
- **Data:** absent — Supabase client configured (`src/lib/supabase.ts`), but no `supabase/migrations/`, tables or RLS policies.
- **Auth:** partial — starter e-mail/password sign-in and middleware guarding `/dashboard` (`src/middleware.ts`); no external identity provider sign-in (FR-001).
- **Deploy / infra:** present — Vercel Hobby `fra1`, production from `main` via Git integration, CI `ci` + `smoke`, protected `main` (`context/deployment/deploy-plan.md`).
- **Observability:** absent — only `vercel logs` (1 h retention on Hobby); no error tracking.

## Foundations

Brak. Każda brakująca warstwa (tabele + RLS, trasy API, minimalne logowanie błędów importu) jest wprowadzana w pierwszym wycinku, który jej potrzebuje: tabele planu w S-02, tabele treningów i serii w S-03.

## Slices

### S-01: Logowanie kontem Google

- **Outcome:** użytkownik może zalogować się istniejącym kontem Google (pierwsze logowanie zakłada konto), a niezalogowany widzi tylko ekran logowania — każda inna ścieżka przekierowuje do logowania.
- **Change ID:** google-sign-in
- **PRD refs:** FR-001, Access Control
- **Prerequisites:** —
- **Parallel with:** S-02, S-03, S-04, S-05, S-06
- **Blockers:** —
- **Unknowns:**
  - Co z istniejącymi kontami e-mail/hasło (w tym kontem utworzonym na produkcji 2026-12-20) i z formularzami z szablonu — usunąć czy zostawić obok? — Owner: user. Block: no.
  - Konfiguracja klienta OAuth w Google Cloud oraz dostawcy Google w Supabase (produkcja + adresy preview) — Owner: user. Block: no.
- **Risk:** Konfiguracja OAuth leży po stronie konsol zewnętrznych (Google, Supabase), więc idzie równolegle z importem, żeby nie zatrzymać głównej ścieżki.
- **Status:** done

### S-02: Import planu z tekstu

- **Outcome:** użytkownik może wkleić tekstowy plan, który zostaje zamieniony na plan z jednostkami, ćwiczeniami i docelowymi seriami, zobaczyć listę nierozpoznanych linii, a następnie wejść w plan i jednostkę, by zobaczyć listę ćwiczeń.
- **Change ID:** plan-import
- **PRD refs:** US-01, FR-003, FR-004, FR-008, NFR (import < 60 s), Business Logic
- **Prerequisites:** —
- **Parallel with:** S-01
- **Blockers:** —
- **Unknowns:**
  - Który dostawca i model wykonuje zamianę tekstu na strukturę, przy jakim koszcie, i czy mieści się w < 60 s na prawdziwym planie (`tech-stack.md` każe to sprawdzić w pierwszym kamieniu milowym) — Owner: user. Block: no.
  - Jak rejestrować nieudane importy, skoro logi produkcyjne żyją 1 h (rejestr ryzyk `infrastructure.md`) — Owner: user. Block: no.
- **Risk:** Najbardziej ryzykowne założenie produktu — że luźny tekst da się wiarygodnie zamienić na strukturę — jest sprawdzane jako pierwsze, bo od tego zależą S-03 do S-06.
- **Status:** done

### S-03: Zapis serii w trakcie treningu

- **Outcome:** użytkownik może przejść trening jednostki, dodając serie (ciężar wpisany ręcznie + powtórzenia), edytując i usuwając je — także po zakończeniu — przy czym każda zmiana zapisuje się od razu, a „Zakończ trening” zamyka jedno wykonanie.
- **Change ID:** workout-set-logging
- **PRD refs:** US-01, FR-009, FR-011, FR-012, NFR (zapisana seria nie ginie), NFR (mobile-first)
- **Prerequisites:** S-02
- **Parallel with:** S-01, S-05, S-06
- **Blockers:** —
- **Unknowns:**
  - Co się dzieje z niezakończonym treningiem, gdy użytkownik wraca następnego dnia (kontynuacja czy nowe wykonanie)? — Owner: user. Block: no.
- **Risk:** Gwiazda przewodnia; trwałość każdej zmiany i izolacja danych (RLS) to tu rdzeń, a dodanie serii musi zajmować kilka sekund na telefonie.
- **Status:** done

### S-04: Poprzedni wynik i podpowiedzi

- **Outcome:** użytkownik może zobaczyć przy ćwiczeniu wyszarzony wynik z poprzedniego treningu tej samej jednostki i wybrać ciężar z 5 podpowiedzi (−10%…+10%, zaokrąglone) oraz powtórzenia z 5 podpowiedzi (−2…+2; przy pierwszym treningu wokół docelowej liczby z planu).
- **Change ID:** previous-result-hints
- **PRD refs:** US-01, FR-009, FR-010, Business Logic
- **Prerequisites:** S-03
- **Parallel with:** S-01, S-05, S-06
- **Blockers:** —
- **Unknowns:**
  - Jak rozstrzygać poprzedni wynik, gdy ćwiczenie występuje w jednostce dwa razy (kontrargument przy FR-010)? — Owner: user. Block: no.
- **Risk:** Domyka US-01; algorytm podpowiedzi ma być łatwo wymienialny (procenty ↔ stałe progi), zgodnie z notatką w `shape-notes.md`.
- **Status:** proposed

### S-05: Lista planów i usuwanie

- **Outcome:** użytkownik może zobaczyć listę swoich planów (nazwanych datą dodania) i usunąć plan.
- **Change ID:** plan-list-and-delete
- **PRD refs:** FR-002, FR-007
- **Prerequisites:** S-02
- **Parallel with:** S-01, S-03, S-04, S-06
- **Blockers:** —
- **Unknowns:**
  - Czy usunięcie planu wymaga potwierdzenia, skoro kasuje historię treningów (kontrargument przy FR-007)? — Owner: user. Block: no.
- **Risk:** Mały, niezależny wycinek; dobry kandydat do równoległego uruchomienia agenta.
- **Note (after S-02):** minimalna lista planów na `/` (nazwa = data dodania, od najnowszego) już istnieje (`listPlans`); S-05 dokłada usuwanie i potrzebne polityki DELETE.
- **Status:** done

### S-06: Ukryta edycja surowej struktury planu

- **Outcome:** użytkownik może w dyskretnie ukrytym trybie zaawansowanym edytować surową strukturę zaimportowanego planu, żeby poprawić błędy importu.
- **Change ID:** raw-plan-editor
- **PRD refs:** FR-006
- **Prerequisites:** S-02
- **Parallel with:** S-01, S-03, S-04, S-05
- **Blockers:** —
- **Unknowns:**
  - Jak edycja struktury (np. usunięcie ćwiczenia) wpływa na zapisaną historię i jak odrzucać niepoprawną strukturę (kontrargument przy FR-006)? — Owner: user. Block: no.
- **Risk:** Jedyna droga naprawy importu; jeśli S-03 już istnieje, edycja musi chronić zapisane serie.
- **Note (impl-review plan-import F2):** `create_plan` validates plan shape only in TS; when S-06 adds raw editing, add DB-side validation (≥1 day, ≥1 exercise per day, name lengths) shared by import and edit.
- **Status:** ready

## Backlog Handoff

| Roadmap ID | Change ID             | Suggested issue title                                         | Ready for `/10x-plan` | Notes |
| ---------- | --------------------- | ------------------------------------------------------------- | --------------------- | ----- |
| S-01       | google-sign-in        | Logowanie kontem Google i przekierowanie niezalogowanych      | done                  | Archived 2026-12-27 |
| S-02       | plan-import           | Import tekstowego planu na jednostki i ćwiczenia              | done                  | Archived 2026-12-28 |
| S-03       | workout-set-logging   | Zapis serii w trakcie treningu z natychmiastowym zapisem      | yes                   | Run `/10x-plan workout-set-logging`; gwiazda przewodnia |
| S-04       | previous-result-hints | Poprzedni wynik i podpowiedzi ciężaru/powtórzeń               | no                    | Po S-03 |
| S-05       | plan-list-and-delete  | Lista planów i usuwanie planu                                 | yes                   | Run `/10x-plan plan-list-and-delete`; równolegle z S-03 |
| S-06       | raw-plan-editor       | Ukryty edytor surowej struktury planu                         | yes                   | Run `/10x-plan raw-plan-editor`; walidacja kształtu po stronie bazy (notatka F2) |

## Open Roadmap Questions

Brak otwartych pytań w PRD i brak pytań przekrojowych; niewiadome przypisane do wycinków są w ich blokach.

## Parked

- **Zmiana nazwy planu (FR-005)** — Why parked: nice-to-have, w PRD jawnie poza zakresem MVP; nazwą planu jest data dodania.
- **Tryb offline** — Why parked: PRD §Non-Goals (siłownie mają Wi-Fi).
- **Udostępnianie planów i rola trenera** — Why parked: PRD §Non-Goals.
- **Wykresy i widok historii progresu** — Why parked: PRD §Non-Goals (w MVP wystarcza poprzedni wynik).
- **Rekomendacje progresji** — Why parked: PRD §Non-Goals (podpowiedzi to tylko skrót wyboru wartości).
- **Przenoszenie historii między planami** — Why parked: PRD §Non-Goals (nowy plan startuje bez historii).
- **Ręczne tworzenie/edycja planu formularzem** — Why parked: PRD §Non-Goals (poza ukrytą edycją surowej struktury, S-06).
- **Aplikacja natywna** — Why parked: PRD §Non-Goals.
- **Śledzenie błędów / monitoring poza `vercel logs`** — Why parked: cel „szybkość”; minimum (rejestr nieudanych importów) rozstrzyga S-02.
- **Oddzielna baza Supabase dla preview** — Why parked: preview i produkcja dzielą bazę (`deploy-plan.md`); wystarczy przy jednym deweloperze.

## Milestone History

## Done

- **S-01: użytkownik może zalogować się istniejącym kontem Google (pierwsze logowanie zakłada konto), a niezalogowany widzi tylko ekran logowania — każda inna ścieżka przekierowuje do logowania.** — Archived 2026-12-27 → `context/archive/2026-12-22-google-sign-in/`. Lesson: —.
- **S-02: użytkownik może wkleić tekstowy plan, który zostaje zamieniony na plan z jednostkami, ćwiczeniami i docelowymi seriami, zobaczyć listę nierozpoznanych linii, a następnie wejść w plan i jednostkę, by zobaczyć listę ćwiczeń.** — Archived 2026-12-28 → `context/archive/2026-12-27-plan-import/`. Lesson: —.
- **S-05: użytkownik może zobaczyć listę swoich planów (nazwanych datą dodania) i usunąć plan.** — Archived 2026-12-31 → `context/archive/2026-12-31-plan-list-and-delete/`. Lesson: —.
- **S-03: użytkownik może przejść trening jednostki, dodając serie (ciężar wpisany ręcznie + powtórzenia), edytując i usuwając je — także po zakończeniu — przy czym każda zmiana zapisuje się od razu, a „Zakończ trening” zamyka jedno wykonanie.** — Archived 2026-12-31 → `context/archive/2026-12-31-workout-set-logging/`. Lesson: —.
