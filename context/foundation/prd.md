---
project: "Bartbell"
version: 1
status: draft
created: 2026-12-16
context_type: greenfield
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 3
  hard_deadline: 2027-01-10
  after_hours_only: true
---

# Bartbell — PRD

## Vision & Problem Statement

Ja i moi znajomi z siłowni trenujemy według tekstowych planów siłowych, które zmieniają się co 6–8 tygodni. Każda zmiana planu oznacza ręczne przepisanie go do Excela; jeśli się tego nie zrobi, w trakcie treningu trzeba pamiętać, jaki ciężar i ile serii zrobiło się ostatnio. Najbardziej bolesne są gubienie danych i brak możliwości śledzenia progresu — a potrzeba jest najsilniejsza w trakcie treningu.

Wgląd: plany przychodzą jako luźny tekst (jedna linia = jedno ćwiczenie, schematy typu `15,12,10,8`, `4x15` lub opis słowny) z niestandardowymi nazwami ćwiczeń, których nie ma w katalogach gotowych aplikacji treningowych. Gotowe aplikacje wymagają ręcznego wyklikania każdego ćwiczenia i są przeładowane funkcjami — potrzebny jest tylko plan, zapis serii i wynik z ostatniego treningu.

## User & Persona

Główna persona: osoba trenująca na siłowni (autor i kilku znajomych), która co 6–8 tygodni dostaje nowy plan treningowy w formie tekstu (3–4 jednostki treningowe). Każda osoba ma własne konto i własny plan. Sięga po produkt w trakcie treningu — żeby zapisać ciężar i powtórzenia serii i zobaczyć, co zrobiła ostatnim razem — oraz przy zmianie planu, żeby go wczytać bez przepisywania.

## Success Criteria

### Primary
- Wklejony tekstowy plan od trenera zamienia się w klikalny trening, a użytkownik przechodzi na siłowni cały trening, zapisując serie (ciężar + powtórzenia) z podpowiedzią z poprzedniego treningu — bez Excela.

### Secondary
- Znajomi z siłowni korzystają z aplikacji zamiast własnych arkuszy.

### Guardrails
- Zapisany trening nigdy nie ginie — także przy słabym zasięgu na siłowni.
- Dodanie serii zajmuje kilka sekund (telefon w ręce między seriami).
- Żaden użytkownik nie widzi danych innego użytkownika.

## User Stories

### US-01: Pierwszy trening z wklejonego planu

- **Given** zalogowany użytkownik z tekstowym planem od trenera
- **When** wkleja plan, wchodzi w jednostkę A, dodaje serie do ćwiczeń i klika „Zakończ trening"
- **Then** trening jest zapisany, a przy następnym wejściu w jednostkę A każde ćwiczenie pokazuje wyszarzony wynik z tego treningu i podpowiada ciężary wokół niego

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

## Non-Functional Requirements

- Import planu (od wklejenia do gotowego planu) kończy się w czasie < 60 s; widoczny postęp nie jest wymagany.
- Zapisana seria nie ginie — po zapisaniu jest trwała, także gdy aplikacja zostanie zamknięta przed „Zakończ trening".
- Aplikacja jest w pełni używalna na ekranie telefonu (mobile-first); zakłada dostęp do sieci (siłownie mają Wi-Fi).
- Tekst planu nie jest daną wrażliwą, ale ani plan, ani historia treningów jednego użytkownika nie są widoczne dla innych użytkowników.

## Business Logic

Aplikacja zamienia luźny tekst planu treningowego w ustrukturyzowany plan (jednostki treningowe → ćwiczenia → docelowe serie), łatwy do uzupełniania na siłowni, i jawnie wskazuje linie, których nie udało się rozpoznać.

Dane wejściowe: tekst planu wklejony przez użytkownika (3–4 jednostki, jedna linia = jedno ćwiczenie, schematy typu `15,12,10,8`, `4x15` lub opis słowny, np. „4 równe serie blisko upadku"; nagłówki jednostek mogą być zniekształcone, np. emoji zamiast „B)"). Każde ćwiczenie w planie zawsze ma serie; ciężar nie musi być podany w planie. Wynik: plan z jednostkami i ćwiczeniami oraz lista nierozpoznanych linii. Użytkownik spotyka regułę przy dodawaniu planu — od razu dostaje klikalny trening.

Reguła pomocnicza (podpowiedź ciężaru): przy dodawaniu serii podpowiadane są ciężary wyliczone procentowo od ciężaru z poprzedniego treningu: −10%, −5%, 0, +5%, +10%, zaokrąglone do najbliższej liczby całkowitej. Przy pierwszym treningu ćwiczenia (brak poprzedniego wyniku) podpowiedzi nie ma — użytkownik wpisuje ciężar ręcznie. Analogicznie dla powtórzeń: podpowiadanych jest 5 wartości co 1 powtórzenie wokół liczby powtórzeń z poprzedniego treningu (−2 / −1 / 0 / +1 / +2, np. 10 / 11 / 12 / 13 / 14), z możliwością ręcznego wpisania; przy pierwszym treningu ćwiczenia podstawą podpowiedzi jest docelowa liczba powtórzeń z planu (np. dla `15,12,10,8` w serii 2 → 12). To nie jest rekomendacja progresji — tylko skrót do wyboru wartości; sposób wyliczania podpowiedzi może się zmienić (np. stałe progi zamiast procentów).

## Access Control

- Logowanie istniejącym kontem zewnętrznego dostawcy tożsamości (bez zakładania hasła w aplikacji). Rejestracja otwarta — pierwsze logowanie zakłada konto.
- Model płaski, bez ról: każdy użytkownik widzi i edytuje wyłącznie własny plan i własną historię treningów.
- Niezalogowany użytkownik widzi tylko ekran logowania; każda inna ścieżka przekierowuje do logowania.

## Non-Goals

- Brak trybu offline — siłownie mają Wi-Fi; dostęp do sieci jest założeniem.
- Brak udostępniania planów i roli trenera — każdy użytkownik ma wyłącznie własne dane.
- Brak wykresów i widoku historii progresu — w MVP wystarcza wynik z poprzedniego treningu.
- Brak rekomendacji progresji — podpowiedzi ciężaru to tylko skrót wyboru wartości, nie porada.
- Brak przenoszenia historii i dopasowywania ćwiczeń między planami — nowy plan startuje bez historii.
- Brak ręcznego tworzenia/edycji planu formularzem — poza dyskretną edycją surowej struktury planu.
- Brak aplikacji natywnej (iOS/Android) — tylko strona internetowa mobile-first.
- Zmiana nazwy planu (FR-005) — nice-to-have, poza zakresem MVP; nazwą planu jest data dodania.

## Open Questions

Brak nierozstrzygniętych pytań.

Rozstrzygnięte podczas kształtowania (2026-12-16 / 2026-12-17):

1. **Podpowiedź powtórzeń: liczba wartości i odstęp?** — Rozstrzygnięte przez użytkownika: 5 wartości co 1 powtórzenie (−2…+2) wokół wyniku z poprzedniego treningu.
2. **Podpowiedź powtórzeń przy pierwszym treningu ćwiczenia?** — Rozstrzygnięte przez użytkownika: na podstawie docelowej liczby z planu.
3. **Co podpowiadać (ciężar) przy pierwszym treningu danego ćwiczenia?** — Rozstrzygnięte przez użytkownika: brak podpowiedzi; ciężar wpisywany ręcznie.
4. **Jak zapisać serie opisowe i ćwiczenia bez podanych serii?** — Rozstrzygnięte przez użytkownika: każde ćwiczenie zawsze ma serie; jeśli plan nie podaje ciężaru, użytkownik wpisuje go przy pierwszym treningu.
