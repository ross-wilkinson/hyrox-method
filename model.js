// Pure functions, testable with `node --test`. Every rule here comes from the coaching manual
// (v1.4), Helgerud et al. (2007), and published HYROX race-split aggregates; sources are noted
// so each number can be traced.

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
 * The Norwegian 4×4 as published by Helgerud et al. (Med Sci Sports Exerc 2007;39(4):665–671):
 * 10-min warm-up at 70% HRmax, four 4-min efforts at 90–95% HRmax separated by 3-min active
 * resting periods at 70% HRmax, and a 3-min cool-down at 70% HRmax (38 min total).
 */
export const NORWEGIAN_4X4 = [
  { label: 'Warm-up', minutes: 10, kind: 'prep', hrMax: [0.7, 0.7] },
  ...[1, 2, 3, 4].flatMap((n) => [
    { label: `Effort ${n}`, minutes: 4, kind: 'work', hrMax: [0.9, 0.95] },
    ...(n < 4 ? [{ label: 'Active recovery', minutes: 3, kind: 'easy', hrMax: [0.7, 0.7] }] : []),
  ]),
  { label: 'Cool-down', minutes: 3, kind: 'easy', hrMax: [0.7, 0.7] },
];

/** Share of heart-rate reserve that a given share of HRmax works out to for this athlete. */
export function hrMaxToReserve(hrRest, hrMax, fraction) {
  return (fraction * hrMax - hrRest) / (hrMax - hrRest);
}

/**
 * Standard normal quantile ratios relative to z_10 = Φ⁻¹(0.90) = 1.2816:
 * - p20 (Silver cutoff, 10–20%): Φ⁻¹(0.80) / Φ⁻¹(0.90) = 0.8416 / 1.2816 = 0.6567
 * - p30 (Bronze cutoff, 20–30%): Φ⁻¹(0.70) / Φ⁻¹(0.90) = 0.5244 / 1.2816 = 0.4092
 * Interpolated between RoxHype's published p10 (Top 10%) and p50 (field median).
 */
const Z20_RATIO = 0.8416 / 1.2816;
const Z30_RATIO = 0.5244 / 1.2816;

function buildStandard(id, name, spec, goldMax, medianSec) {
  const spread = medianSec - goldMax;
  const silverMax = Math.round(medianSec - Z20_RATIO * spread);
  const bronzeMax = Math.round(medianSec - Z30_RATIO * spread);
  // Slider bounds: fast elite floor on the right (~8% faster than Gold), slow floor on the left (~22% slower than median).
  const minSec = Math.max(30, Math.round(goldMax - Math.max(15, 0.55 * spread)));
  const maxSec = Math.round(medianSec + Math.max(30, 0.85 * spread));
  return { id, name, spec, goldMax, silverMax, bronzeMax, medianSec, minSec, maxSec };
}

/**
 * HYROX Open division station standards (seconds):
 * - Gold: 0–10% (<= goldMax)
 * - Silver: 10–20% (<= silverMax)
 * - Bronze: 20–30% (<= bronzeMax)
 * - Priority (Red): 30–100% (> bronzeMax)
 *
 * Source: RoxHype global Open race-result aggregates (177,264+ Men Open and 100,281+ Women Open
 * finishes); weights and distances from the HYROX 2025/26 Singles Rulebook R1, section 9.
 */
export const STATION_STANDARDS = {
  'open-men': [
    buildStandard('skierg', 'SkiErg, 1,000 m', 'Bodyweight', 254, 276),
    buildStandard('sled-push', 'Sled push, 50 m', '152 kg incl. sled', 145, 190),
    buildStandard('sled-pull', 'Sled pull, 50 m', '103 kg incl. sled', 226, 303),
    buildStandard('bbj', 'Burpee broad jumps, 80 m', 'Bodyweight', 234, 338),
    buildStandard('row', 'Rowing, 1,000 m', 'Bodyweight', 265, 295),
    buildStandard('carry', 'Farmers carry, 200 m', '2 × 24 kg', 101, 133),
    buildStandard('lunges', 'Sandbag lunges, 100 m', '20 kg', 234, 322),
    buildStandard('wall-balls', 'Wall balls, 100 reps', '6 kg · 3.0 m target', 300, 435),
  ],
  'open-women': [
    buildStandard('skierg', 'SkiErg, 1,000 m', 'Bodyweight', 292, 319),
    buildStandard('sled-push', 'Sled push, 50 m', '102 kg incl. sled', 138, 178),
    buildStandard('sled-pull', 'Sled pull, 50 m', '78 kg incl. sled', 269, 352),
    buildStandard('bbj', 'Burpee broad jumps, 80 m', 'Bodyweight', 287, 408),
    buildStandard('row', 'Rowing, 1,000 m', 'Bodyweight', 302, 333),
    buildStandard('carry', 'Farmers carry, 200 m', '2 × 16 kg', 113, 141),
    buildStandard('lunges', 'Sandbag lunges, 100 m', '10 kg', 232, 316),
    buildStandard('wall-balls', 'Wall balls, 100 reps', '4 kg · 2.7 m target', 294, 414),
  ],
};

/** Parse "m:ss" or plain seconds (e.g. "4:20" or "260") into positive seconds, or NaN. */
export function parseTimeSeconds(raw) {
  if (raw == null) return NaN;
  const s = String(raw).trim();
  if (!s) return NaN;
  if (/^\d+:\d{1,2}$/.test(s)) {
    const [m, sec] = s.split(':').map(Number);
    if (sec >= 60) return NaN;
    const total = m * 60 + sec;
    return total > 0 ? total : NaN;
  }
  if (/^\d+(\.\d+)?$/.test(s)) {
    const total = Number(s);
    return total > 0 ? total : NaN;
  }
  return NaN;
}

/** Format positive seconds as m:ss. */
export function formatTime(seconds) {
  const rounded = Math.round(seconds);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Piecewise-linear mapping between a 0..1000 spectrum slider position (left = slower / Priority,
 * right = faster / Gold) and station split seconds. Each tier owns an equal 250-unit band:
 *   0–250:   Priority (maxSec -> bronzeMax)
 *   250–500: Bronze   (bronzeMax -> silverMax)
 *   500–750: Silver   (silverMax -> goldMax)
 *   750–1000: Gold    (goldMax -> minSec)
 */
export function sliderPosToSeconds(pos, std) {
  const p = Math.max(0, Math.min(1000, Number(pos)));
  if (p <= 250) {
    return Math.round(std.maxSec - (p / 250) * (std.maxSec - std.bronzeMax));
  }
  if (p <= 500) {
    return Math.round(std.bronzeMax - ((p - 250) / 250) * (std.bronzeMax - std.silverMax));
  }
  if (p <= 750) {
    return Math.round(std.silverMax - ((p - 500) / 250) * (std.silverMax - std.goldMax));
  }
  return Math.round(std.goldMax - ((p - 750) / 250) * (std.goldMax - std.minSec));
}

export function secondsToSliderPos(seconds, std) {
  if (!Number.isFinite(seconds)) return 250;
  if (seconds >= std.maxSec) return 0;
  if (seconds <= std.minSec) return 1000;
  if (seconds > std.bronzeMax) {
    return Math.round(((std.maxSec - seconds) / (std.maxSec - std.bronzeMax)) * 250);
  }
  if (seconds > std.silverMax) {
    return Math.round(250 + ((std.bronzeMax - seconds) / (std.bronzeMax - std.silverMax)) * 250);
  }
  if (seconds > std.goldMax) {
    return Math.round(500 + ((std.silverMax - seconds) / (std.silverMax - std.goldMax)) * 250);
  }
  return Math.round(750 + ((std.goldMax - seconds) / (std.goldMax - std.minSec)) * 250);
}

/**
 * Classify a station split into Gold / Silver / Bronze / Priority (lower time is better):
 * - gold: 0–10% (<= goldMax)
 * - silver: 10–20% (<= silverMax)
 * - bronze: 20–30% (<= bronzeMax)
 * - red (Priority): 30–100% (> bronzeMax)
 */
export function stationStandardVerdict(seconds, { goldMax, silverMax, bronzeMax }) {
  if (!Number.isFinite(seconds) || seconds <= 0) return { status: 'none' };
  if (seconds <= goldMax) {
    return { status: 'gold', label: 'Gold · 0–10%', gapToNext: 0 };
  }
  if (seconds <= silverMax) {
    return { status: 'silver', label: 'Silver · 10–20%', gapToNext: seconds - goldMax, nextTier: 'Gold' };
  }
  if (seconds <= bronzeMax) {
    return { status: 'bronze', label: 'Bronze · 20–30%', gapToNext: seconds - silverMax, nextTier: 'Silver' };
  }
  return { status: 'red', label: 'Priority · 30–100%', gapToNext: seconds - bronzeMax, nextTier: 'Bronze' };
}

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
