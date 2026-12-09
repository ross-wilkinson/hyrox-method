# Training for HYROX: the method

A static teaching page built from my HYROX coaching manual (v1.4): heart-rate-reserve zones that
work on any machine, the original 38-minute Norwegian 4 × 4 VO2max session, a Gold / Silver /
Bronze / Priority station standards board for Men Open and Women Open, the readiness gate, and an
"is the change real?" board anchored to Minimum Detectable Change (MDC95 = 2.77 × typical error).

- `web/` is the page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

No athlete data, no gym details and no manual text beyond the rules themselves.

## Sources

- Perceived exertion scales: Borg G. Borg's Perceived Exertion and Pain Scales. Human Kinetics,
  1998. Both the linear Borg 6–20 RPE (6 = "No exertion at all" to 20 = "Maximal exertion") and the
  category-ratio Borg CR10 (0 = "Nothing at all" to 10 = "Extremely strong, almost max" with an
  open "• = Absolute maximum" top anchor) are paired with their verbal anchors and mapped
  non-linearly across zones.
- Norwegian 4×4: Helgerud J et al. Aerobic high-intensity intervals improve VO2max more than moderate
  training. Med Sci Sports Exerc 2007;39(4):665–671, doi 10.1249/mss.0b013e3180304570 (10-min
  warm-up at 70% HRmax, 4 × 4 min at 90–95% HRmax separated by 3-min active resting periods at 70%
  HRmax, and a 3-min cool-down at 70% HRmax = 38 min total; 3 d/wk for 8 wk, VO2max +7.2%).
- Station order, distances, weights, and reps match the HYROX 2025/26 Singles Rulebook R1, section 9.
- Station medal standards: Gold (0–10%) and field-median anchors come directly from RoxHype's
  global Open race-result aggregates (177,264+ Men Open and 100,281+ Women Open finishes). Silver
  (10–20%) and Bronze (20–30%) cutoffs are interpolated between Top 10% and median using standard
  normal quantile ratios. Priority (Red) marks 30–100% splits. Each station renders as an
  interactive four-tier spectrum slider synced with an editable `m:ss` split input.
