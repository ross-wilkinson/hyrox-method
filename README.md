# Training for HYROX: the method (draft)

A static teaching page built from my HYROX coaching manual (v1.4): heart-rate-reserve zones that
work on any machine, two versions of the 4 × 4 VO2max session (the Norwegian original and the manual's 1:1 Z5 version), the readiness gate, and a "is the change real?"
board that only counts changes bigger than 1.5 × typical error.

- `web/` is the page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

No athlete data, no gym details and no manual text beyond the rules themselves.

## Sources and open items

- Norwegian 4×4: Helgerud J et al. Aerobic high-intensity intervals improve VO2max more than moderate
  training. Med Sci Sports Exerc 2007;39(4):665–71, doi 10.1249/mss.0b013e3180304570 (abstract checked
  2026-12-08: 4 × 4 min at 90–95% HRmax, 3 min active recovery at 70% HRmax, 3 d/wk for 8 wk, VO2max
  +7.2%). Targets stay in %HRmax as in the study; the page converts them to %HRR because the manual
  sets zones from reserve (E1). Warm-up and cool-down follow the manual (§9.3).
- The manual version uses only the manual's own rules: RAMP warm-up 8–15 min and strides 3–8 min
  (§9.3), Z5 efforts of 3–5 min at 1:1 (§3), a Z1 cool-down of 5–15 min, and the Z5 quality gate
  (§9.4).
- Station order, distances and reps match the HYROX 2025/26 Singles Rulebook R1, section 9.
- Open: station standards for the traffic lights. They need a source of split times by division.
  The board compares an athlete only with themselves until that source is agreed.
