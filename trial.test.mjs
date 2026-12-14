import test from 'node:test';
import assert from 'node:assert/strict';
import {
  previous,
  historical,
  compare,
  orderPrompt,
  parseReply,
  snapshot,
  counterExample,
} from './trial.mjs';
import { review_stock, sampleStock } from './scenarios.mjs';

test('workbuddy replay agrees by id even out of order', () => {
  const result = compare(previous, { ...historical, items: historical.items.toReversed() });
  assert.equal(result.ok, true);
  assert.equal(result.correct, 4);
  assert.deepEqual(
    result.rows.map((r) => r.expected),
    [110, 16, 140, 62],
  );
  assert.equal(
    result.rows.reduce((s, r) => s + r.actual, 0),
    328,
  );
});
test('equal totals can still conceal misallocation', () => {
  const result = compare(previous, counterExample(previous));
  assert.deepEqual([result.ok, result.correct, result.more, result.less], [false, 2, 94, 94]);
  assert.equal(compare(previous, historical).ok, true);
});
test('aliases mask SKU and each new task rejects a previous reply', () => {
  const stock = review_stock({ rows: sampleStock, days: 14 });
  const a = snapshot(stock, 14),
    b = snapshot(stock, 14);
  assert.deepEqual(a.rows, previous.rows);
  assert.notEqual(a.batch, b.batch);
  for (const row of stock) assert.ok(!orderPrompt(a).includes(row.sku));
  assert.throws(() => compare(a, historical), /批次/);
  assert.throws(() => compare(previous, { ...historical, days: 7 }), /天数/);
});
test('zero qty must be present and unexpected ids cannot pass', () => {
  const zero = snapshot([{ sold: 1, stock: 5, incoming: 0 }], 7);
  const result = compare(zero, { ...zero, items: [{ id: 'P002', qty: 0 }] });
  assert.deepEqual([result.ok, result.missing, result.extra, result.correct], [false, 1, 1, 0]);
  assert.throws(() => counterExample(zero));
});
test('reject malformed quantities, duplicated ids and oversized results', () => {
  for (const qty of [-1, 0.1, NaN, 1e15, '2', null])
    assert.throws(() => compare(previous, { ...historical, items: [{ id: 'P001', qty }] }));
  assert.throws(
    () => compare(previous, { ...historical, items: historical.items.concat(historical.items) }),
    /重复/,
  );
  assert.throws(() => compare(previous, { ...historical, items: [{ id: '<b>', qty: 5 }] }));
  assert.throws(() => parseReply('x'.repeat(65537)), /64 KB/);
  assert.throws(() => parseReply('{"batch":'), /JSON/);
  assert.deepEqual(parseReply('```json\n' + JSON.stringify(historical) + '\n```'), historical);
});
