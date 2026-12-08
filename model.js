// Pure functions, testable with `node --test`. Every rule here comes from the coaching manual
// (v1.4); the section numbers are noted so each one can be traced.

/** Zone table (manual §3): %HRR band, Borg 6-20, RPE 1-10 and the adaptation each zone owns. */
export const ZONES = [
  { id: 'Z1', name: 'Regeneration', lo: 0.3, hi: 0.45, borg: '9–11', rpe: '2–3', aim: 'Blood flow and recovery. Easy movement with no stress.' },
  { id: 'Z2', name: 'Aerobic base', lo: 0.45, hi: 0.6, borg: '12–13', rpe: '4–5', aim: 'More mitochondria and capillaries, better fat use, bigger stroke volume.' },
  { id: 'Z3', name: 'Aerobic power', lo: 0.6, hi: 0.75, borg: '14–15', rpe: '6–7', aim: 'Faster running at the same effort, and economy under load.' },
  { id: 'Z4', name: 'Threshold', lo: 0.75, hi: 0.88, borg: '16–17', rpe: '8–9', aim: 'Clearing lactate faster and lifting the highest steady pace.' },
  { id: 'Z5', name: 'Maximal aerobic', lo: 0.88, hi: 1.0, borg: '18–20', rpe: '10', aim: 'VO2max and tolerance of hard, acidic efforts.' },
];

/** Interim HRmax when a field test isn't possible yet (manual §2.3). Always flagged provisional. */
export function estimateHrMax(age) {
  return 208 - 0.7 * age;
}

/** Karvonen: target HR = HRrest + fraction × (HRmax − HRrest) (manual §2.1). */
export function karvonen(hrRest, hrMax, fraction) {
  return hrRest + fraction * (hrMax - hrRest);
}

/**
 * Zone boundaries in bpm. With a measured threshold HR, the Z3/Z4 boundary moves to it, the
 * lower boundaries scale by k = threshold %HRR / 0.75, and Z4/Z5 sits at
 * threshold + 0.52 × (HRmax − threshold) (manual §3.2).
 */
export function zoneBands(hrRest, hrMax, thresholdHr = null) {
  const reserve = hrMax - hrRest;
  if (!thresholdHr) {
    return ZONES.map((z) => ({ ...z, loBpm: karvonen(hrRest, hrMax, z.lo), hiBpm: karvonen(hrRest, hrMax, z.hi) }));
  }
  const k = (thresholdHr - hrRest) / reserve / 0.75;
  const b = [0.3, 0.45, 0.6].map((f) => hrRest + f * k * reserve);
  const z45 = thresholdHr + 0.52 * (hrMax - thresholdHr);
  const edges = [b[0], b[1], b[2], thresholdHr, z45, hrMax];
  return ZONES.map((z, i) => ({ ...z, loBpm: edges[i], hiBpm: edges[i + 1] }));
}

/**
 * A Z5 VO2max session built only from the manual's rules: RAMP warm-up 8–15 min and a primer of
 * strides 3–8 min (§9.3), work of 3–5 min at 1:1 in Z5 (§3), and a Z1 cool-down of 5–15 min (§9.3).
 * Each block names the zone it targets, so the bpm come from the athlete's own zone table.
 */
export const VO2_SESSION = [
  { label: 'RAMP warm-up', minutes: 10, kind: 'prep', zone: null },
  { label: 'Primer: strides', minutes: 4, kind: 'prep', zone: null },
  ...[1, 2, 3, 4].flatMap((n) => [
    { label: `Effort ${n}`, minutes: 4, kind: 'work', zone: 'Z5' },
    { label: 'Recovery', minutes: 4, kind: 'easy', zone: 'Z1' },
  ]),
  { label: 'Cool-down', minutes: 10, kind: 'easy', zone: 'Z1' },
];

/**
 * The Norwegian 4×4 (Helgerud et al., Med Sci Sports Exerc 2007;39:665–71): four 4-min efforts at
 * 90–95% HRmax, each followed by 3 min of active recovery at 70% HRmax. The study set targets as
 * %HRmax, so this session keeps them; the warm-up and cool-down follow the manual (§9.3).
 */
export const NORWEGIAN_4X4 = [
  { label: 'RAMP warm-up', minutes: 10, kind: 'prep', zone: null },
  ...[1, 2, 3, 4].flatMap((n) => [
    { label: `Effort ${n}`, minutes: 4, kind: 'work', hrMax: [0.9, 0.95] },
    ...(n < 4 ? [{ label: 'Active recovery', minutes: 3, kind: 'easy', hrMax: [0.7, 0.7] }] : []),
  ]),
  { label: 'Cool-down', minutes: 10, kind: 'easy', zone: 'Z1' },
];

/** Share of heart-rate reserve that a given share of HRmax works out to for this athlete. */
export function hrMaxToReserve(hrRest, hrMax, fraction) {
  return (fraction * hrMax - hrRest) / (hrMax - hrRest);
}

/** Quality gate for Z5 VO2max work (manual §9.4). */
export const VO2_GATE = { fraction: 0.88, withinSeconds: 90, consecutiveReps: 2 };

/**
 * Readiness gate (manual §9.11). Each input is "in range" or not against the athlete's own normal.
 * Green: all in range. Amber: one out. Red: two or more out, RHR more than 7 bpm above baseline, or any pain.
 */
export function readiness({ outOfRange, rhrAboveBaselineBpm, pain }) {
  const count = outOfRange.filter(Boolean).length;
  if (pain || rhrAboveBaselineBpm > 7 || count >= 2) {
    return { status: 'red', action: 'Make it a Zone 1 session, or rest. Talk to the coach before the next session.' };
  }
  if (count === 1) {
    return { status: 'amber', action: 'Train, but cut the main set by 20%. No personal bests, no testing.' };
  }
  return { status: 'green', action: 'Train as written.' };
}

/**
 * Is a change real? Only if it beats 1.5 × that athlete's typical error (manual §1.5, §5.4).
 * For timed stations lower is better, so a drop in time is an improvement.
 */
export function changeVerdict(baseline, today, typicalError, lowerIsBetter = true) {
  if (![baseline, today, typicalError].every((v) => Number.isFinite(v)) || typicalError <= 0) return { status: 'none' };
  const delta = today - baseline;
  const threshold = 1.5 * typicalError;
  if (Math.abs(delta) <= threshold) return { status: 'noise', delta, threshold };
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  return { status: improved ? 'better' : 'worse', delta, threshold };
}
