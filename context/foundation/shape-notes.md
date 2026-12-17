---
project: "Bartbell"
context_type: greenfield
created: 2026-12-16
updated: 2026-12-17
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: "pain category"
      decision: "workflow friction (manual re-typing into a spreadsheet) + data lost/trapped + missing capability (last result not visible per exercise)"
    - topic: "insight"
      decision: "plans arrive as loose text; exercise names are non-standard; existing apps are overloaded"
    - topic: "primary persona scope"
      decision: "the author + a few gym friends, each with own account and own plan"
    - topic: "project name"
      decision: "Bartbell"
    - topic: "auth strategy"
      decision: "sign-in with an existing external identity-provider account (no in-app password); open sign-up — first sign-in creates the account"
    - topic: "roles"
      decision: "flat model; each user sees and edits only own data"
    - topic: "weight prefill"
      decision: "suggested weights -10%/-5%/0/+5%/+10% of previous workout, rounded to integer; pencil icon for manual entry; no suggestion on first workout of an exercise; no progression logic"
    - topic: "reps input"
      decision: "5 quick-pick values in steps of 1 (-2..+2) around previous workout's reps + manual entry; first workout of an exercise: suggestions based on plan target reps (decided 2026-12-17)"
    - topic: "unparsed lines"
      decision: "skipped, but listed to the user after import"
    - topic: "manual plan editing"
      decision: "not in MVP beyond the discreet JSON editor"
    - topic: "timeline"
      decision: "~3 weeks MVP"
  frs_drafted: 12
  quality_check_status: accepted
---

# Shape notes

## Seed idea (verbatim)

Aplikacja dla mnie i osób trenujących według tekstowych planów siłowych. Użytkownik wkleja plan (3–4 jednostki treningowe, jedna linia = jedno ćwiczenie, schematy typu 15,12,10,8, 4x15 lub opis słowny). Model AI zamienia cały plan na JSON zgodny z ustalonym schematem planu treningowego. Podczas treningu użytkownik zapisuje ciężar i powtórzenia każdej serii i widzi wynik z poprzedniego treningu. Zastępuje Excela. Nowy projekt.
Decyzje: parsowanie planu w całości przez AI; bez podpowiedzi progresji.
Otwarte pytania: struktura schematu JSON (jak zapisać serie opisowe, np. „blisko upadku", i ćwiczenia bez podanych serii); czy użytkownik widzi i poprawia wynik parsowania przed zapisem; co się dzieje z historią przy wymianie planu na nowy.

## Vision & Problem Statement

Ja i moi znajomi z siłowni trenujemy według tekstowych planów siłowych, które zmieniają się co 6–8 tygodni. Każda zmiana planu oznacza ręczne przepisanie go do Excela; jeśli się tego nie zrobi, w trakcie treningu trzeba pamiętać, jaki ciężar i ile serii zrobiło się ostatnio. Najbardziej bolesne są gubienie danych i brak możliwości śledzenia progresu — a potrzeba jest najsilniejsza w trakcie treningu.

Wgląd: plany przychodzą jako luźny tekst (jedna linia = jedno ćwiczenie, schematy typu `15,12,10,8`, `4x15` lub opis słowny) z niestandardowymi nazwami ćwiczeń, których nie ma w katalogach gotowych aplikacji treningowych. Gotowe aplikacje wymagają ręcznego wyklikania każdego ćwiczenia i są przeładowane funkcjami — potrzebny jest tylko plan, zapis serii i wynik z ostatniego treningu.

- Pain: ręczne przepisywanie planu do Excela; bez tego trzeba pamiętać ostatnie ciężary i serie
- Person: autor i znajomi z siłowni trenujący według tekstowych planów
- Moment: w trakcie treningu (ostatni ciężar i serie) oraz przy zmianie planu co 6–8 tygodni
- Cost today: ręczne przepisywanie; gubienie danych; brak śledzenia progresu

## User & Persona

Główna persona: osoba trenująca na siłowni (autor i kilku znajomych), która co 6–8 tygodni dostaje nowy plan treningowy w formie tekstu (3–4 jednostki treningowe). Każda osoba ma własne konto i własny plan. Sięga po produkt w trakcie treningu — żeby zapisać ciężar i powtórzenia serii i zobaczyć, co zrobiła ostatnim razem — oraz przy zmianie planu, żeby go wczytać bez przepisywania.

## Access Control

- Logowanie istniejącym kontem zewnętrznego dostawcy tożsamości (bez zakładania hasła w aplikacji). Rejestracja otwarta — pierwsze logowanie zakłada konto.
- Model płaski, bez ról: każdy użytkownik widzi i edytuje wyłącznie własny plan i własną historię treningów.
- Niezalogowany użytkownik widzi tylko ekran logowania; każda inna ścieżka przekierowuje do logowania.

## MVP flow (captured in phase 3)

1. Użytkownik loguje się kontem zewnętrznego dostawcy tożsamości.
2. Ekran główny: lista wszystkich planów treningowych + przycisk „Dodaj plan".
3. Użytkownik wkleja tekstowy plan od trenera; AI zamienia go na ustrukturyzowany plan (schemat akceptowany przez bazę danych). Linie, których nie udało się sparsować, są pomijane, ale wypisywane użytkownikowi po imporcie.
4. Plan (ok. 8 tygodni) zawiera kilka różnych jednostek treningowych (np. poniedziałek/wtorek/środa). Plan dostaje nazwę w postaci daty dodania (dzień miesiąc rok); edycja nazwy to nice-to-have (FR-005).
5. (Opcjonalnie) Edycja surowej, tekstowej struktury planu — dyskretnie ukryta (mały szary przycisk) dla bardziej zaawansowanych użytkowników. Ręczne dodawanie ćwiczeń/jednostek formularzem nie wchodzi do MVP.
6. Wejście w plan → lista jednostek treningowych; wejście w jednostkę → lista ćwiczeń.
7. Przy ćwiczeniu „Dodaj serię": podpowiedziane ciężary −10%/−5%/0/+5%/+10% od ciężaru z poprzedniego treningu (zaokrąglone do liczby całkowitej) oraz ikona ołówka do ręcznego wpisania; przy pierwszym treningu ćwiczenia brak podpowiedzi ciężaru; liczba powtórzeń ustawiana osobno: 5 podpowiedzianych wartości co 1 (−2…+2) wokół liczby powtórzeń z poprzedniego treningu (przy pierwszym treningu — wokół celu z planu) lub ręczne wpisanie. Seria po serii. Wynik z poprzedniego treningu wyświetlany jako wyszarzony tekst.
8. Każda seria zapisuje się od razu; przycisk „Zakończ trening" na dole listy ćwiczeń zamyka jedno wykonanie treningu.

## Success Criteria

### Primary
- Wklejony tekstowy plan od trenera zamienia się w klikalny trening, a użytkownik przechodzi na siłowni cały trening, zapisując serie (ciężar + powtórzenia) z podpowiedzią z poprzedniego treningu — bez Excela.

### Secondary
- Znajomi z siłowni korzystają z aplikacji zamiast własnych arkuszy.

### Guardrails
- Zapisany trening nigdy nie ginie — także przy słabym zasięgu na siłowni.
- Dodanie serii zajmuje kilka sekund (telefon w ręce między seriami).
- Żaden użytkownik nie widzi danych innego użytkownika.

## Timeline budget

- mvp_weeks: 3 (deklaracja użytkownika: ok. 10 h tygodniowo)

## Functional Requirements

### Plany
- FR-001: Użytkownik może zalogować się istniejącym kontem zewnętrznego dostawcy tożsamości (bez hasła w aplikacji); pierwsze logowanie zakłada konto. Priority: must-have
  > Socrates: Counter-argument considered: "część znajomych nie ma konta Google i nie chce go zakładać." Resolution: kept as written.
- FR-002: Użytkownik może zobaczyć listę swoich planów treningowych. Priority: must-have
  > Socrates: Counter-argument considered: "aktywny jest zawsze jeden plan — lista to zbędne kliknięcie." Resolution: kept as written.
- FR-003: Użytkownik może wkleić tekstowy plan, który zostaje zamieniony na ustrukturyzowany plan z jednostkami treningowymi i ćwiczeniami. Priority: must-have
  > Socrates: Counter-argument considered: "model może po cichu zmienić liczbę serii/powtórzeń, a użytkownik nie ma podglądu przed zapisem." Resolution: kept as written.
- FR-004: Użytkownik może zobaczyć listę linii, których nie udało się rozpoznać podczas importu. Priority: must-have
  > Socrates: Counter-argument considered: "bez możliwości dopisania ich inaczej niż przez JSON ta lista tylko frustruje." Resolution: kept as written.
- FR-005: Użytkownik może zmienić nazwę planu (domyślnie data dodania). Priority: nice-to-have
  > Socrates: Counter-argument considered: "data dodania wystarcza, edycja nazwy to zbędny kod." Resolution: accepted — downgraded to nice-to-have; plan name = date added in MVP.
- FR-006: Użytkownik może edytować surową, tekstową strukturę zaimportowanego planu w dyskretnie ukrytym trybie zaawansowanym. Priority: must-have
  > Socrates: Counter-arguments considered: "nieprawidłowy JSON może zepsuć plan i jego historię"; "to jedyna droga naprawy importu — nie powinna być ukryta." Resolution: kept as written.
- FR-007: Użytkownik może usunąć plan. Priority: must-have
  > Socrates: Counter-argument considered: "przypadkowe usunięcie kasuje 8 tygodni historii." Resolution: kept as written.

### Trening
- FR-008: Użytkownik może wejść w plan i zobaczyć listę jednostek, a w jednostce listę ćwiczeń. Priority: must-have
  > Socrates: Counter-argument considered: "trzy poziomy nawigacji to dużo klikania na siłowni." Resolution: kept as written.
- FR-009: Użytkownik może dodać serię do ćwiczenia, wybierając ciężar z kilku podpowiedzianych konkretnych wartości wyliczonych od ciężaru z poprzedniego treningu (−10% / −5% / 0 / +5% / +10%, zaokrąglone do liczby całkowitej — zob. Business Logic) lub wpisując go ręcznie (ikona ołówka); przy pierwszym treningu ćwiczenia (brak poprzedniego wyniku) podpowiedzi nie ma i ciężar wpisuje się ręcznie. Liczbę powtórzeń użytkownik ustawia osobno — wybierając jedną z 5 podpowiedzianych wartości wokół liczby powtórzeń z poprzedniego treningu (−2 / −1 / 0 / +1 / +2) lub wpisując ją ręcznie; przy pierwszym treningu ćwiczenia podpowiedzi powtórzeń opierają się na docelowej liczbie z planu. Priority: must-have
  > Socrates: Counter-arguments considered: "przy pierwszym treningu nie ma od czego liczyć podpowiedzi"; "sztywne skoki nie pasują do hantli (co 2 kg) ani maszyn (co 5–7 kg)." Resolution: kept as written.
- FR-010: Użytkownik widzi przy ćwiczeniu wyszarzony wynik z poprzedniego treningu tej samej jednostki w tym samym planie. Priority: must-have
  > Socrates: Counter-argument considered: "jeśli ćwiczenie występuje w jednostce dwa razy, poprzedni wynik jest niejednoznaczny." Resolution: kept as written.
- FR-011: Każda zmiana w trakcie treningu (dodanie/edycja/usunięcie serii) jest zapisywana od razu; użytkownik może zakończyć trening, co zamyka jedno jego wykonanie. Priority: must-have
  > Socrates: Counter-argument considered: "jeśli użytkownik zapomni kliknąć Zakończ, a telefon zamknie aplikację, serie przepadną." Resolution: accepted — modified: zapis przy każdej zmianie, „Zakończ trening" zamyka wykonanie zamiast być jedynym momentem zapisu.
- FR-012: Użytkownik może edytować lub usunąć serię — zarówno w trakcie treningu, jak i po jego zakończeniu. Priority: must-have
  > Socrates: Counter-argument considered: "edycja po zakończeniu podważa wiarygodność historii." Resolution: kept as written.

### Decyzje zakresu z fazy 4
- Śledzenie progresu w MVP = wynik z poprzedniego treningu; brak osobnego widoku historii.
- Nowy plan nie przenosi historii z poprzedniego planu (inna kolejność ćwiczeń, zwykle inny ciężar) — brak dopasowywania ćwiczeń po nazwie między planami.

## User Stories

### US-01: Pierwszy trening z wklejonego planu

- **Given** zalogowany użytkownik z tekstowym planem od trenera
- **When** wkleja plan, wchodzi w jednostkę A, dodaje serie do ćwiczeń i klika „Zakończ trening"
- **Then** trening jest zapisany, a przy następnym wejściu w jednostkę A każde ćwiczenie pokazuje wyszarzony wynik z tego treningu i podpowiada ciężary wokół niego

## Business Logic

Aplikacja zamienia luźny tekst planu treningowego w ustrukturyzowany plan (jednostki treningowe → ćwiczenia → docelowe serie), łatwy do uzupełniania na siłowni, i jawnie wskazuje linie, których nie udało się rozpoznać.

Dane wejściowe: tekst planu wklejony przez użytkownika (3–4 jednostki, jedna linia = jedno ćwiczenie, schematy typu `15,12,10,8`, `4x15` lub opis słowny, np. „4 równe serie blisko upadku"; nagłówki jednostek mogą być zniekształcone, np. emoji zamiast „B)"). Wynik: plan z jednostkami i ćwiczeniami oraz lista nierozpoznanych linii. Użytkownik spotyka regułę przy dodawaniu planu — od razu dostaje klikalny trening.

Reguła pomocnicza (podpowiedź ciężaru): przy dodawaniu serii podpowiadane są ciężary wyliczone procentowo od ciężaru z poprzedniego treningu: −10%, −5%, 0, +5%, +10%, zaokrąglone do najbliższej liczby całkowitej. Przy pierwszym treningu ćwiczenia (brak poprzedniego wyniku) podpowiedzi nie ma — użytkownik wpisuje ciężar ręcznie. Każde ćwiczenie w planie zawsze ma serie; ciężar nie musi być podany w planie. Analogicznie dla powtórzeń: podpowiadanych jest 5 wartości co 1 powtórzenie wokół liczby powtórzeń z poprzedniego treningu (−2 / −1 / 0 / +1 / +2, np. 10 / 11 / 12 / 13 / 14), z możliwością ręcznego wpisania; przy pierwszym treningu ćwiczenia podstawą podpowiedzi jest docelowa liczba powtórzeń z planu (np. dla `15,12,10,8` w serii 2 → 12). To nie jest rekomendacja progresji — tylko skrót do wyboru wartości. Sposób wyliczania podpowiedzi powinien być łatwy do zmiany (np. stałe progi zamiast procentów).

## Non-Functional Requirements

- Import planu (od wklejenia do gotowego planu) kończy się w czasie < 60 s; widoczny postęp nie jest wymagany.
- Zapisana seria nie ginie — po zapisaniu jest trwała, także gdy aplikacja zostanie zamknięta przed „Zakończ trening".
- Aplikacja jest w pełni używalna na ekranie telefonu (mobile-first); zakłada dostęp do sieci (siłownie mają Wi-Fi).
- Tekst planu nie jest daną wrażliwą, ale ani plan, ani historia treningów jednego użytkownika nie są widoczne dla innych użytkowników.

## Forward: tech-stack

- Logowanie: OAuth, np. Google (przeniesione z Access Control / FR-001).
- Format surowej struktury planu edytowanej w trybie zaawansowanym: JSON (przeniesione z FR-006).
- Import planu realizowany przez model AI (decyzja z pomysłu zalążkowego); strona internetowa mobile-first.

## Forward: technical-roadmap

- Algorytm podpowiedzi ciężaru ma być łatwo wymienialny (procenty ↔ stałe progi) — kwestia projektu implementacji.

## Open Questions (running)

Resolved on 2026-12-16:
1. ~~Co podpowiadać przy pierwszym treningu danego ćwiczenia?~~ — Decyzja: brak podpowiedzi; użytkownik wpisuje ciężar ręcznie. Od kolejnego treningu standardowo podpowiadane są wartości na bazie poprzedniego wyniku.
2. ~~Struktura schematu planu: serie opisowe i ćwiczenia bez podanych serii~~ — Decyzja: każde ćwiczenie zawsze ma serie. Jeśli plan nie podaje ciężaru, użytkownik wpisuje go przy pierwszym treningu, a potem standardowo podpowiadana jest wartość z poprzedniego treningu.

Resolved on 2026-12-17:
3. ~~Podpowiedź powtórzeń: odstęp?~~ — Decyzja: 5 wartości co 1 powtórzenie (−2…+2) wokół wyniku z poprzedniego treningu.
4. ~~Podpowiedź powtórzeń przy pierwszym treningu ćwiczenia?~~ — Decyzja: na podstawie docelowej liczby z planu.

## Product framing

- product_type: web-app (mobile-first)
- target_scale: { users: small, qps: low, data_volume: small }
- timeline_budget: { mvp_weeks: 3, hard_deadline: 2027-01-10, after_hours_only: true }

## Non-Goals

- Brak trybu offline — siłownie mają Wi-Fi; dostęp do sieci jest założeniem.
- Brak udostępniania planów i roli trenera — każdy użytkownik ma wyłącznie własne dane.
- Brak wykresów i widoku historii progresu — w MVP wystarcza wynik z poprzedniego treningu.
- Brak rekomendacji progresji — podpowiedzi ciężaru to tylko skrót wyboru wartości, nie porada.
- Brak przenoszenia historii i dopasowywania ćwiczeń między planami — nowy plan startuje bez historii.
- Brak ręcznego tworzenia/edycji planu formularzem — poza dyskretną edycją surowej struktury planu.
- Brak aplikacji natywnej (iOS/Android) — tylko strona internetowa mobile-first.

## Quality cross-check

All items present (Access Control, Business Logic, Project artifacts, Timeline-cost ack, Non-Goals). Status: accepted.
Open questions from phase 5 were resolved by the user on 2026-12-16 (see `## Open Questions (running)`).
