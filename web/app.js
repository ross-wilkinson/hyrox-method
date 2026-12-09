import {
  BORG_SCALES,
  NORWEGIAN_4X4,
  STATION_STANDARDS,
  changeVerdict,
  estimateHrMax,
  formatTime,
  hrMaxToReserve,
  parseTimeSeconds,
  readiness,
  secondsToSliderPos,
  sliderPosToSeconds,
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

function updateHeroHrKpis(a) {
  const reserve = Math.max(0, Math.round(a.hrMax - a.hrRest));
  $('kpi-hrmax').textContent = `${reserve} bpm`;
  $('kpi-hrmax-sub').textContent = a.estimated
    ? `HRmax ${bpm(a.hrMax)} est. − HRrest ${bpm(a.hrRest)}`
    : `HRmax ${bpm(a.hrMax)} tested − HRrest ${bpm(a.hrRest)}`;
  $('kpi-fxf').textContent = `${bpm(0.9 * a.hrMax)}–${bpm(0.95 * a.hrMax)} bpm`;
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
  $('kpi-stations').textContent = div === 'open-men' ? 'Men Open' : 'Women Open';
  $('kpi-stations-sub').textContent = `${counts.gold} Gold · ${counts.silver} Silver · ${counts.bronze} Bronze · ${counts.red} Priority`;
}

function renderZones(a) {
  const reserve = a.hrMax - a.hrRest;
  const bands = zoneBands(a.hrRest, a.hrMax, a.threshold);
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
        return `<tr>
          <th scope="row"><span class="zoneTag"><span class="zoneDot ${z.id.toLowerCase()}" aria-hidden="true"></span><span>${z.id} <span class="muted">${z.name}</span></span></span></th>
          <td class="num"><strong>${loPct}–${hiPct}%</strong></td>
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

function renderSession(a) {
  const ofMax = ([lo, hi]) => (lo === hi ? `${bpm(lo * a.hrMax)}` : `${bpm(lo * a.hrMax)}–${bpm(hi * a.hrMax)}`);
  const target = (b) => (b.hrMax ? ofMax(b.hrMax) : '');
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
    const h = b.kind === 'work' ? barH : b.kind === 'easy' ? barH * 0.42 : barH * 0.28;
    const y = top + barH - h;
    const label = b.kind === 'work'
      ? `<text class="blk" x="${x + w / 2}" y="${y - 8}" text-anchor="middle">${tgt}</text><text class="blkSub" x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle">4m</text>`
      : '';
    return `<g><rect class="${b.kind}" x="${x + 1.5}" y="${y}" width="${w - 3}" height="${h}" rx="6"><title>${b.label}: ${b.minutes} min${tgt ? `, ${tgt} bpm` : ''}</title></rect>${label}</g>`;
  }).join('');
  edges.push(total);
  const ticks = edges
    .map((m) => `<text class="tick" x="${L + m * scale}" y="${top + barH + 22}" text-anchor="${m === 0 ? 'start' : m === total ? 'end' : 'middle'}">${m} min</text>`)
    .join('');
  const aria = `${total}-minute session: 10-minute warm-up at 70% of maximum heart rate, four 4-minute efforts at 90 to 95% of maximum heart rate with 3 minutes of active recovery at 70% between them, then a 3-minute cool-down at 70%`;
  $('fxf').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}">${blocks}${ticks}</svg>`;

  const lo = hrMaxToReserve(a.hrRest, a.hrMax, 0.9), hi = hrMaxToReserve(a.hrRest, a.hrMax, 0.95);
  const where = lo >= 0.88 ? 'inside Zone 5' : 'just below Zone 5';
  $('fxf-legend').innerHTML = `
    <li><span class="sw work"></span>Effort: 4 min at 90–95% of max, ${ofMax([0.9, 0.95])} bpm</li>
    <li><span class="sw easy"></span>Active recovery &amp; cool-down: 3 min at 70% of max, about ${ofMax([0.7, 0.7])} bpm</li>
    <li><span class="sw prep"></span>Warm-up: 10 min at 70% of max, about ${ofMax([0.7, 0.7])} bpm</li>`;
  $('fxf-note').innerHTML = `<strong>Where it comes from.</strong> In Helgerud and colleagues (<em>Med Sci Sports Exerc</em>, 2007), 40 moderately trained men ran this exact 38-minute session (10 min warm-up, 4 × 4 min with 3 × 3 min active breaks, and a 3 min cool-down) three times a week for eight weeks. Their VO2max rose 7.2%, more than with steady running of the same total work. For you, 90–95% HRmax is ${Math.round(lo * 100)}–${pct(hi)} of your %HRR reserve, so the low end sits ${where}.`;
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

  if (source !== 'slider' && slider && Number.isFinite(sec)) {
    slider.value = String(secondsToSliderPos(sec, std));
  }
  if (source !== 'input' && input && Number.isFinite(sec)) {
    input.value = formatTime(sec);
  }

  const v = stationStandardVerdict(sec, std);
  if (v.status === 'none') {
    badgeEl.innerHTML = '<span class="muted">Use m:ss</span>';
    gapEl.textContent = '';
    updateHeroStationKpi();
    return;
  }
  const l = TIER_BADGE[v.status];
  badgeEl.innerHTML = `<span class="pill ${l.cls}"><span aria-hidden="true">${l.icon}</span> ${l.label}</span>`;
  gapEl.textContent = v.gapToNext > 0 ? `−${Math.round(v.gapToNext)} s to ${v.nextTier}` : 'Gold cut-off met';
  updateHeroStationKpi();
}

function buildStandardsBoard() {
  const div = currentDivision();
  const rows = STATION_STANDARDS[div];
  $('standards-board').innerHTML = rows
    .map((s) => {
      const sec = userSeconds[div][s.id] ?? s.bronzeMax;
      const pos = secondsToSliderPos(sec, s);
      return `
        <div class="std-card">
          <div class="std-head">
            <div class="std-title">${s.name}<span class="std-spec">${s.spec}</span></div>
            <div class="std-readout">
              <input class="std-time-input" aria-label="${s.name} split (m:ss)" data-time="${s.id}" type="text" inputmode="numeric" value="${formatTime(sec)}" />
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
        </div>`;
    })
    .join('');

  for (const s of rows) {
    updateStationCard(s, userSeconds[div][s.id] ?? s.bronzeMax, 'init');
  }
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

function renderAll() {
  const a = anchors();
  updateHeroHrKpis(a);
  renderZones(a);
  renderSession(a);
}

initThemeToggle();
renderRpeAnchors();
buildStandardsBoard();
buildBoard();
$('zone-form').addEventListener('input', renderAll);
$('division-pick').addEventListener('change', buildStandardsBoard);
$('standards-board').addEventListener('input', handleStandardsInput);
$('ready-form').addEventListener('input', renderReadiness);
$('board').addEventListener('input', renderBoard);
renderAll();
renderReadiness();
renderBoard();
