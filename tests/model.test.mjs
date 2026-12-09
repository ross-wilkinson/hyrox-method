import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BORG_SCALES,
  NORWEGIAN_4X4,
  STATION_STANDARDS,
  ZONES,
  changeVerdict,
  estimateHrMax,
  formatTime,
  hrMaxToReserve,
  karvonen,
  mdc95,
  parseTimeSeconds,
  readiness,
  sdDiff,
  secondsToSliderPos,
  sliderPosToSeconds,
  stationStandardVerdict,
  zoneBands,
} from '../web/model.js';

test('Karvonen and the HRmax estimate', () => {
  assert.equal(karvonen(50, 190, 0.5), 120);
  assert.equal(estimateHrMax(40), 180);
});

test('zones tile the reserve without gaps', () => {
  for (const t of [null, 160]) {
    const z = zoneBands(55, 185, t);
    for (let i = 1; i < z.length; i++) assert.equal(z[i].loBpm, z[i - 1].hiBpm);
    assert.equal(z.at(-1).hiBpm, 185);
  }
});

test('Borg 6–20 and CR10 scales include endpoint anchors and verbal anchors on every zone', () => {
  assert.match(BORG_SCALES.rpe620.lowAnchor, /6 = No exertion at all/);
  assert.match(BORG_SCALES.rpe620.highAnchor, /20 = Maximal exertion/);
  assert.match(BORG_SCALES.cr10.lowAnchor, /0 = Nothing at all/);
  assert.match(BORG_SCALES.cr10.highAnchor, /10 = Extremely strong/);
  for (const z of ZONES) {
    assert.ok(z.borg && z.borgAnchor && z.borgAnchor.length > 3);
    assert.ok(z.cr10 && z.cr10Anchor && z.cr10Anchor.length > 3);
  }
  // Ratio CR10 keeps aerobic base (Z2) at 2–3 (Weak–Moderate), not a linear 4–5.
  assert.equal(ZONES[1].cr10, '2–3');
});

test('a measured threshold becomes the Z3/Z4 boundary', () => {
  const z = zoneBands(55, 185, 165);
  assert.equal(z[3].loBpm, 165);
  assert.ok(Math.abs(z[4].loBpm - (165 + 0.52 * 20)) < 1e-9);
});

test('Norwegian 4x4 matches Helgerud 2007 exactly: 10 min warm-up, 4x4 min + 3x3 min recovery, 3 min cool-down (38 min)', () => {
  assert.equal(NORWEGIAN_4X4[0].minutes, 10);
  assert.deepEqual(NORWEGIAN_4X4[0].hrMax, [0.7, 0.7]);
  const work = NORWEGIAN_4X4.filter((b) => b.kind === 'work');
  assert.equal(work.length, 4);
  for (const b of work) {
    assert.equal(b.minutes, 4);
    assert.deepEqual(b.hrMax, [0.9, 0.95]);
  }
  const easy = NORWEGIAN_4X4.filter((b) => b.kind === 'easy');
  assert.equal(easy.length, 4);
  for (const b of easy) {
    assert.equal(b.minutes, 3);
    assert.deepEqual(b.hrMax, [0.7, 0.7]);
  }
  assert.equal(NORWEGIAN_4X4.reduce((s, b) => s + b.minutes, 0), 38);
});

test('%HRmax converts to %HRR', () => {
  assert.ok(Math.abs(hrMaxToReserve(55, 185, 0.9) - (166.5 - 55) / 130) < 1e-12);
  assert.equal(hrMaxToReserve(0, 200, 0.9), 0.9);
});

test('station time parser and formatter handle m:ss and raw seconds', () => {
  assert.equal(parseTimeSeconds('4:14'), 254);
  assert.equal(parseTimeSeconds('254'), 254);
  assert.ok(Number.isNaN(parseTimeSeconds('4:60')));
  assert.ok(Number.isNaN(parseTimeSeconds('')));
  assert.equal(formatTime(254), '4:14');
  assert.equal(formatTime(101), '1:41');
});

test('Gold (0–10%) / Silver (10–20%) / Bronze (20–30%) / Priority (30–100%) standards and spectrum slider mapping', () => {
  for (const div of ['open-men', 'open-women']) {
    const list = STATION_STANDARDS[div];
    assert.equal(list.length, 8);
    for (const s of list) {
      assert.ok(s.minSec < s.goldMax && s.goldMax < s.silverMax && s.silverMax < s.bronzeMax && s.bronzeMax < s.maxSec);
      assert.equal(stationStandardVerdict(s.goldMax, s).status, 'gold');
      assert.equal(stationStandardVerdict(s.goldMax + 1, s).status, 'silver');
      assert.equal(stationStandardVerdict(s.silverMax, s).status, 'silver');
      assert.equal(stationStandardVerdict(s.silverMax + 1, s).status, 'bronze');
      assert.equal(stationStandardVerdict(s.bronzeMax, s).status, 'bronze');
      assert.equal(stationStandardVerdict(s.bronzeMax + 1, s).status, 'red');
      // Verify proportional 70/10/10/10 spectrum slider anchor boundaries at 0, 700, 800, 900, 1000
      assert.equal(sliderPosToSeconds(0, s), s.maxSec);
      assert.equal(sliderPosToSeconds(700, s), s.bronzeMax);
      assert.equal(sliderPosToSeconds(800, s), s.silverMax);
      assert.equal(sliderPosToSeconds(900, s), s.goldMax);
      assert.equal(sliderPosToSeconds(1000, s), s.minSec);
      assert.equal(secondsToSliderPos(s.bronzeMax, s), 700);
      assert.equal(secondsToSliderPos(s.silverMax, s), 800);
      assert.equal(secondsToSliderPos(s.goldMax, s), 900);
    }
  }
});

test('readiness gate', () => {
  assert.equal(readiness({ outOfRange: [false, false], rhrAboveBaselineBpm: 0, pain: false }).status, 'green');
  assert.equal(readiness({ outOfRange: [true, false], rhrAboveBaselineBpm: 0, pain: false }).status, 'amber');
  assert.equal(readiness({ outOfRange: [true, true], rhrAboveBaselineBpm: 0, pain: false }).status, 'red');
  assert.equal(readiness({ outOfRange: [], rhrAboveBaselineBpm: 8, pain: false }).status, 'red');
  assert.equal(readiness({ outOfRange: [], rhrAboveBaselineBpm: 0, pain: true }).status, 'red');
});

test('change detection uses SD_diff (sqrt(2) * TE) and MDC_95 (1.96 * sqrt(2) * TE)', () => {
  assert.ok(Math.abs(sdDiff(5) - Math.SQRT2 * 5) < 1e-12);
  assert.ok(Math.abs(mdc95(5) - 1.96 * Math.SQRT2 * 5) < 1e-12);
  // TE = 5 -> SD_diff ≈ 7.07 s, MDC_95 ≈ 13.86 s
  assert.equal(changeVerdict(300, 293, 5).status, 'noise');
  const possible = changeVerdict(300, 290, 5);
  assert.equal(possible.status, 'possible');
  assert.equal(possible.direction, 'better');
  assert.equal(changeVerdict(300, 286, 5).status, 'better');
  assert.equal(changeVerdict(300, 314, 5).status, 'worse');
  assert.equal(changeVerdict(300, NaN, 5).status, 'none');
});
