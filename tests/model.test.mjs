import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOUR_BY_FOUR, changeVerdict, estimateHrMax, karvonen, readiness, zoneBands } from '../web/model.js';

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

test('4x4 session lasts 38 minutes with four 4-minute efforts', () => {
  assert.equal(FOUR_BY_FOUR.reduce((s, b) => s + b.minutes, 0), 38);
  assert.equal(FOUR_BY_FOUR.filter((b) => b.kind === 'work' && b.minutes === 4).length, 4);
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
