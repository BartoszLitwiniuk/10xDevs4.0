---
change_id: google-sign-in
title: Logowanie kontem Google i przekierowanie niezalogowanych
status: archived
created: 2026-12-22
updated: 2026-12-27
archived_at: 2026-12-27T19:46:42Z
---

## Notes

Roadmap item S-01 from `context/foundation/roadmap.md` (milestone M-1 `first-gym-workout`).

- **Outcome:** użytkownik może zalogować się istniejącym kontem Google (pierwsze logowanie zakłada konto), a niezalogowany widzi tylko ekran logowania — każda inna ścieżka przekierowuje do logowania.
- **PRD refs:** FR-001, Access Control
- **Prerequisites:** — (równolegle z S-02 `plan-import`)
- **Unknowns (Owner: user, Block: no):**
  - Co z istniejącymi kontami e-mail/hasło (w tym kontem utworzonym na produkcji 2026-12-20) i z formularzami z szablonu — usunąć czy zostawić obok?
  - Konfiguracja klienta OAuth w Google Cloud oraz dostawcy Google w Supabase (produkcja + adresy preview).
