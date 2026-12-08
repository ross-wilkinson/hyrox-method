# Training for HYROX: the method (draft)

A static teaching page built from my HYROX coaching manual (v1.4): heart-rate-reserve zones that
work on any machine, the 38-minute 4×4 session, the readiness gate, and a "is the change real?"
board that only counts changes bigger than 1.5 × typical error.

- `web/` is the page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

No athlete data, no gym details and no manual text beyond the rules themselves.

## Open items before this goes public

- [VERIFY] 4×4 intensity band (85–95% of heart rate reserve here) against the source study.
- [VERIFY] Station list against the current HYROX rulebook.
- The traffic-light standards board in the portfolio spec needs real standards. It is built here as
  a personal-change board instead, because the manual has no station time standards to publish.
