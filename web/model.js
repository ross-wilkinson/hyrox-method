// Pure functions, testable with `node --test`. Every rule here comes from the coaching manual
// (v1.4), Helgerud et al. (2007), and published HYROX race-split aggregates; sources are noted
// so each number can be traced.

/**
 * Canonical Borg psychophysical scale definitions (Borg, 1998: Borg's Perceived Exertion and Pain Scales).
 * - Borg 6–20 RPE: linear interval scale anchored at 6 ("No exertion at all") to 20 ("Maximal exertion").
 * - Borg CR10: category-ratio (positively accelerating) scale anchored at 0 ("Nothing at all") to
 *   10 ("Extremely strong — almost max") with an open upper anchor "•" ("Absolute maximum").
 *   Because CR10 is ratio-scaled, it does NOT map linearly onto 6–20 (CR10 5 = "Strong / heavy").
 */
export const BORG_SCALES = {
  rpe620: {
    name: 'Borg 6–20 RPE',
    kind: 'Linear interval scale',
    lowAnchor: '6 = No exertion at all',
    highAnchor: '20 = Maximal exertion',
    anchors: [
      ['6', 'No exertion at all'],
      ['7.5', 'Extremely light'],
      ['9', 'Very light'],
      ['11', 'Light'],
      ['13', 'Somewhat hard'],
      ['15', 'Hard (heavy)'],
      ['17', 'Very hard'],
      ['19', 'Extremely hard'],
      ['20', 'Maximal exertion'],
    ],
  },
  cr10: {
    name: 'Borg CR10 (0–10+)',
    kind: 'Category-ratio scale',
    lowAnchor: '0 = Nothing at all',
    highAnchor: '10 = Extremely strong (almost max) · • = Absolute max',
    anchors: [
      ['0', 'Nothing at all'],
      ['0.5', 'Extremely weak (just noticeable)'],
      ['1', 'Very weak'],
      ['2', 'Weak (light)'],
      ['3', 'Moderate'],
      ['4', 'Somewhat strong'],
      ['5', 'Strong (heavy)'],
      ['7', 'Very strong'],
      ['10', 'Extremely strong (almost max)'],
      ['•', 'Absolute maximum'],
    ],
  },
};

/**
 * Zone table (manual §3) with proper Borg 6–20 (linear) and Borg CR10 (category-ratio) verbal anchors.
 * Every rating is paired with its Borg anchor words—never a bare number.
 */
export const ZONES = [
  {
    id: 'Z1',
    name: 'Regeneration',
    lo: 0.3,
    hi: 0.45,
    borg: '9–11',
    borgAnchor: 'Very light – Light',
    cr10: '1–2',
    cr10Anchor: 'Very weak – Weak (light)',
    aim: 'Blood flow and recovery. Easy movement with no stress.',
  },
  {
    id: 'Z2',
    name: 'Aerobic base',
    lo: 0.45,
    hi: 0.6,
    borg: '12–13',
    borgAnchor: 'Light – Somewhat hard',
    cr10: '2–3',
    cr10Anchor: 'Weak – Moderate',
    aim: 'Builds mitochondrial density, capillary network, and stroke volume for sustained submaximal aerobic work.',
  },
  {
    id: 'Z3',
    name: 'Aerobic power',
    lo: 0.6,
    hi: 0.75,
    borg: '14–15',
    borgAnchor: 'Somewhat hard – Hard (heavy)',
    cr10: '4–5',
    cr10Anchor: 'Somewhat strong – Strong (heavy)',
    aim: 'Faster running at the same effort, and economy under load.',
  },
  {
    id: 'Z4',
    name: 'Threshold',
    lo: 0.75,
    hi: 0.88,
    borg: '16–17',
    borgAnchor: 'Hard – Very hard',
    cr10: '6–7',
    cr10Anchor: 'Strong – Very strong',
    aim: 'Raises maximal metabolic steady state (threshold) and lactate clearance.',
  },
  {
    id: 'Z5',
    name: 'Maximal intensity',
    lo: 0.88,
    hi: 1.0,
    borg: '18–20',
    borgAnchor: 'Very hard – Maximal exertion',
    cr10: '8–10+',
    cr10Anchor: 'Very strong – Extremely strong (max)',
    aim: 'Drives VO2 toward VO2max with heavy anaerobic glycolytic contribution; builds peak cardiac output.',
  },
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
 * Reconcile a %HRmax prescription window (e.g. Helgerud 4x4 work 0.90–0.95 or recovery 0.70)
 * against the athlete's Karvonen %HRR span and zone bands so Sections 1 & 2 stay mathematically consistent.
 */
export function reconcileHrTarget({ hrRest, hrMax, hrMaxLo, hrMaxHi = hrMaxLo, bands = null }) {
  const loBpm = hrMaxLo * hrMax;
  const hiBpm = hrMaxHi * hrMax;
  const hrrLo = hrMaxToReserve(hrRest, hrMax, hrMaxLo);
  const hrrHi = hrMaxToReserve(hrRest, hrMax, hrMaxHi);
  const activeBands = bands || zoneBands(hrRest, hrMax);

  const matching = activeBands.filter((z, idx) => {
    const isLast = idx === activeBands.length - 1;
    const loMatch = hiBpm >= z.loBpm - 0.5;
    const hiMatch = isLast ? loBpm <= z.hiBpm + 0.5 : loBpm < z.hiBpm - 0.5;
    return loMatch && hiMatch;
  });

  let zoneLabel = 'Zone 5';
  if (matching.length === 1) {
    zoneLabel = `Zone ${matching[0].id.slice(1)}`;
  } else if (matching.length > 1) {
    zoneLabel = `Zones ${matching[0].id.slice(1)}–${matching[matching.length - 1].id.slice(1)}`;
  } else if (hiBpm < activeBands[0].loBpm) {
    zoneLabel = 'Below Zone 1';
  }

  return { loBpm, hiBpm, hrrLo, hrrHi, zoneLabel };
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
 * HYROX Open division standards (seconds):
 * - Runs (8 × 1 km): entered as average 1 km race pace (8 km total = 8 × pace)
 * - 8 Workout stations: total station split time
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
    buildStandard('runs', 'Runs (8 × 1 km)', 'Average 1 km pace · 8 km total', 257, 313),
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
    buildStandard('runs', 'Runs (8 × 1 km)', 'Average 1 km pace · 8 km total', 293, 351),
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
 * Proportional piecewise-linear mapping between a 0..1000 spectrum slider position
 * (left = slower / Priority, right = faster / Gold) and station split seconds.
 * Band widths match the exact percentile shares:
 *   0–700   (70%): Priority (30–100%, maxSec -> bronzeMax)
 *   700–800 (10%): Bronze   (20–30%,  bronzeMax -> silverMax)
 *   800–900 (10%): Silver   (10–20%,  silverMax -> goldMax)
 *   900–1000(10%): Gold     (0–10%,   goldMax -> minSec)
 */
export function sliderPosToSeconds(pos, std) {
  const p = Math.max(0, Math.min(1000, Number(pos)));
  if (p <= 700) {
    return Math.round(std.maxSec - (p / 700) * (std.maxSec - std.bronzeMax));
  }
  if (p <= 800) {
    return Math.round(std.bronzeMax - ((p - 700) / 100) * (std.bronzeMax - std.silverMax));
  }
  if (p <= 900) {
    return Math.round(std.silverMax - ((p - 800) / 100) * (std.silverMax - std.goldMax));
  }
  return Math.round(std.goldMax - ((p - 900) / 100) * (std.goldMax - std.minSec));
}

export function secondsToSliderPos(seconds, std) {
  if (!Number.isFinite(seconds)) return 700;
  if (seconds >= std.maxSec) return 0;
  if (seconds <= std.minSec) return 1000;
  if (seconds > std.bronzeMax) {
    return Math.round(((std.maxSec - seconds) / (std.maxSec - std.bronzeMax)) * 700);
  }
  if (seconds > std.silverMax) {
    return Math.round(700 + ((std.bronzeMax - seconds) / (std.bronzeMax - std.silverMax)) * 100);
  }
  if (seconds > std.goldMax) {
    return Math.round(800 + ((std.silverMax - seconds) / (std.silverMax - std.goldMax)) * 100);
  }
  return Math.round(900 + ((std.goldMax - seconds) / (std.goldMax - std.minSec)) * 100);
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
 * Is a change real?
 * Two separate tests each carry Typical Error of Measurement (TE / SEM), so the standard deviation
 * of the difference score is SD_diff = sqrt(2) * TE (~1.41 * TE).
 * Minimum Detectable Change at 95% confidence is MDC_95 = 1.96 * sqrt(2) * TE (~2.77 * TE).
 *
 * Three-tier interpretation:
 * - |delta| < SD_diff (1.41 * TE): 'noise' (within typical day-to-day measurement noise)
 * - SD_diff <= |delta| < MDC_95 (1.41–2.77 * TE): 'possible' (early signal; confirm with repeat test)
 * - |delta| >= MDC_95 (>= 2.77 * TE): 'better' or 'worse' (exceeds MDC_95)
 */
export function sdDiff(typicalError) {
  return Math.SQRT2 * typicalError;
}

export function mdc95(typicalError) {
  return 1.96 * Math.SQRT2 * typicalError;
}

export function changeVerdict(baseline, today, typicalError, lowerIsBetter = true) {
  if (![baseline, today, typicalError].every((v) => Number.isFinite(v)) || typicalError <= 0) return { status: 'none' };
  const delta = today - baseline;
  const sd = sdDiff(typicalError);
  const mdc = mdc95(typicalError);
  const absDelta = Math.abs(delta);
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  if (absDelta < sd) {
    return { status: 'noise', delta, sdDiff: sd, mdc95: mdc, threshold: mdc };
  }
  if (absDelta < mdc) {
    return { status: 'possible', direction: improved ? 'better' : 'worse', delta, sdDiff: sd, mdc95: mdc, threshold: mdc };
  }
  return { status: improved ? 'better' : 'worse', delta, sdDiff: sd, mdc95: mdc, threshold: mdc };
}

/** Format race duration: h:mm:ss when >= 1 hour, otherwise m:ss. */
export function formatRaceTime(seconds) {
  const rounded = Math.max(0, Math.round(seconds));
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Format signed time difference: +m:ss, −m:ss, or 0:00. */
export function formatSignedDelta(seconds) {
  const rounded = Math.round(seconds);
  if (rounded === 0) return '0:00';
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${formatRaceTime(Math.abs(rounded))}`;
}

/**
 * RoxHype / GetHyro empirical Roxzone and overall finish benchmarks (seconds).
 * Runs (8 × 1 km) use STATION_STANDARDS[division][0] ('runs') × 8.
 */
export const RACE_BENCHMARKS = {
  'open-men': {
    roxzone: { goldMax: 298, medianSec: 457 },
    overall: { goldMax: 4211, medianSec: 5269 },
  },
  'open-women': {
    roxzone: { goldMax: 331, medianSec: 492 },
    overall: { goldMax: 4688, medianSec: 5768 },
  },
};

export const ROXZONE_STANDARDS = {
  'open-men': buildStandard('roxzone', 'Roxzone transitions', '16 corral entries & exits · base time', 298, 457),
  'open-women': buildStandard('roxzone', 'Roxzone transitions', '16 corral entries & exits · base time', 331, 492),
};

export const VENUE_LAYOUTS = {
  compact: { id: 'compact', label: 'Compact hall', offsetSec: -90, note: 'Shorter inner-venue corridors (−1:30)' },
  typical: { id: 'typical', label: 'Typical venue', offsetSec: 0, note: 'Season-median transition distance (0:00)' },
  large: { id: 'large', label: 'Large hall', offsetSec: 120, note: 'Longer exhibition-hall chutes (+2:00)' },
};

export const ROXZONE_PACE_TIERS = {
  fast: { id: 'fast', label: 'Fast · Top 15%', pct: 15 },
  steady: { id: 'steady', label: 'Steady · Top 30%', pct: 30 },
  typical: { id: 'typical', label: 'Typical · Median', pct: 50 },
};

export const COMPETITOR_PROFILES = {
  'pure-runner': {
    id: 'pure-runner',
    name: 'Pure Runner',
    description: 'Top-10% 8 km run pace and crisp transitions, paired with mid-pack sleds and carries.',
    percentiles: {
      runs: 10,
      roxzone: 15,
      skierg: 25,
      row: 25,
      bbj: 30,
      'sled-push': 50,
      'sled-pull': 50,
      carry: 45,
      lunges: 45,
      'wall-balls': 45,
    },
  },
  'strength-hybrid': {
    id: 'strength-hybrid',
    name: 'Strength Specialist',
    description: 'Top 10–15% across sleds, carries, lunges, and wall balls, paired with near-median running.',
    percentiles: {
      'sled-push': 10,
      'sled-pull': 10,
      carry: 12,
      lunges: 12,
      'wall-balls': 15,
      skierg: 25,
      row: 20,
      bbj: 30,
      runs: 45,
      roxzone: 35,
    },
  },
  'balanced-podium': {
    id: 'balanced-podium',
    name: 'Balanced Contender',
    description: 'Consistent Top-15% splits across running, Roxzone transitions, and all eight workout stations.',
    percentiles: {
      runs: 15,
      roxzone: 15,
      skierg: 15,
      'sled-push': 15,
      'sled-pull': 15,
      bbj: 15,
      row: 15,
      carry: 15,
      lunges: 15,
      'wall-balls': 15,
    },
  },
  'clean-transitions': {
    id: 'clean-transitions',
    name: 'Clean Transitions',
    description: 'Field-median running and station splits paired with Top-12% Roxzone transition discipline.',
    percentiles: {
      runs: 50,
      roxzone: 12,
      skierg: 50,
      'sled-push': 50,
      'sled-pull': 50,
      bbj: 50,
      row: 50,
      carry: 50,
      lunges: 50,
      'wall-balls': 50,
    },
  },
};

/**
 * Acklam rational approximation of the inverse standard normal CDF Φ⁻¹(p) for 0 < p < 1.
 * Error < 1.15e-9 across the entire open unit interval.
 */
export function invNorm(p) {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= phigh) {
    const q = p - 0.5;
    const r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

const INV_NORM_90 = invNorm(0.9);

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
  return sign * y;
}

/**
 * Derive split seconds at a top-pct percentile (e.g. 10 = Top 10%, 50 = Median),
 * clamped smoothly to [5, 85] and calibrated to match goldMax (10%), silverMax (20%),
 * bronzeMax (30%), and medianSec (50%).
 */
export function splitAtPercentile(anchor, pct) {
  const clampedPct = Math.max(5, Math.min(85, Number(pct)));
  const z = invNorm(1 - clampedPct / 100);
  const sigma = (anchor.medianSec - anchor.goldMax) / INV_NORM_90;
  return Math.max(10, Math.round(anchor.medianSec - z * sigma));
}

/** Estimate top-field percentile (1..99) for an observed split against a { goldMax, medianSec } anchor. */
export function estimatedPercentile(seconds, anchor) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 50;
  const sigma = (anchor.medianSec - anchor.goldMax) / INV_NORM_90;
  const z = (anchor.medianSec - seconds) / sigma;
  const cdf = 0.5 * (1 + erf(z / Math.SQRT2));
  return Math.max(1, Math.min(99, Math.round((1 - cdf) * 100)));
}

/** Generate split values for all 10 Tab-1 spectrum sliders (runs 1 km pace, 8 stations, and base Roxzone) at a field percentile. */
export function fillSplitsAtPercentile(division, pct) {
  const filled = {};
  for (const std of STATION_STANDARDS[division]) {
    filled[std.id] = splitAtPercentile(std, pct);
  }
  filled.roxzone = splitAtPercentile(ROXZONE_STANDARDS[division], pct);
  return filled;
}

/**
 * Build a complete 10-component target split map (total 8 km run + 8 stations + venue-adjusted Roxzone).
 */
export function buildTargetProfile({
  division,
  mode = 'percentile',
  targetPct = 20,
  archetypeId = 'balanced-podium',
  customTargetSeconds = null,
  venueOffsetSec = 0,
}) {
  const standards = STATION_STANDARDS[division];
  const roxAnchor = RACE_BENCHMARKS[division].roxzone;
  const archetype = COMPETITOR_PROFILES[archetypeId] || COMPETITOR_PROFILES['balanced-podium'];
  const components = {};

  for (const std of standards) {
    if (mode === 'custom' && customTargetSeconds && Number.isFinite(customTargetSeconds[std.id])) {
      components[std.id] = std.id === 'runs'
        ? Math.round(customTargetSeconds.runs)
        : Math.round(customTargetSeconds[std.id]);
    } else {
      const pct = mode === 'archetype' ? (archetype.percentiles[std.id] ?? 20) : targetPct;
      const singleSec = splitAtPercentile(std, pct);
      components[std.id] = std.id === 'runs' ? singleSec * 8 : singleSec;
    }
  }

  if (mode === 'custom' && customTargetSeconds && Number.isFinite(customTargetSeconds.roxzone)) {
    components.roxzone = Math.max(120, Math.round(customTargetSeconds.roxzone));
  } else {
    const roxPct = mode === 'archetype' ? (archetype.percentiles.roxzone ?? 20) : targetPct;
    components.roxzone = Math.max(120, Math.round(splitAtPercentile(roxAnchor, roxPct) + venueOffsetSec));
  }

  return components;
}

/**
 * Predict total HYROX finish time and composition shares from 8 workout stations,
 * average 1 km running pace, and venue-adjusted (or custom) Roxzone time.
 */
export function predictHyroxRace({
  division,
  stationSeconds,
  runPaceSec,
  roxzoneBaseSec,
  venueOffsetSec = 0,
  roxzoneCustomSec = null,
}) {
  const standards = STATION_STANDARDS[division];
  const components = {};
  let stationsTotalSec = 0;

  for (const std of standards) {
    if (std.id === 'runs') continue;
    const val = Math.max(1, Math.round(stationSeconds[std.id] ?? std.bronzeMax));
    components[std.id] = val;
    stationsTotalSec += val;
  }

  const pace = Math.max(1, Math.round(runPaceSec));
  const run8kSec = pace * 8;
  components.runs = run8kSec;

  const isCustomRoxzone = Number.isFinite(roxzoneCustomSec) && roxzoneCustomSec > 0;
  const roxzoneSec = isCustomRoxzone
    ? Math.max(60, Math.round(roxzoneCustomSec))
    : Math.max(120, Math.round(roxzoneBaseSec + venueOffsetSec));
  components.roxzone = roxzoneSec;

  const totalSec = run8kSec + stationsTotalSec + roxzoneSec;
  const runPct = Math.round((run8kSec / totalSec) * 100);
  const stationsPct = Math.round((stationsTotalSec / totalSec) * 100);
  const roxzonePct = Math.max(0, 100 - runPct - stationsPct);

  return {
    runPaceSec: pace,
    run8kSec,
    stationsTotalSec,
    roxzoneSec,
    isCustomRoxzone,
    totalSec,
    shares: { runPct, stationsPct, roxzonePct },
    estimatedOverallPct: estimatedPercentile(totalSec, RACE_BENCHMARKS[division].overall),
    components,
  };
}

/**
 * Compare user's 10 race components against a 10-component target profile.
 * Ranks components descending by time available to gain (deltaSec = userSec - targetSec).
 */
export function compareRaceToTarget({ division, userComponents, targetComponents }) {
  const standards = STATION_STANDARDS[division];
  const entries = [
    ...standards.map((s) => ({ id: s.id, name: s.name, isRun: s.id === 'runs' })),
    { id: 'roxzone', name: 'Roxzone (transitions)', isRun: false },
  ];

  let userTotalSec = 0;
  let targetTotalSec = 0;
  const rows = entries.map((entry, idx) => {
    const userSec = Math.round(userComponents[entry.id] ?? 0);
    const targetSec = Math.round(targetComponents[entry.id] ?? 0);
    userTotalSec += userSec;
    targetTotalSec += targetSec;
    return {
      ...entry,
      order: idx,
      userSec,
      targetSec,
      deltaSec: userSec - targetSec,
    };
  });

  const rankedComponents = [...rows].sort((a, b) => (b.deltaSec !== a.deltaSec ? b.deltaSec - a.deltaSec : a.order - b.order));
  const totalDeltaSec = userTotalSec - targetTotalSec;
  const positiveGaps = rankedComponents.filter((c) => c.deltaSec > 0);
  const top3 = positiveGaps.slice(0, 3);
  const top3SavingsSec = top3.reduce((s, c) => s + c.deltaSec, 0);
  const top3SharePct = totalDeltaSec > 0
    ? Math.min(100, Math.round((top3SavingsSec / totalDeltaSec) * 100))
    : positiveGaps.length > 0
      ? Math.round((top3SavingsSec / positiveGaps.reduce((s, c) => s + c.deltaSec, 0)) * 100)
      : 0;

  return {
    userTotalSec,
    targetTotalSec,
    totalDeltaSec,
    rankedComponents,
    top3,
    top3SavingsSec,
    top3SharePct,
  };
}
