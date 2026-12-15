import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, parameter, scope, sheet, example } from './intake.mjs';
import { interpret, recipes, task } from './scenarios.mjs';
import { projectKit } from './kit.mjs';

test('keep all built-in recipes directly runnable', () => {
  for (const [i, r] of recipes.entries()) {
    const p = interpret(r[2], i);
    assert.equal(p.type, r[0]);
    assert.equal(p.index, i);
    if (p.type === 'video') assert.equal(p.seconds, r[4]);
    if (p.type === 'shop') assert.equal(p.days, r[4]);
  }
});
test('source duration and orientation do not overwrite target', () => {
  const p = interpret('从 60 秒原片剪出 8 秒竖屏短片');
  assert.equal(p.seconds, 8);
  assert.deepEqual(parameter(example, 'video').source, [60]);
  const q = interpret('把 90 秒的素材从横屏剪成 15 秒的竖屏视频');
  assert.equal(q.seconds, 15);
  assert.equal(q.ratio, '9:16');
});
test('conflicting targets require a valid override', () => {
  const text = '剪视频，成片 8 秒或 12 秒';
  assert.throws(() => interpret(text), /候选值/);
  assert.equal(interpret(text, 0, { amount: 10 }).seconds, 10);
  for (const amount of [0, NaN, 61])
    assert.throws(() => interpret(text, 0, { amount }), /成片时长/);
});
test('mixed requests hold for a decision, isolate the selected task', () => {
  assert.throws(() => interpret('剪视频，再做公众号排期'), /多个场景/);
  assert.throws(() => interpret(example, 0, { kind: 'shop' }), /重新选择/);
  const p = interpret(example, 7, { kind: 'video', amount: 6 });
  assert.equal(p.seconds, 6);
  assert.deepEqual(scope(p).rest, ['自媒体运营']);
  assert.match(task(p, true), /本轮只验证视频剪辑/);
  assert.match(task(p, true), /6秒/);
  const m = interpret(example, 7, { kind: 'media' });
  assert.deepEqual(scope(m).rest, ['视频剪辑']);
  assert.match(task(m, true), /本轮只验证自媒体运营/);
});
test('explicit pipeline wins over incidental keywords', () => {
  const q = interpret('库存登记 → 采购审批 → 到货确认');
  assert.equal(q.type, 'flow');
  assert.equal(q.steps.length, 3);
});
test('no cues can be resolved manually', () => {
  assert.deepEqual(diagnose('帮我处理一下'), []);
  assert.equal(interpret('帮我处理一下', 0, { kind: 'shop' }).type, 'shop');
  assert.throws(() => interpret(' ', 0, { kind: 'video' }));
});
test('distinguish historical sales window from planned coverage', () => {
  assert.equal(interpret('看近 7 天销量，覆盖 10 天').days, 10);
  assert.equal(interpret('看近 7 天销量', 7).days, 14);
  assert.throws(() => interpret('按近 30 天销量补货，覆盖 10 天', 7, { amount: 10 }), /连续 7 天/);
  assert.throws(() => interpret('库存覆盖 1.5 天'), /整数/);
});
test('standalone scope note omits source brief even for custom flows', () => {
  const p = interpret('内部资料XYZ → 业务审批 → 完成');
  assert.doesNotMatch(sheet(p), /XYZ/);
  assert.match(sheet(p), /3 个环节/);
  assert.match(sheet(p), /验收结果待确认/);
});
test('project zip preserves confirmed branch and edited length', async () => {
  const p = interpret(example, 7, { kind: 'video', amount: 6 });
  const packed = await (await projectKit(p, async () => new Uint8Array())).text();
  const match = packed.match(/project\.json(\{[^}]+\})/);
  const config = JSON.parse(match[1]);
  const restored = interpret(config.brief, config.index, {
    kind: config.kind,
    amount: config.seconds,
  });
  assert.deepEqual(restored, p);
  assert.ok(packed.includes(sheet(p)));
  for (const name of ['scope.md', 'intake.mjs', 'diagnosis.mjs']) assert.ok(packed.includes(name));
});
test('confirmed media topic only travels with explicit inclusion', () => {
  const topic = '内部试用主题';
  const p = interpret(example, 7, { kind: 'media', topic });
  assert.equal(p.topic, topic);
  assert.ok(!task(p).includes(topic));
  assert.ok(task(p, true).includes(topic));
  assert.ok(!sheet(p).includes(topic));
  assert.throws(() => interpret(example, 7, { kind: 'media', topic: ' ' }), /选题/);
});
test('read common Chinese durations in context', () => {
  assert.equal(interpret('从六十秒原片剪出八秒短片').seconds, 8);
  assert.equal(interpret('按近七天销量补货，目标覆盖十四天').days, 14);
  assert.throws(() => interpret('按近三十天销量备货两天'), /连续 7 天/);
});
