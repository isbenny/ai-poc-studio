import test from 'node:test';
import assert from 'node:assert/strict';
import { scenes, baseline, inputs, verify, readBuddy, toCSV, defaults, estimate } from './core.mjs';
import { gold } from './fixture.mjs';
for (const [scene, { samples }] of Object.entries(scenes))
  test(scene + ' baseline', () => {
    assert.deepEqual(
      samples.map((t) => baseline(scene, t)),
      gold[scene],
    );
  });
test('do not treat a surname or 周期 as a time', () => {
  assert.equal(baseline('sales', '小周问交付周期')[2], '');
});
test('CSV with embedded quotes, BOM and multiline records', () => {
  assert.deepEqual(inputs('\uFEFFid,原文\r\n1,"a,b""c\nd"\r\n', true), ['a,b"c\nd']);
  for (const t of ['x\n1', 'text\n"hi', 'text,b\nx']) assert.throws(() => inputs(t, true));
  for (const t of ['', 'x'.repeat(1201), 'hi\n'.repeat(31)]) assert.throws(() => inputs(t));
});
test('CSV formula escaping', () => assert.equal(toCSV([[' =1', '"x']]), '\uFEFF"\' =1","""x"'));
test('drop unsupported values and reject mismatched rows', () => {
  const a = { id: 1, 产品型号: 'GX10', 数量: '3 台', 交期: '下月' };
  assert.deepEqual(verify('sales', 'GX10 3 台', a), {
    values: ['GX10', '3 台', ''],
    rejected: ['交期'],
  });
  for (const x of [[], [{ ...a, id: 2 }], [{ ...a, 数量: 3 }]])
    assert.throws(() => readBuddy(JSON.stringify(x), 'sales', ['GX10']));
  assert.equal(readBuddy(JSON.stringify([a]), 'sales', ['GX10'])[0].values[0], 'GX10');
});
test('manual review, rework, idle and active energy, static cash flow', () => {
  const c = estimate(defaults());
  assert.equal(c.kwh, 40);
  assert.equal(c.power, 34);
  assert.equal(c.saved, 156);
  assert.equal(c.net, 3796);
  assert.equal(c.total, 60104);
  assert.equal(c.tco, 52216);
  assert.equal(c.payback, 31000 / 3796);
});
test('negative return, zero usage and bad assumptions', () => {
  assert.equal(estimate({ ...defaults(), realize: 0 }).payback, null);
  assert.equal(estimate({ ...defaults(), volume: 0 }).net, -884);
  assert.equal(estimate({ ...defaults(), fallback: 100, realize: 0 }).net, -4484);
  for (const a of [{ days: 31 }, { hours: -1 }, { tariff: NaN }, { price: Infinity }, { fallback: 101 }])
    assert.throws(() => estimate({ ...defaults(), ...a }));
});
