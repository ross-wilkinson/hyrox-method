import {
  BORG_SCALES,
  COMPETITOR_PROFILES,
  NORWEGIAN_4X4,
  RACE_BENCHMARKS,
  ROXZONE_PACE_TIERS,
  STATION_STANDARDS,
  VENUE_LAYOUTS,
  buildTargetProfile,
  changeVerdict,
  compareRaceToTarget,
  estimateHrMax,
  formatRaceTime,
  formatSignedDelta,
  formatTime,
  hrMaxToReserve,
  parseTimeSeconds,
  predictHyroxRace,
  readiness,
  reconcileHrTarget,
  secondsToSliderPos,
  sliderPosToSeconds,
  splitAtPercentile,
  stationStandardVerdict,
  zoneBands,
} from './model.js';

const $ = (id) => document.getElementById(id);
const num = (id) => {
  const v = $(id).value.trim();
  return v === '' ? null : Number(v);
};
const bpm = (v) => Math.round(v);

// Race order, distances and reps from the HYROX 2025/26 Singles Rulebook R1, section 9.
const STATIONS = ['Runs (8 × 1 km)', 'SkiErg, 1,000 m', 'Sled push, 50 m', 'Sled pull, 50 m', 'Burpee broad jumps, 80 m', 'Rowing, 1,000 m', 'Farmers carry, 200 m', 'Sandbag lunges, 100 m', 'Wall balls, 100 reps'];
const LIGHT = {
  better: { icon: '▲', label: 'Real improvement', cls: 'green' },
  possible: { icon: '◆', label: 'Possible signal', cls: 'bronze' },
  noise: { icon: '●', label: 'Within noise', cls: 'amber' },
  worse: { icon: '▼', label: 'Real decline', cls: 'red' },
  none: { icon: '', label: '—', cls: '' },
};
const TIER_BADGE = {
  gold: { icon: '★', label: 'Gold', cls: 'gold' },
  silver: { icon: '●', label: 'Silver', cls: 'silver' },
  bronze: { icon: '◆', label: 'Bronze', cls: 'bronze' },
  red: { icon: '■', label: 'Priority', cls: 'red' },
  none: { icon: '', label: '', cls: '' },
};
const READY = {
  green: { icon: '●', label: 'Green' },
  amber: { icon: '◆', label: 'Amber' },
  red: { icon: '■', label: 'Red' },
};

// Default splits per division so every spectrum slider starts at a realistic, varied position.
const userSeconds = {
  'open-men': {
    runs: 302,
    skierg: 250,
    'sled-push': 158,
    'sled-pull': 268,
    bbj: 320,
    row: 280,
    carry: 112,
    lunges: 285,
    'wall-balls': 430,
  },
  'open-women': {
    runs: 342,
    skierg: 288,
    'sled-push': 150,
    'sled-pull': 312,
    bbj: 390,
    row: 318,
    carry: 122,
    lunges: 280,
    'wall-balls': 410,
  },
};

const predictorState = {
  roxPaceId: 'steady',
  roxCustomSec: null,
  venueId: 'typical',
  targetMode: 'percentile',
  lastPresetMode: 'percentile',
  targetPct: 20,
  archetypeId: 'pure-runner',
  customTargets: {
    'open-men': null,
    'open-women': null,
  },
  selectedPreviewIds: new Set(),
};

// Destination-aware ThemeToggle: icon and label always show where the next click takes you.
function initThemeToggle() {
  const btn = $('themeToggle');
  if (!btn) return;
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const ICONS = {
    sun: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    monitor: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>',
  };
  const getChoice = () => {
    try {
      const v = localStorage.getItem('rw-hyrox:theme');
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  };
  const nextOf = (choice) => {
    const sysDark = mql.matches;
    if (choice === 'system') return sysDark ? 'light' : 'dark';
    if (choice === 'dark') return sysDark ? 'system' : 'light';
    return sysDark ? 'dark' : 'system';
  };
  const sync = () => {
    const next = nextOf(getChoice());
    const label = next === 'light' ? 'Switch to light theme' : next === 'dark' ? 'Switch to dark theme' : 'Switch to system theme';
    btn.innerHTML = next === 'light' ? ICONS.sun : next === 'dark' ? ICONS.moon : ICONS.monitor;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  };
  btn.addEventListener('click', () => {
    const next = nextOf(getChoice());
    if (next === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('rw-hyrox:theme', next);
    } catch {}
    sync();
  });
  mql.addEventListener('change', sync);
  sync();
}

function anchors() {
  const hrRest = num('hr-rest') ?? 55;
  const measuredMax = num('hr-max');
  const hrMax = measuredMax ?? estimateHrMax(num('age') ?? 35);
  const threshold = num('hr-threshold');
  const validThreshold = threshold && threshold > hrRest && threshold < hrMax ? threshold : null;
  return { hrRest, hrMax, estimated: measuredMax === null, threshold: validThreshold };
}

function updateHeroHrKpis(a, bands) {
  const reserve = Math.max(0, Math.round(a.hrMax - a.hrRest));
  const work = reconcileHrTarget({ hrRest: a.hrRest, hrMax: a.hrMax, hrMaxLo: 0.9, hrMaxHi: 0.95, bands });
  $('kpi-hrmax').textContent = `${reserve} bpm`;
  $('kpi-hrmax-sub').textContent = a.estimated
    ? `HRmax ${bpm(a.hrMax)} est. − HRrest ${bpm(a.hrRest)}`
    : `HRmax ${bpm(a.hrMax)} tested − HRrest ${bpm(a.hrRest)}`;
  $('kpi-fxf').textContent = `${bpm(work.loBpm)}–${bpm(work.hiBpm)} bpm`;
  $('kpi-fxf-sub').textContent = `90–95% HRmax · ${Math.round(work.hrrLo * 100)}–${Math.round(work.hrrHi * 100)}% HRR (${work.zoneLabel})`;
}

function updateHeroStationKpi() {
  const div = currentDivision();
  const rows = STATION_STANDARDS[div];
  const counts = { gold: 0, silver: 0, bronze: 0, red: 0 };
  for (const std of rows) {
    const sec = userSeconds[div][std.id];
    const v = stationStandardVerdict(sec, std);
    if (v.status in counts) counts[v.status] += 1;
  }
  $('kpi-stations').textContent = div === 'open-men' ? 'Open Men' : 'Open Women';
  $('kpi-stations-sub').textContent = `${counts.gold} Gold · ${counts.silver} Silver · ${counts.bronze} Bronze · ${counts.red} Priority`;
}

function renderZones(a, bands) {
  const reserve = a.hrMax - a.hrRest;
  $('zone-note').textContent = [
    a.estimated
      ? `HRrest ${bpm(a.hrRest)} bpm; HRmax estimated as 208 − 0.7 × age = ${bpm(a.hrMax)} bpm (reserve ${bpm(reserve)} bpm). Treat these zones as provisional until you test HRmax.`
      : `HRrest ${bpm(a.hrRest)} bpm; HRmax ${bpm(a.hrMax)} bpm as tested (reserve ${bpm(reserve)} bpm).`,
    a.threshold ? 'Zones are fitted to your tested threshold.' : 'Add a tested threshold to fit the zones to you.',
  ].join(' ');
  $('zone-table').innerHTML = `
    <thead>
      <tr>
        <th>Zone</th>
        <th>%HRR<br /><span class="muted">Karvonen reserve</span></th>
        <th>&approx; %HRmax<br /><span class="muted">For your HR<sub>rest</sub></span></th>
        <th>Heart rate</th>
        <th>Borg 6–20 RPE<br /><span class="muted">Linear · 6 (None) – 20 (Max)</span></th>
        <th>Borg CR10<br /><span class="muted">Ratio · 0 (Nothing) – 10+ (Max)</span></th>
        <th>What it builds</th>
      </tr>
    </thead>
    <tbody>${bands
      .map((z) => {
        const loPct = Math.round(((z.loBpm - a.hrRest) / reserve) * 100);
        const hiPct = Math.round(((z.hiBpm - a.hrRest) / reserve) * 100);
        const loMaxPct = Math.round((z.loBpm / a.hrMax) * 100);
        const hiMaxPct = Math.round((z.hiBpm / a.hrMax) * 100);
        return `<tr>
          <th scope="row"><span class="zoneTag"><span class="zoneDot ${z.id.toLowerCase()}" aria-hidden="true"></span><span>${z.id} <span class="muted">${z.name}</span></span></span></th>
          <td class="num"><strong>${loPct}–${hiPct}%</strong></td>
          <td class="num">${loMaxPct}–${hiMaxPct}%</td>
          <td class="num">${bpm(z.loBpm)}–${bpm(z.hiBpm)} bpm</td>
          <td><strong class="num">${z.borg}</strong><br /><span class="muted">${z.borgAnchor}</span></td>
          <td><strong class="num">${z.cr10}</strong><br /><span class="muted">${z.cr10Anchor}</span></td>
          <td>${z.aim}</td>
        </tr>`;
      })
      .join('')}</tbody>`;
}

function renderRpeAnchors() {
  const renderScale = (scale) => `
    <div class="rpe-card">
      <h3>${scale.name} <span class="muted">· ${scale.kind}</span></h3>
      <p class="rpe-ends">${scale.lowAnchor} &rarr; ${scale.highAnchor}</p>
      <dl class="rpe-list">${scale.anchors.map(([n, w]) => `<dt>${n}</dt><dd>${w}</dd>`).join('')}</dl>
    </div>`;
  $('rpe-anchors').innerHTML = renderScale(BORG_SCALES.rpe620) + renderScale(BORG_SCALES.cr10);
}

const pct = (f) => `${Math.round(f * 100)}%`;

function renderSession(a, bands) {
  const ofMax = ([lo, hi]) => (lo === hi ? `${bpm(lo * a.hrMax)}` : `${bpm(lo * a.hrMax)}–${bpm(hi * a.hrMax)}`);
  const target = (b) => (b.hrMax ? ofMax(b.hrMax) : '');
  const work = reconcileHrTarget({ hrRest: a.hrRest, hrMax: a.hrMax, hrMaxLo: 0.9, hrMaxHi: 0.95, bands });
  const easy = reconcileHrTarget({ hrRest: a.hrRest, hrMax: a.hrMax, hrMaxLo: 0.7, hrMaxHi: 0.7, bands });
  const workHrrText = `${Math.round(work.hrrLo * 100)}–${Math.round(work.hrrHi * 100)}% HRR (${work.zoneLabel})`;
  const easyHrrText = `${Math.round(easy.hrrLo * 100)}% HRR (${easy.zoneLabel})`;

  const session = NORWEGIAN_4X4;
  const total = session.reduce((s, b) => s + b.minutes, 0);
  const W = 760, H = 152, L = 8, R = 8, top = 34, barH = 72;
  const scale = (W - L - R) / total;
  let t = 0;
  const edges = [0];
  const blocks = session.map((b, i) => {
    const x = L + t * scale;
    const w = b.minutes * scale;
    t += b.minutes;
    if (b.kind === 'prep' && session[i + 1]?.kind !== 'prep') edges.push(t);
    if (b.kind === 'work' && !session.slice(i + 1).some((n) => n.kind === 'work')) edges.push(t);
    const tgt = target(b);
    const hrrInfo = b.kind === 'work' ? workHrrText : easyHrrText;
    const h = b.kind === 'work' ? barH : b.kind === 'easy' ? barH * 0.42 : barH * 0.28;
    const y = top + barH - h;
    const label = b.kind === 'work'
      ? `<text class="blk" x="${x + w / 2}" y="${y - 8}" text-anchor="middle">${tgt}</text><text class="blkSub" x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle">4m</text>`
      : '';
    return `<g><rect class="${b.kind}" x="${x + 1.5}" y="${y}" width="${w - 3}" height="${h}" rx="6"><title>${b.label}: ${b.minutes} min${tgt ? `, ${tgt} bpm · ${hrrInfo}` : ''}</title></rect>${label}</g>`;
  }).join('');
  edges.push(total);
  const ticks = edges
    .map((m) => `<text class="tick" x="${L + m * scale}" y="${top + barH + 22}" text-anchor="${m === 0 ? 'start' : m === total ? 'end' : 'middle'}">${m} min</text>`)
    .join('');
  const aria = `${total}-minute session: 10-minute warm-up at 70% HRmax (${easyHrrText}), four 4-minute efforts at 90 to 95% HRmax (${workHrrText}) with 3 minutes of active recovery at 70% HRmax between them, then a 3-minute cool-down at 70% HRmax`;
  $('fxf').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}">${blocks}${ticks}</svg>`;

  $('fxf-legend').innerHTML = `
    <li><span class="sw work"></span>Effort (4 &times; 4 min): <strong>${bpm(work.loBpm)}–${bpm(work.hiBpm)} bpm</strong> &middot; 90–95% HRmax &middot; ${workHrrText}</li>
    <li><span class="sw easy"></span>Active recovery &amp; cool-down (3 min): <strong>~${bpm(easy.loBpm)} bpm</strong> &middot; 70% HRmax &middot; ${easyHrrText}</li>
    <li><span class="sw prep"></span>Warm-up (10 min): <strong>~${bpm(easy.loBpm)} bpm</strong> &middot; 70% HRmax &middot; ${easyHrrText}</li>`;
  $('fxf-note').innerHTML = `<strong>Where it comes from.</strong> Helgerud et al. (<em>Med Sci Sports Exerc</em>, 2007) prescribed this 38-minute protocol in %HRmax across 40 moderately trained men (3&times;/wk for 8 weeks, VO2max +7.2% vs. matched steady work). Once your HR<sub>rest</sub> (${bpm(a.hrRest)} bpm) is entered, 90&ndash;95% HRmax maps to <strong>${workHrrText}</strong> and 70% HRmax maps to <strong>${easyHrrText}</strong> in your Section 1 table.`;
}

function currentDivision() {
  return document.querySelector('input[name="division"]:checked')?.value || 'open-men';
}

function updateStationCard(std, sec, source) {
  const div = currentDivision();
  if (Number.isFinite(sec) && sec > 0) {
    userSeconds[div][std.id] = sec;
  }
  const slider = document.querySelector(`[data-slider="${std.id}"]`);
  const input = document.querySelector(`[data-time="${std.id}"]`);
  const badgeEl = $(`badge-${std.id}`);
  const gapEl = $(`gap-${std.id}`);
  const runsTotalEl = $('runs-total-pill');

  if (source !== 'slider' && slider && Number.isFinite(sec)) {
    slider.value = String(secondsToSliderPos(sec, std));
  }
  if (source !== 'input' && input && Number.isFinite(sec)) {
    input.value = formatTime(sec);
  }
  if (std.id === 'runs' && runsTotalEl && Number.isFinite(sec) && sec > 0) {
    runsTotalEl.textContent = `8 km: ${formatTime(sec * 8)}`;
  }

  const v = stationStandardVerdict(sec, std);
  if (v.status === 'none') {
    badgeEl.innerHTML = '<span class="muted">Use m:ss</span>';
    gapEl.textContent = '';
    updateHeroStationKpi();
    if (source !== 'init') renderPredictorLive();
    return;
  }
  const l = TIER_BADGE[v.status];
  badgeEl.innerHTML = `<span class="pill ${l.cls}"><span aria-hidden="true">${l.icon}</span> ${l.label}</span>`;
  gapEl.textContent = v.gapToNext > 0 ? `−${Math.round(v.gapToNext)} s to ${v.nextTier}` : 'Gold cut-off met';
  updateHeroStationKpi();
  if (source !== 'init') renderPredictorLive();
}

function buildStandardsBoard() {
  const div = currentDivision();
  const rows = STATION_STANDARDS[div];
  $('standards-board').innerHTML = rows
    .map((s) => {
      const sec = userSeconds[div][s.id] ?? s.bronzeMax;
      const pos = secondsToSliderPos(sec, s);
      const isRuns = s.id === 'runs';
      return `
        <div class="std-card${isRuns ? ' std-card-full' : ''}">
          <div class="std-head">
            <div class="std-title">${s.name}<span class="std-spec">${s.spec}</span></div>
            <div class="std-readout">
              <input class="std-time-input" aria-label="${s.name} ${isRuns ? '1 km average pace' : 'split'} (m:ss)" data-time="${s.id}" type="text" inputmode="numeric" value="${formatTime(sec)}" />
              ${isRuns ? `<span class="runsPaceUnit">/km</span><span id="runs-total-pill" class="runsTotalPill">8 km: ${formatTime(sec * 8)}</span>` : ''}
            </div>
          </div>
          <div class="std-meta-row">
            <span id="badge-${s.id}"></span>
            <span id="gap-${s.id}" class="std-gap"></span>
          </div>
          <div class="spectrum-wrap">
            <div class="spectrum-bar" aria-hidden="true">
              <div class="seg-red"></div>
              <div class="seg-bronze"></div>
              <div class="seg-silver"></div>
              <div class="seg-gold"></div>
            </div>
            <input class="spectrum-slider" type="range" min="0" max="1000" step="1" value="${pos}"
              data-slider="${s.id}" aria-label="${s.name} tier spectrum slider" />
            <div class="spectrum-axis" aria-label="Split cut-offs for ${s.name}">
              <div class="cutoff-tick cutoff-bronze" style="left: 70%" aria-hidden="true"></div>
              <span class="cutoff-lbl cutoff-bronze-lbl"><span class="cutoffDot tier-bronze" aria-hidden="true"></span>&le; ${formatTime(s.bronzeMax)}</span>
              <div class="cutoff-tick cutoff-silver" style="left: 80%" aria-hidden="true"></div>
              <span class="cutoff-lbl cutoff-silver-lbl"><span class="cutoffDot tier-silver" aria-hidden="true"></span>&le; ${formatTime(s.silverMax)}</span>
              <div class="cutoff-tick cutoff-gold" style="left: 90%" aria-hidden="true"></div>
              <span class="cutoff-lbl cutoff-gold-lbl"><span class="cutoffDot tier-gold" aria-hidden="true"></span>&le; ${formatTime(s.goldMax)}</span>
            </div>
          </div>
          ${isRuns ? '<p class="runsFadeNote">Mid-pack athletes typically slow by ~75–85 s between Run 1 and Run 8; enter your realistic average pace across all 8 km.</p>' : ''}
        </div>`;
    })
    .join('');

  for (const s of rows) {
    updateStationCard(s, userSeconds[div][s.id] ?? s.bronzeMax, 'init');
  }
  syncPredictorControlsForDivision();
}

function handleStandardsInput(e) {
  const div = currentDivision();
  const rows = STATION_STANDARDS[div];
  const sliderId = e.target.getAttribute('data-slider');
  if (sliderId) {
    const std = rows.find((r) => r.id === sliderId);
    if (!std) return;
    const sec = sliderPosToSeconds(Number(e.target.value), std);
    updateStationCard(std, sec, 'slider');
    return;
  }
  const timeId = e.target.getAttribute('data-time');
  if (timeId) {
    const std = rows.find((r) => r.id === timeId);
    if (!std) return;
    const sec = parseTimeSeconds(e.target.value);
    updateStationCard(std, sec, 'input');
  }
}

/* ---------- Section 3b: Race Time Predictor & Competitor Gap ---------- */

function currentVenue() {
  return VENUE_LAYOUTS[predictorState.venueId] || VENUE_LAYOUTS.typical;
}

function currentRoxzoneBaseSec(div) {
  const tier = ROXZONE_PACE_TIERS[predictorState.roxPaceId] || ROXZONE_PACE_TIERS.steady;
  return splitAtPercentile(RACE_BENCHMARKS[div].roxzone, tier.pct);
}

function syncRoxzoneInputDisplay(div) {
  const venue = currentVenue();
  if (predictorState.roxPaceId === 'custom' && Number.isFinite(predictorState.roxCustomSec)) {
    $('roxzone-input').value = formatTime(predictorState.roxCustomSec);
    $('venue-note').textContent = `${venue.note} · Custom Roxzone total is compared against the venue-adjusted target Roxzone.`;
  } else {
    const base = currentRoxzoneBaseSec(div);
    const total = Math.max(120, Math.round(base + venue.offsetSec));
    $('roxzone-input').value = formatTime(total);
    $('venue-note').textContent = venue.note;
  }
}

function computePrediction(div) {
  const splits = userSeconds[div];
  const venue = currentVenue();
  const roxBase = currentRoxzoneBaseSec(div);
  return predictHyroxRace({
    division: div,
    stationSeconds: splits,
    runPaceSec: splits.runs,
    roxzoneBaseSec: roxBase,
    venueOffsetSec: venue.offsetSec,
    roxzoneCustomSec: predictorState.roxPaceId === 'custom' ? predictorState.roxCustomSec : null,
  });
}

function computeActiveTarget(div) {
  const venue = currentVenue();
  return buildTargetProfile({
    division: div,
    mode: predictorState.targetMode,
    targetPct: predictorState.targetPct,
    archetypeId: predictorState.archetypeId,
    customTargetSeconds: predictorState.customTargets[div],
    venueOffsetSec: venue.offsetSec,
  });
}

function targetLabelSummary() {
  if (predictorState.targetMode === 'percentile') {
    return predictorState.targetPct === 50 ? 'Median (50%)' : `Top ${predictorState.targetPct}%`;
  }
  if (predictorState.targetMode === 'archetype') {
    return (COMPETITOR_PROFILES[predictorState.archetypeId] || COMPETITOR_PROFILES['pure-runner']).name;
  }
  return 'Custom ("Version 2 of You")';
}

function ensureCustomTargetSeeded(div) {
  if (!predictorState.customTargets[div]) {
    const venue = currentVenue();
    predictorState.customTargets[div] = buildTargetProfile({
      division: div,
      mode: predictorState.targetMode === 'custom' ? predictorState.lastPresetMode : predictorState.targetMode,
      targetPct: predictorState.targetPct,
      archetypeId: predictorState.archetypeId,
      venueOffsetSec: venue.offsetSec,
    });
  }
}

function switchToCustomMode(div) {
  ensureCustomTargetSeeded(div);
  if (predictorState.targetMode !== 'custom') {
    predictorState.lastPresetMode = predictorState.targetMode;
    predictorState.targetMode = 'custom';
    const radio = document.querySelector('input[name="target-mode"][value="custom"]');
    if (radio) radio.checked = true;
    renderTargetSubcontrols();
  }
}

function renderTargetSubcontrols() {
  const wrap = $('target-subcontrols');
  const resetBtn = $('btn-reset-target');
  resetBtn.hidden = predictorState.targetMode !== 'custom';

  if (predictorState.targetMode === 'percentile') {
    const presets = [
      [10, 'Top 10%'],
      [20, 'Top 20%'],
      [30, 'Top 30%'],
      [50, 'Median'],
    ];
    wrap.innerHTML = `
      <div class="presetRow" role="group" aria-label="Percentile presets">
        ${presets
          .map(
            ([p, lbl]) =>
              `<button class="presetPill${predictorState.targetPct === p ? ' is-active' : ''}" type="button" data-pct-preset="${p}">${lbl}</button>`,
          )
          .join('')}
      </div>
      <label class="pctSliderWrap">
        <span>Target: <strong id="pct-readout">${predictorState.targetPct === 50 ? 'Median (50%)' : `Top ${predictorState.targetPct}%`}</strong></span>
        <input id="target-pct-slider" type="range" min="5" max="75" step="1" value="${predictorState.targetPct}" aria-label="Target field percentile" />
      </label>`;
    return;
  }

  if (predictorState.targetMode === 'archetype') {
    const active = COMPETITOR_PROFILES[predictorState.archetypeId] || COMPETITOR_PROFILES['pure-runner'];
    wrap.innerHTML = `
      <div class="presetRow" role="group" aria-label="Competitor archetypes">
        ${Object.values(COMPETITOR_PROFILES)
          .map(
            (prof) =>
              `<button class="presetPill${prof.id === active.id ? ' is-active' : ''}" type="button" data-archetype="${prof.id}">${prof.name}</button>`,
          )
          .join('')}
      </div>
      <p class="archetypeDesc">${active.description}</p>`;
    return;
  }

  wrap.innerHTML = `
    <p class="archetypeDesc">
      Edit any target split below—or click <strong>G</strong> (Gold), <strong>S</strong> (Silver), <strong>B</strong> (Bronze), or <strong>M</strong> (Median)—to customize your Version 2 target.
    </p>`;
}

function renderPredictorSummaryAndBanners(pred, cmp) {
  const div = currentDivision();
  const divLabel = div === 'open-men' ? 'Open Men' : 'Open Women';
  $('pred-finish').textContent = formatRaceTime(pred.totalSec);
  $('pred-finish-sub').textContent = `Run ${formatTime(pred.run8kSec)} · Stations ${formatTime(pred.stationsTotalSec)} · Roxzone ${formatTime(pred.roxzoneSec)}`;
  $('pred-standing').textContent = `Top ${pred.estimatedOverallPct}%`;
  $('pred-standing-sub').textContent = `vs. ${divLabel} race finishes`;

  const gapEl = $('pred-gap');
  gapEl.textContent = formatSignedDelta(cmp.totalDeltaSec);
  gapEl.className = `predBigValue ${cmp.totalDeltaSec > 0 ? 'is-slower' : cmp.totalDeltaSec < 0 ? 'is-faster' : ''}`;
  $('pred-gap-sub').textContent = `${cmp.totalDeltaSec > 0 ? 'slower than' : cmp.totalDeltaSec < 0 ? 'faster than' : 'even with'} ${targetLabelSummary()} (${formatRaceTime(cmp.targetTotalSec)})`;

  $('composition-bar').innerHTML = `
    <div class="compSegRun" style="width:${pred.shares.runPct}%" title="Running: ${pred.shares.runPct}%"></div>
    <div class="compSegStations" style="width:${pred.shares.stationsPct}%" title="Stations: ${pred.shares.stationsPct}%"></div>
    <div class="compSegRox" style="width:${pred.shares.roxzonePct}%" title="Roxzone: ${pred.shares.roxzonePct}%"></div>`;

  $('composition-legend').innerHTML = `
    <span class="compLegendItem"><span class="compSwatch compSegRun" aria-hidden="true"></span><strong>Running</strong> ${pred.shares.runPct}% (${formatTime(pred.run8kSec)})</span>
    <span class="compLegendItem"><span class="compSwatch compSegStations" aria-hidden="true"></span><strong>Stations</strong> ${pred.shares.stationsPct}% (${formatTime(pred.stationsTotalSec)})</span>
    <span class="compLegendItem"><span class="compSwatch compSegRox" aria-hidden="true"></span><strong>Roxzone</strong> ${pred.shares.roxzonePct}% (${formatTime(pred.roxzoneSec)})</span>`;

  const topBanner = $('top-gains-banner');
  if (cmp.top3.length === 0) {
    topBanner.innerHTML = `<strong>Ahead across the board.</strong> Your splits beat ${targetLabelSummary()} in all ten components by ${formatRaceTime(Math.abs(cmp.totalDeltaSec))}.`;
  } else {
    const itemsText = cmp.top3.map((c) => `${c.name} (${formatSignedDelta(c.deltaSec)})`).join(', ');
    const shareText = cmp.totalDeltaSec > 0 ? ` (${cmp.top3SharePct}% of your gap to ${targetLabelSummary()})` : '';
    topBanner.innerHTML = `<strong>Top ${cmp.top3.length} highest-leverage gains:</strong> Closing ${itemsText} recovers <strong>${formatRaceTime(cmp.top3SavingsSec)}</strong>${shareText}.`;
  }

  let savedSec = 0;
  let activeCount = 0;
  for (const row of cmp.rankedComponents) {
    if (predictorState.selectedPreviewIds.has(row.id)) {
      savedSec += row.deltaSec;
      activeCount += 1;
    }
  }
  const whatIf = $('whatif-banner');
  if (activeCount === 0) {
    whatIf.innerHTML = `<strong>If you hit selected targets:</strong> Toggle <strong>Preview</strong> on any row below to project a combined finish time.`;
  } else {
    const projected = Math.max(60, pred.totalSec - savedSec);
    const estPct = predictHyroxRace({
      division: div,
      stationSeconds: Object.fromEntries(
        cmp.rankedComponents
          .filter((r) => r.id !== 'runs' && r.id !== 'roxzone')
          .map((r) => [r.id, predictorState.selectedPreviewIds.has(r.id) ? r.targetSec : r.userSec]),
      ),
      runPaceSec: predictorState.selectedPreviewIds.has('runs') ? Math.round((cmp.rankedComponents.find((r) => r.id === 'runs')?.targetSec ?? pred.run8kSec) / 8) : pred.runPaceSec,
      roxzoneBaseSec: 0,
      venueOffsetSec: 0,
      roxzoneCustomSec: predictorState.selectedPreviewIds.has('roxzone') ? cmp.rankedComponents.find((r) => r.id === 'roxzone')?.targetSec ?? pred.roxzoneSec : pred.roxzoneSec,
    }).estimatedOverallPct;
    const changeLbl = savedSec >= 0 ? `−${formatRaceTime(savedSec)}` : `+${formatRaceTime(Math.abs(savedSec))}`;
    whatIf.innerHTML = `<strong>If you hit ${activeCount} selected ${activeCount === 1 ? 'target' : 'targets'}:</strong> Projected finish <strong>${formatRaceTime(projected)}</strong> (${changeLbl} vs. current ${formatRaceTime(pred.totalSec)} &middot; Est. Top ${estPct}%).`;
  }
}

function buildGapBoard() {
  const div = currentDivision();
  const pred = computePrediction(div);
  const target = computeActiveTarget(div);
  const cmp = compareRaceToTarget({
    division: div,
    userComponents: pred.components,
    targetComponents: target,
  });

  renderPredictorSummaryAndBanners(pred, cmp);

  const maxAbs = Math.max(30, ...cmp.rankedComponents.map((r) => Math.abs(r.deltaSec)));
  $('gap-board').innerHTML = `
    <thead>
      <tr>
        <th>Component</th>
        <th>Yours</th>
        <th>Target split</th>
        <th>Gap</th>
        <th>Preview</th>
      </tr>
    </thead>
    <tbody>${cmp.rankedComponents
      .map((row) => {
        const isRuns = row.isRun;
        const targetDisplay = isRuns ? formatTime(Math.round(row.targetSec / 8)) : formatTime(row.targetSec);
        const userSub = isRuns ? `<span class="gapSubText">${formatTime(Math.round(row.userSec / 8))}/km</span>` : '';
        const targetSub = isRuns ? `<span class="gapSubText" id="gap-run8k-${row.id}">8 km: ${formatTime(row.targetSec)}</span>` : '';
        const halfPct = Math.min(50, Math.round((Math.abs(row.deltaSec) / maxAbs) * 50));
        const deltaCls = row.deltaSec > 0 ? 'is-gain' : row.deltaSec < 0 ? 'is-fast' : 'is-even';
        const barCls = row.deltaSec > 0 ? 'is-gain' : 'is-fast';
        const isChecked = predictorState.selectedPreviewIds.has(row.id);

        return `
          <tr data-gap-row="${row.id}">
            <td>
              <span class="gapCompName">${row.name}</span>
              ${isRuns ? '<span class="gapSubText">Edit 1 km pace</span>' : ''}
            </td>
            <td class="num">
              <span id="gap-yours-${row.id}">${formatTime(row.userSec)}</span>
              ${userSub}
            </td>
            <td>
              <div class="gapTargetCell">
                <input class="gapTargetInput" type="text" inputmode="numeric" value="${targetDisplay}"
                  data-gap-target="${row.id}" aria-label="Target ${isRuns ? '1 km pace' : 'split'} for ${row.name} (m:ss)" />
                <div class="tierChipGroup" role="group" aria-label="Quick tier targets for ${row.name}">
                  <button class="tierChip" type="button" data-tier-chip="gold" data-comp="${row.id}" title="Gold (10%)" aria-label="Set ${row.name} target to Gold">G</button>
                  <button class="tierChip" type="button" data-tier-chip="silver" data-comp="${row.id}" title="Silver (20%)" aria-label="Set ${row.name} target to Silver">S</button>
                  <button class="tierChip" type="button" data-tier-chip="bronze" data-comp="${row.id}" title="Bronze (30%)" aria-label="Set ${row.name} target to Bronze">B</button>
                  <button class="tierChip" type="button" data-tier-chip="median" data-comp="${row.id}" title="Median (50%)" aria-label="Set ${row.name} target to Median">M</button>
                </div>
              </div>
              ${targetSub}
            </td>
            <td class="gapDeltaCell">
              <div class="gapDeltaRow">
                <span id="gap-delta-${row.id}" class="gapDeltaVal ${deltaCls}">${formatSignedDelta(row.deltaSec)}</span>
                <div class="divergeTrack" aria-hidden="true">
                  <div class="divergeCenter"></div>
                  <div id="gap-bar-${row.id}" class="divergeFill ${barCls}" style="width:${row.deltaSec === 0 ? 0 : halfPct}%"></div>
                </div>
              </div>
            </td>
            <td>
              <button class="previewBtn" type="button" data-preview-id="${row.id}" aria-pressed="${isChecked ? 'true' : 'false'}">
                ${isChecked ? 'Selected' : 'Preview'}
              </button>
            </td>
          </tr>`;
      })
      .join('')}</tbody>`;
}

function renderPredictorLive() {
  const div = currentDivision();
  const pred = computePrediction(div);
  const target = computeActiveTarget(div);
  const cmp = compareRaceToTarget({
    division: div,
    userComponents: pred.components,
    targetComponents: target,
  });

  renderPredictorSummaryAndBanners(pred, cmp);

  const maxAbs = Math.max(30, ...cmp.rankedComponents.map((r) => Math.abs(r.deltaSec)));
  for (const row of cmp.rankedComponents) {
    const yoursEl = $(`gap-yours-${row.id}`);
    const deltaEl = $(`gap-delta-${row.id}`);
    const barEl = $(`gap-bar-${row.id}`);
    const run8kEl = $(`gap-run8k-${row.id}`);

    if (yoursEl) {
      yoursEl.textContent = formatTime(row.userSec);
      const sub = yoursEl.parentElement?.querySelector('.gapSubText');
      if (sub && row.isRun) sub.textContent = `${formatTime(Math.round(row.userSec / 8))}/km`;
    }
    if (run8kEl && row.isRun) {
      run8kEl.textContent = `8 km: ${formatTime(row.targetSec)}`;
    }
    if (deltaEl) {
      deltaEl.textContent = formatSignedDelta(row.deltaSec);
      deltaEl.className = `gapDeltaVal ${row.deltaSec > 0 ? 'is-gain' : row.deltaSec < 0 ? 'is-fast' : 'is-even'}`;
    }
    if (barEl) {
      const halfPct = Math.min(50, Math.round((Math.abs(row.deltaSec) / maxAbs) * 50));
      barEl.className = `divergeFill ${row.deltaSec > 0 ? 'is-gain' : 'is-fast'}`;
      barEl.style.width = `${row.deltaSec === 0 ? 0 : halfPct}%`;
    }
  }
}

function syncPredictorControlsForDivision() {
  const div = currentDivision();
  predictorState.selectedPreviewIds.clear();
  syncRoxzoneInputDisplay(div);
  renderTargetSubcontrols();
  buildGapBoard();
}

function handleRoxzoneInput(e) {
  const div = currentDivision();
  const sec = parseTimeSeconds(e.target.value);
  if (!Number.isFinite(sec) || sec < 60) return;
  predictorState.roxPaceId = 'custom';
  predictorState.roxCustomSec = Math.round(sec);
  const customRadio = document.querySelector('input[name="rox-pace"][value="custom"]');
  if (customRadio) customRadio.checked = true;
  const venue = currentVenue();
  $('venue-note').textContent = `${venue.note} · Custom Roxzone total is compared against the venue-adjusted target Roxzone.`;
  buildGapBoard();
}

function handleGapBoardClick(e) {
  const div = currentDivision();
  const previewBtn = e.target.closest('[data-preview-id]');
  if (previewBtn) {
    const id = previewBtn.getAttribute('data-preview-id');
    if (predictorState.selectedPreviewIds.has(id)) {
      predictorState.selectedPreviewIds.delete(id);
      previewBtn.setAttribute('aria-pressed', 'false');
      previewBtn.textContent = 'Preview';
    } else {
      predictorState.selectedPreviewIds.add(id);
      previewBtn.setAttribute('aria-pressed', 'true');
      previewBtn.textContent = 'Selected';
    }
    renderPredictorLive();
    return;
  }

  const chip = e.target.closest('[data-tier-chip]');
  if (chip) {
    const tier = chip.getAttribute('data-tier-chip');
    const compId = chip.getAttribute('data-comp');
    const pctMap = { gold: 10, silver: 20, bronze: 30, median: 50 };
    const pctVal = pctMap[tier] ?? 20;
    switchToCustomMode(div);
    if (compId === 'roxzone') {
      const base = splitAtPercentile(RACE_BENCHMARKS[div].roxzone, pctVal);
      predictorState.customTargets[div].roxzone = Math.max(120, Math.round(base + currentVenue().offsetSec));
    } else {
      const std = STATION_STANDARDS[div].find((s) => s.id === compId);
      if (std) {
        const single = splitAtPercentile(std, pctVal);
        predictorState.customTargets[div][compId] = compId === 'runs' ? single * 8 : single;
      }
    }
    buildGapBoard();
  }
}

function handleGapBoardInput(e) {
  const compId = e.target.getAttribute('data-gap-target');
  if (!compId) return;
  const sec = parseTimeSeconds(e.target.value);
  if (!Number.isFinite(sec) || sec <= 0) return;
  const div = currentDivision();
  switchToCustomMode(div);
  predictorState.customTargets[div][compId] = compId === 'runs' ? Math.round(sec) * 8 : Math.round(sec);
  renderPredictorLive();
}

function renderReadiness() {
  const outOfRange = [...document.querySelectorAll('[data-range]')].map((el) => el.checked);
  const r = readiness({ outOfRange, rhrAboveBaselineBpm: num('rhr-delta') ?? 0, pain: $('pain').checked });
  const s = READY[r.status];
  $('ready-result').className = `light ${r.status}`;
  $('ready-result').innerHTML = `<span class="icon" aria-hidden="true">${s.icon}</span><strong>${s.label}.</strong> ${r.action}`;

  const kpiReady = $('kpi-ready');
  kpiReady.textContent = s.label;
  kpiReady.className = `kpiValue is-${r.status}`;
  $('kpi-ready-sub').textContent = r.action;
}

function buildBoard() {
  $('board').innerHTML = `
    <thead><tr><th>Station</th><th>Baseline (s)</th><th>Today (s)</th><th>Typical error (s)</th><th>Verdict (vs. MDC<sub>95</sub>)</th></tr></thead>
    <tbody>${STATIONS.map(
      (name, i) => `<tr><th scope="row">${name}</th>
        <td><input aria-label="${name} baseline" data-i="${i}" data-f="b" type="number" min="0" /></td>
        <td><input aria-label="${name} today" data-i="${i}" data-f="t" type="number" min="0" /></td>
        <td><input aria-label="${name} typical error" data-i="${i}" data-f="e" type="number" min="0" /></td>
        <td id="v${i}" class="verdict-cell"></td></tr>`,
    ).join('')}</tbody>`;
  const examples = [
    { i: 1, b: 300, t: 285, e: 5 },
    { i: 5, b: 310, t: 300, e: 5 },
  ];
  for (const ex of examples) {
    for (const f of ['b', 't', 'e']) {
      document.querySelector(`[data-i="${ex.i}"][data-f="${f}"]`).value = ex[f];
    }
  }
}

function renderBoard() {
  STATIONS.forEach((_, i) => {
    const get = (f) => {
      const v = document.querySelector(`[data-i="${i}"][data-f="${f}"]`).value;
      return v === '' ? NaN : Number(v);
    };
    const r = changeVerdict(get('b'), get('t'), get('e'));
    const l = LIGHT[r.status];
    let detail = '';
    if (r.status === 'possible') {
      const sign = r.delta > 0 ? '+' : '';
      detail = ` <span class="muted">${sign}${r.delta.toFixed(0)} s (SD<sub>&Delta;</sub> ${r.sdDiff.toFixed(1)} &ndash; MDC<sub>95</sub> ${r.mdc95.toFixed(1)} s)</span>`;
    } else if (r.status !== 'none') {
      const sign = r.delta > 0 ? '+' : '';
      detail = ` <span class="muted">${sign}${r.delta.toFixed(0)} s vs. MDC<sub>95</sub> &plusmn;${r.mdc95.toFixed(1)} s</span>`;
    }
    $(`v${i}`).innerHTML = l.cls ? `<span class="pill ${l.cls}"><span aria-hidden="true">${l.icon}</span> ${l.label}</span>${detail}` : l.label;
  });
}

function setActiveStep(step, focusTab = false) {
  const tabs = [
    ['splits', $('tab-splits'), $('panel-splits')],
    ['gains', $('tab-gains'), $('panel-gains')],
  ];
  for (const [key, tab, panel] of tabs) {
    const active = key === step;
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
    tab.setAttribute('tabindex', active ? '0' : '-1');
    panel.hidden = !active;
    if (active && focusTab) tab.focus();
  }
}

function renderAll() {
  const a = anchors();
  const bands = zoneBands(a.hrRest, a.hrMax, a.threshold);
  updateHeroHrKpis(a, bands);
  renderZones(a, bands);
  renderSession(a, bands);
}

initThemeToggle();
renderRpeAnchors();
buildStandardsBoard();
buildBoard();

$('tab-splits').addEventListener('click', () => setActiveStep('splits'));
$('tab-gains').addEventListener('click', () => setActiveStep('gains'));
document.querySelector('.stepTabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  const isSplits = $('tab-splits').getAttribute('aria-selected') === 'true';
  if (e.key === 'Home') setActiveStep('splits', true);
  else if (e.key === 'End') setActiveStep('gains', true);
  else setActiveStep(isSplits ? 'gains' : 'splits', true);
});
$('btn-goto-gains').addEventListener('click', () => {
  setActiveStep('gains');
  $('standards').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('btn-goto-splits').addEventListener('click', () => {
  setActiveStep('splits');
  $('standards').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('zone-form').addEventListener('input', renderAll);
$('division-pick').addEventListener('change', buildStandardsBoard);
$('standards-board').addEventListener('input', handleStandardsInput);
$('ready-form').addEventListener('input', renderReadiness);
$('board').addEventListener('input', renderBoard);

$('roxzone-pace-pick').addEventListener('change', (e) => {
  const val = e.target.value;
  if (!val) return;
  predictorState.roxPaceId = val;
  if (val !== 'custom') {
    predictorState.roxCustomSec = null;
  } else if (!Number.isFinite(predictorState.roxCustomSec)) {
    const parsed = parseTimeSeconds($('roxzone-input').value);
    predictorState.roxCustomSec = Number.isFinite(parsed) ? parsed : currentRoxzoneBaseSec(currentDivision());
  }
  syncRoxzoneInputDisplay(currentDivision());
  buildGapBoard();
});

$('roxzone-input').addEventListener('input', handleRoxzoneInput);

$('venue-pick').addEventListener('change', (e) => {
  const val = e.target.value;
  if (!val) return;
  predictorState.venueId = val;
  syncRoxzoneInputDisplay(currentDivision());
  buildGapBoard();
});

$('target-mode-pick').addEventListener('change', (e) => {
  const val = e.target.value;
  if (!val) return;
  const div = currentDivision();
  if (val === 'custom') {
    switchToCustomMode(div);
  } else {
    predictorState.targetMode = val;
    predictorState.lastPresetMode = val;
    renderTargetSubcontrols();
  }
  buildGapBoard();
});

$('target-subcontrols').addEventListener('click', (e) => {
  const pctBtn = e.target.closest('[data-pct-preset]');
  if (pctBtn) {
    predictorState.targetPct = Number(pctBtn.getAttribute('data-pct-preset'));
    renderTargetSubcontrols();
    buildGapBoard();
    return;
  }
  const archBtn = e.target.closest('[data-archetype]');
  if (archBtn) {
    predictorState.archetypeId = archBtn.getAttribute('data-archetype');
    renderTargetSubcontrols();
    buildGapBoard();
  }
});

$('target-subcontrols').addEventListener('input', (e) => {
  if (e.target.id === 'target-pct-slider') {
    predictorState.targetPct = Number(e.target.value);
    const readout = $('pct-readout');
    if (readout) {
      readout.textContent = predictorState.targetPct === 50 ? 'Median (50%)' : `Top ${predictorState.targetPct}%`;
    }
    for (const btn of $('target-subcontrols').querySelectorAll('[data-pct-preset]')) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-pct-preset')) === predictorState.targetPct);
    }
    renderPredictorLive();
  }
});

$('target-subcontrols').addEventListener('change', (e) => {
  if (e.target.id === 'target-pct-slider') {
    buildGapBoard();
  }
});

$('btn-clone-self').addEventListener('click', () => {
  const div = currentDivision();
  const pred = computePrediction(div);
  predictorState.customTargets[div] = { ...pred.components };
  if (predictorState.targetMode !== 'custom') {
    predictorState.lastPresetMode = predictorState.targetMode;
  }
  predictorState.targetMode = 'custom';
  const radio = document.querySelector('input[name="target-mode"][value="custom"]');
  if (radio) radio.checked = true;
  renderTargetSubcontrols();
  buildGapBoard();
});

$('btn-reset-target').addEventListener('click', () => {
  const div = currentDivision();
  predictorState.customTargets[div] = null;
  predictorState.targetMode = predictorState.lastPresetMode || 'percentile';
  const radio = document.querySelector(`input[name="target-mode"][value="${predictorState.targetMode}"]`);
  if (radio) radio.checked = true;
  renderTargetSubcontrols();
  buildGapBoard();
});

$('gap-board').addEventListener('click', handleGapBoardClick);
$('gap-board').addEventListener('input', handleGapBoardInput);
$('gap-board').addEventListener('change', (e) => {
  if (e.target.hasAttribute('data-gap-target')) {
    buildGapBoard();
  }
});

renderAll();
renderReadiness();
renderBoard();
