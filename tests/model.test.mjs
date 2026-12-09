import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NORWEGIAN_4X4,
  STATION_STANDARDS,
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

test('a measured threshold becomes the Z3/Z4 boundary', () => {
  const z = zoneBands(55, 185, 165);
  assert.equal(z[3].loBpm, 165);
  assert.ok(Math.abs(z[4].loBpm - (165 + 0.52 * 20)) < 1e-9);
});

test('VO2max session follows the manual: 3–5 min efforts at 1:1, warm-up and cool-down in range', () => {
  const work = VO2_SESSION.filter((b) => b.kind === 'work');
  assert.equal(work.length, 4);
  for (const [i, b] of VO2_SESSION.entries()) {
    if (b.kind !== 'work') continue;
    assert.ok(b.minutes >= 3 && b.minutes <= 5);
    assert.equal(b.zone, 'Z5');
    assert.equal(VO2_SESSION[i + 1].minutes, b.minutes);
  }
  assert.ok(VO2_SESSION[0].minutes >= 8 && VO2_SESSION[0].minutes <= 15);
  assert.ok(VO2_SESSION.at(-1).minutes >= 5 && VO2_SESSION.at(-1).minutes <= 15);
  assert.equal(VO2_SESSION.reduce((s, b) => s + b.minutes, 0), 56);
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
  assert.equal(easy.length, 4); // 3 active recoveries + 1 cool-down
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

test('traffic-light station standards cover all 8 stations in both Open divisions', () => {
  for (const div of ['open-men', 'open-women']) {
    const list = STATION_STANDARDS[div];
    assert.equal(list.length, 8);
    for (const s of list) {
      assert.ok(s.greenMax < s.amberMax);
      assert.equal(stationStandardVerdict(s.greenMax, s).status, 'green');
      assert.equal(stationStandardVerdict(s.greenMax + 1, s).status, 'amber');
      assert.equal(stationStandardVerdict(s.amberMax, s).status, 'amber');
      assert.equal(stationStandardVerdict(s.amberMax + 1, s).status, 'red');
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

test('a change counts only beyond 1.5 x typical error', () => {
  assert.equal(changeVerdict(300, 293, 5).status, 'noise');
  assert.equal(changeVerdict(300, 292, 5).status, 'better');
  assert.equal(changeVerdict(300, 308, 5).status, 'worse');
  assert.equal(changeVerdict(300, NaN, 5).status, 'none');
});
