import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validate,
  samplePlan,
  scaffold,
  readReceipt,
  instructionFor,
  compareServer,
  compareBatch,
  handoff,
} from './blueprint.mjs';
import { defaults, estimate } from './core.mjs';
const project = {
  ...samplePlan,
  name: '展会询盘分流',
  goal: '按产品和城市分流',
  input: '询盘记录',
  output: '分派草稿',
  check: '缺少城市转人工',
};
const steps = scaffold(project);
test('custom projects carry the specified input and output into the handoff', () => {
  const s = instructionFor(project, steps, '123');
  assert.ok(s.includes(project.check));
  assert.ok(s.includes('123'));
  assert.equal(steps[0].output, project.input);
  assert.equal(steps.at(-1).output, project.output);
  assert.throws(() => validate(project, steps.slice(0, -1)), /人工复核/);
  assert.throws(() => validate({ ...project, input: '' }, steps), /补全/);
});
test('step handoff supports rework and refuses to advance past delivery', () => {
  let state = handoff(steps, { at: 0, log: [] }, 'next');
  assert.throws(() => handoff(steps, state, 'back', '  '));
  state = handoff(steps, state, 'back', '缺失');
  assert.equal(state.at, 0);
  for (const s of steps) state = handoff(steps, state, 'next');
  assert.throws(() => handoff(steps, state, 'next'));
  assert.match(state.log.at(-1), /分派草稿/);
});
test('receipt rejects stale, malformed and duplicated steps and automatic sign-off', () => {
  const items = steps.map((s, i) => ({
    id: i + 1,
    status: i === 4 ? '待复核' : '模拟',
    evidence: '虚构材料',
  }));
  const check = (s, b = '123') => readReceipt(JSON.stringify({ batch: b, steps: s }), '123', steps);
  assert.equal(check(items.slice().reverse())[4].status, '待复核');
  assert.throws(() => check(items, '124'));
  assert.throws(() => check(items.slice(1)));
  assert.throws(() => check([items[0], ...items.slice(0, 4)]));
  assert.throws(() => check([...items.slice(0, -1), { ...items[4], status: '已执行' }]), /人工/);
});
test('time ratio does not equal accepted throughput', () => {
  const x = compareBatch({ n: 10, ok: 9, base: 60, run: 30 });
  assert.deepEqual(x, { speed: 2, rate: 90, throughput: 1080 });
  for (const run of [0, NaN, -1, Infinity])
    assert.throws(() => compareBatch({ n: 1, ok: 1, base: 1, run }));
  assert.throws(() => compareBatch({ n: 1, ok: 2, base: 1, run: 2 }));
});
test('positive overall ROI can coexist with no return from replacing inference', () => {
  const a = defaults(),
    c = estimate(a);
  assert.ok(c.net > 0);
  assert.equal(compareServer(a, c, NaN), null);
  const x = compareServer(a, c, 0);
  assert.equal(x.months, null);
  assert.ok(x.saving < 0);
  assert.equal(x.recurring, a.upkeep + c.power);
  assert.ok(Math.abs(compareServer(a, c, x.threshold).delta24) < 1e-6);
});
test('a change in labor costs leaves incremental hardware payback unchanged', () => {
  const a = defaults(),
    b = { ...a, wage: 0, license: 1200 };
  assert.deepEqual(compareServer(a, estimate(a), 3000), compareServer(b, estimate(b), 3000));
});
