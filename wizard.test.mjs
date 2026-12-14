import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transition, guidance } from './wizard.mjs';
import { types } from './scenarios.mjs';
test('prevent skipping verification via stage shortcuts', () => {
  for (const target of [2, 3, 4]) {
    assert.equal(transition(target, { hasEvidence: false, decided: true }).stage, 1);
    assert.equal(transition(target, { hasEvidence: true, valid: false, decided: true }).stage, 1);
  }
  assert.equal(transition(3, { hasEvidence: true, decided: false }).stage, 2);
  assert.throws(() => transition(5, {}));
});
test('review before delivery, allow returning to any earlier stage', () => {
  for (const stage of [0, 1, 2, 3, 4]) {
    const result = transition(stage, { hasEvidence: true, decided: true });
    assert.equal(result.stage, Math.min(3, stage));
    assert.equal(result.report, stage === 4);
  }
  assert.equal(transition(0, { valid: false }).stage, 0);
});
test('every business panel has instructions and page identifiers are unique', async () => {
  assert.deepEqual(Object.keys(guidance).sort(), Object.keys(types).sort());
  const ids = Array.from(
    (await readFile('index.html', 'utf8')).matchAll(/\bid="([^"]+)"/g),
    (m) => m[1],
  );
  assert.equal(ids.length, new Set(ids).size);
  for (const name of ['briefCount', 'count', 'guide', 'stageBar', 'navigation', 'panel', 'verdict'])
    assert.ok(ids.includes(name));
});
