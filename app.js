import {
  NORWEGIAN_4X4,
  STATION_STANDARDS,
  VO2_GATE,
  VO2_SESSION,
  changeVerdict,
  estimateHrMax,
  formatTime,
  hrMaxToReserve,
  karvonen,
  parseTimeSeconds,
  readiness,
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
  noise: { icon: '●', label: 'Within noise', cls: 'amber' },
  worse: { icon: '▼', label: 'Real decline', cls: 'red' },
  none: { icon: '', label: '—', cls: '' },
};
const STD_LIGHT = {
  green: { icon: '●', cls: 'green' },
  amber: { icon: '◆', cls: 'amber' },
  red: { icon: '■', cls: 'red' },
  none: { icon: '', cls: '' },
};
const READY = {
  green: { icon: '●', label: 'Green' },
  amber: { icon: '◆', label: 'Amber' },
  red: { icon: '■', label: 'Red' },
};

// Keep user-entered splits when switching between Men Open and Women Open.
const userSplits = {
  skierg: '4:10',
  'sled-push': '2:45',
  'wall-balls': '7:40',
};

function anchors() {
  const hrRest = num('hr-rest') ?? 55;
  const measuredMax = num('hr-max');
  const hrMax = measuredMax ?? estimateHrMax(num('age') ?? 35);
  const threshold = num('hr-threshold');
  const validThreshold = threshold && threshold > hrRest && threshold < hrMax ? threshold : null;
  return { hrRest, hrMax, estimated: measuredMax === null, threshold: validThreshold };
}

function renderZones(a) {
  const bands = zoneBands(a.hrRest, a.hrMax, a.threshold);
  $('zone-note').textContent = [
    a.estimated ? `Maximum estimated as 208 − 0.7 × age = ${bpm(a.hrMax)} bpm. Treat these zones as provisional until you test it.` : `Maximum ${bpm(a.hrMax)} bpm, as tested.`,
    a.threshold ? 'Zones are fitted to your tested threshold.' : 'Add a tested threshold to fit the zones to you.',
  ].join(' ');
  $('zone-table').innerHTML = `
    <thead><tr><th>Zone</th><th>Heart rate</th><th>Effort (1–10)</th><th>Borg (6–20)</th><th>What it builds</th></tr></thead>
    <tbody>${bands
      .map(
        (z) => `<tr><th scope="row">${z.id} <span class="muted">${z.name}</span></th><td class="num">${bpm(z.loBpm)}–${bpm(z.hiBpm)} bpm</td><td class="num">${z.rpe}</td><td class="num">${z.borg}</td><td>${z.aim}</td></tr>`,
      )
      .join('')}</tbody>`;
}

const pct = (f) => `${Math.round(f * 100)}%`;

function renderSession(a) {
  const bands = Object.fromEntries(zoneBands(a.hrRest, a.hrMax, a.threshold).map((z) => [z.id, z]));
  const range = (id) => `${bpm(bands[id].loBpm)}–${bpm(bands[id].hiBpm)}`;
  const ofMax = ([lo, hi]) => (lo === hi ? `${bpm(lo * a.hrMax)}` : `${bpm(lo * a.hrMax)}–${bpm(hi * a.hrMax)}`);
  const target = (b) => (b.zone ? range(b.zone) : b.hrMax ? ofMax(b.hrMax) : '');
  const norwegian = document.querySelector('input[name="session"]:checked')?.value !== 'manual';
  const session = norwegian ? NORWEGIAN_4X4 : VO2_SESSION;
  const total = session.reduce((s, b) => s + b.minutes, 0);
  const W = 900, H = 150, L = 8, R = 8, top = 34, barH = 64;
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
    const h = b.kind === 'work' ? barH : b.kind === 'easy' ? barH * 0.4 : barH * 0.25;
    const label = b.kind === 'work' ? `<text class="blk" x="${x + w / 2}" y="${top + barH - h - 8}" text-anchor="middle">${tgt}</text>` : '';
    return `<g><rect class="${b.kind}" x="${x + 1}" y="${top + barH - h}" width="${w - 2}" height="${h}" rx="4"><title>${b.label}: ${b.minutes} min${tgt ? `, ${tgt} bpm` : ''}</title></rect>${label}</g>`;
  }).join('');
  edges.push(total);
  const ticks = edges
    .map((m) => `<text class="tick" x="${L + m * scale}" y="${top + barH + 20}" text-anchor="${m === 0 ? 'start' : m === total ? 'end' : 'middle'}">${m} min</text>`)
    .join('');
  const aria = norwegian
    ? `${total}-minute session: 10-minute warm-up at 70% of maximum heart rate, four 4-minute efforts at 90 to 95% of maximum heart rate with 3 minutes of active recovery at 70% between them, then a 3-minute cool-down at 70%`
    : `${total}-minute session: 10-minute warm-up, 4 minutes of strides, four 4-minute Zone 5 efforts each followed by 4 minutes in Zone 1, then a 10-minute cool-down`;
  $('fxf').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}">${blocks}${ticks}</svg>`;
  if (norwegian) {
    const lo = hrMaxToReserve(a.hrRest, a.hrMax, 0.9), hi = hrMaxToReserve(a.hrRest, a.hrMax, 0.95);
    const where = lo >= 0.88 ? 'inside Zone 5' : 'just below Zone 5';
    $('fxf-legend').innerHTML = `
      <li><span class="sw work"></span>Effort: 4 min at 90–95% of max, ${ofMax([0.9, 0.95])} bpm</li>
      <li><span class="sw easy"></span>Active recovery &amp; cool-down: 3 min at 70% of max, about ${ofMax([0.7, 0.7])} bpm</li>
      <li><span class="sw prep"></span>Warm-up: 10 min at 70% of max, about ${ofMax([0.7, 0.7])} bpm</li>`;
    $('fxf-note').innerHTML = `<strong>Where it comes from.</strong> In Helgerud and colleagues (<em>Med Sci Sports Exerc</em>, 2007), 40 moderately trained men ran this exact 38-minute session (10 min warm-up, 4 × 4 min with 3 × 3 min active breaks, and a 3 min cool-down) three times a week for eight weeks. Their VO2max rose 7.2%, more than with steady running of the same total work. For you, 90–95% of max is ${Math.round(lo * 100)}–${pct(hi)} of your reserve, so the low end sits ${where}.`;
  } else {
    $('fxf-legend').innerHTML = `
      <li><span class="sw work"></span>Effort: 4 min in Zone 5, ${range('Z5')} bpm</li>
      <li><span class="sw easy"></span>Recovery and cool-down: Zone 1, ${range('Z1')} bpm</li>
      <li><span class="sw prep"></span>Warm-up and strides: no heart-rate target</li>`;
    $('fxf-note').innerHTML = `<strong>The quality gate.</strong> Stop the set if heart rate fails to reach ${bpm(karvonen(a.hrRest, a.hrMax, VO2_GATE.fraction))} bpm (88% of reserve) within ${VO2_GATE.withinSeconds} seconds on two efforts in a row.`;
  }
}

function currentDivision() {
  return document.querySelector('input[name="division"]:checked')?.value || 'open-men';
}

function buildStandardsBoard() {
  const rows = STATION_STANDARDS[currentDivision()];
  $('standards-board').innerHTML = `
    <thead>
      <tr>
        <th>Station</th>
        <th>Green (Top 10%)</th>
        <th>Amber (Top 50%)</th>
        <th>Red (Priority)</th>
        <th>Your split</th>
        <th>Standing</th>
      </tr>
    </thead>
    <tbody>${rows
      .map(
        (s) => `<tr>
          <th scope="row">${s.name}<br /><span class="muted">${s.spec}</span></th>
          <td class="num">&le; ${formatTime(s.greenMax)}</td>
          <td class="num">${formatTime(s.greenMax + 1)}–${formatTime(s.amberMax)}</td>
          <td class="num">&gt; ${formatTime(s.amberMax)}</td>
          <td><input aria-label="${s.name} split" data-std="${s.id}" type="text" inputmode="numeric" placeholder="m:ss" value="${userSplits[s.id] ?? ''}" /></td>
          <td id="std-${s.id}" class="verdict-cell"></td>
        </tr>`,
      )
      .join('')}</tbody>`;
  renderStandardsVerdicts();
}

function renderStandardsVerdicts() {
  const rows = STATION_STANDARDS[currentDivision()];
  for (const s of rows) {
    const input = document.querySelector(`[data-std="${s.id}"]`);
    const raw = input ? input.value : '';
    userSplits[s.id] = raw;
    const sec = parseTimeSeconds(raw);
    const v = stationStandardVerdict(sec, s);
    const cell = $(`std-${s.id}`);
    if (!cell) continue;
    if (v.status === 'none') {
      cell.innerHTML = raw.trim() ? '<span class="muted">Use m:ss or seconds</span>' : '—';
      continue;
    }
    const l = STD_LIGHT[v.status];
    const gap = v.gapToNext > 0 ? ` <span class="muted">+${Math.round(v.gapToNext)} s to ${v.nextTier}</span>` : '';
    cell.innerHTML = `<span class="pill ${l.cls}"><span aria-hidden="true">${l.icon}</span> ${v.label}</span>${gap}`;
  }
}

function renderReadiness() {
  const outOfRange = [...document.querySelectorAll('[data-range]')].map((el) => el.checked);
  const r = readiness({ outOfRange, rhrAboveBaselineBpm: num('rhr-delta') ?? 0, pain: $('pain').checked });
  const s = READY[r.status];
  $('ready-result').className = `light ${r.status}`;
  $('ready-result').innerHTML = `<span class="icon" aria-hidden="true">${s.icon}</span><strong>${s.label}.</strong> ${r.action}`;
}

function buildBoard() {
  $('board').innerHTML = `
    <thead><tr><th>Station</th><th>Baseline (s)</th><th>Today (s)</th><th>Typical error (s)</th><th>Verdict</th></tr></thead>
    <tbody>${STATIONS.map(
      (name, i) => `<tr><th scope="row">${name}</th>
        <td><input aria-label="${name} baseline" data-i="${i}" data-f="b" type="number" min="0" /></td>
        <td><input aria-label="${name} today" data-i="${i}" data-f="t" type="number" min="0" /></td>
        <td><input aria-label="${name} typical error" data-i="${i}" data-f="e" type="number" min="0" /></td>
        <td id="v${i}" class="verdict-cell"></td></tr>`,
    ).join('')}</tbody>`;
  // One worked example so the board isn't empty on first view.
  const ex = { b: 300, t: 288, e: 5 };
  for (const [f, v] of Object.entries(ex)) document.querySelector(`[data-i="1"][data-f="${f}"]`).value = v;
}

function renderBoard() {
  STATIONS.forEach((_, i) => {
    const get = (f) => {
      const v = document.querySelector(`[data-i="${i}"][data-f="${f}"]`).value;
      return v === '' ? NaN : Number(v);
    };
    const r = changeVerdict(get('b'), get('t'), get('e'));
    const l = LIGHT[r.status];
    const detail = r.status === 'none' ? '' : ` <span class="muted">${r.delta > 0 ? '+' : ''}${r.delta.toFixed(0)} s vs ±${r.threshold.toFixed(1)} s</span>`;
    $(`v${i}`).innerHTML = l.cls ? `<span class="pill ${l.cls}"><span aria-hidden="true">${l.icon}</span> ${l.label}</span>${detail}` : l.label;
  });
}

function renderAll() {
  const a = anchors();
  renderZones(a);
  renderSession(a);
}

buildStandardsBoard();
buildBoard();
$('zone-form').addEventListener('input', renderAll);
$('session-pick').addEventListener('change', renderAll);
$('division-pick').addEventListener('change', buildStandardsBoard);
$('standards-board').addEventListener('input', renderStandardsVerdicts);
$('ready-form').addEventListener('input', renderReadiness);
$('board').addEventListener('input', renderBoard);
renderAll();
renderReadiness();
renderBoard();
