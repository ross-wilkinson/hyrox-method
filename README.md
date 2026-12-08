# Training for HYROX: the method (draft)

A static teaching page built from my HYROX coaching manual (v1.4): heart-rate-reserve zones that
work on any machine, a Z5 VO2max session (4 × 4 min at 1:1), the readiness gate, and a "is the change real?"
board that only counts changes bigger than 1.5 × typical error.

- `web/` is the page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

No athlete data, no gym details and no manual text beyond the rules themselves.

## Sources and open items

- The VO2max session uses only the manual's own rules: RAMP warm-up 8–15 min and strides 3–8 min
  (§9.3), Z5 efforts of 3–5 min at 1:1 (§3), a Z1 cool-down of 5–15 min, and the Z5 quality gate
  (§9.4). An earlier draft used the Norwegian 4×4; the manual does not prescribe it, so it was removed.
- Station order, distances and reps match the HYROX 2025/26 Singles Rulebook R1, section 9.
- Open: station standards for the traffic lights. They need a source of split times by division.
  The board compares an athlete only with themselves until that source is agreed.
