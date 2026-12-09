# Training for HYROX: the method

A static teaching page built from my HYROX coaching manual (v1.4): heart-rate-reserve zones that
work on any machine, two versions of the 4 × 4 VO2max session (the 38-minute Norwegian original and
the manual's 56-minute 1:1 Z5 version), a traffic-light station standards board for Men Open and
Women Open, the readiness gate, and an "is the change real?" board that only counts changes bigger
than 1.5 × typical error.

- `web/` is the page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

No athlete data, no gym details and no manual text beyond the rules themselves.

## Sources

- Norwegian 4×4: Helgerud J et al. Aerobic high-intensity intervals improve VO2max more than moderate
  training. Med Sci Sports Exerc 2007;39(4):665–671, doi 10.1249/mss.0b013e3180304570 (10-min
  warm-up at 70% HRmax, 4 × 4 min at 90–95% HRmax separated by 3-min active resting periods at 70%
  HRmax, and a 3-min cool-down at 70% HRmax = 38 min total; 3 d/wk for 8 wk, VO2max +7.2%). Targets
  stay in %HRmax as in the study; the page also converts them to %HRR for comparison with the manual.
- The manual version uses only the manual's own rules: RAMP warm-up 8–15 min and strides 3–8 min
  (§9.3), Z5 efforts of 3–5 min at 1:1 (§3), a Z1 cool-down of 5–15 min, and the Z5 quality gate
  (§9.4).
- Station order, distances, weights, and reps match the HYROX 2025/26 Singles Rulebook R1, section 9.
- Station traffic-light standards (Green = Top 10%, Amber = Top 50% / faster than median, Red =
  slower than median) use RoxHype's global Open race-result aggregates (177,264+ Men Open and
  100,281+ Women Open finishes).
