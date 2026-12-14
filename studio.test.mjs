import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  recipes,
  types,
  interpret,
  check_flow,
  plan_clip,
  plan_posts,
  review_stock,
  task,
  skill,
} from './scenarios.mjs';
import { projectKit, assets } from './kit.mjs';
test('each preset resolves to its own workbench, skill and expert', () => {
  assert.equal(recipes.length, 12);
  recipes.forEach(([type, , text], i) => {
    const p = interpret(text, i);
    assert.equal(p.type, type);
    assert.equal(p.index, i);
    assert.equal(task(p).includes(text), false);
    assert.ok(task(p, true).includes(text));
    assert.ok(skill(type).includes(types[type].tool));
  });
});
test('honor duration, aspect, target days and custom workflow', () => {
  const p = interpret('公司宣传片剪成 5 秒横屏，静音');
  assert.equal(p.seconds, 5);
  assert.equal(p.mute, true);
  assert.equal(p.ratio, '16:9');
  assert.equal(interpret('近 7 天销量，备货 14 天').days, 14);
  assert.deepEqual(interpret('定制，申请 → 通过 → 归档').steps, ['申请', '通过', '归档']);
  assert.equal(interpret('特殊场景').type, 'flow');
  assert.throws(() => interpret('电商目标 91 天'));
});
const clip = { start: 1, end: 4, duration: 12, ratio: '9:16', mute: false };
const posts = { topic: '春季活动', date: '2026-12-31' };
const stock = { rows: [['T', 70, 25, 5]], days: 7 };
const flow = { steps: ['提交', '审核', '结束'], stage: 0, action: 'next', reason: '' };
test('clip bounds and output', () => {
  assert.equal(plan_clip(clip).width, 540);
  for (const v of [{ end: 13 }, { start: 5 }, { duration: NaN }, { start: -1 }, { ratio: '4:3' }])
    assert.throws(() => plan_clip({ ...clip, ...v }));
});
test('schedule over year boundary and invalid day', () => {
  assert.equal(plan_posts(posts)[1].date, '2027-01-01');
  assert.throws(() => plan_posts({ ...posts, date: '2026-02-29' }));
});
test('never merge duplicated SKUs or reorder below zero', () => {
  assert.equal(review_stock(stock)[0].qty, 40);
  assert.equal(review_stock({ ...stock, days: 1 })[0].qty, 0);
  assert.throws(() => review_stock({ ...stock, rows: [...stock.rows, ['t', 4, 3, 2]] }));
  assert.throws(() => review_stock({ ...stock, rows: [['test', -1, 2, 0]] }));
});
test('require return reason, lock completed ticket', () => {
  assert.equal(check_flow(flow).stage, 1);
  assert.throws(() => check_flow({ ...flow, stage: 1, action: 'back' }));
  assert.equal(check_flow({ ...flow, stage: 1, action: 'back', reason: '缺货' }).stage, 0);
  assert.throws(() => check_flow({ ...flow, stage: 2 }));
});
test('stdio MCP can initialize, enumerate and invoke all four tools', () => {
  const actions = { plan_clip: clip, review_stock: stock, plan_posts: posts, check_flow: flow };
  const requests = [
    { method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { method: 'notifications/initialized' },
    { method: 'tools/list' },
    ...Object.entries(actions).map(([name, args]) => ({
      method: 'tools/call',
      params: { name, arguments: args },
    })),
    { method: 'tools/call', params: { name: 'missing' } },
  ];
  const run = spawnSync(process.execPath, ['connector.mjs'], {
    input:
      requests
        .map((r, i) => JSON.stringify({ jsonrpc: '2.0', ...r, id: i === 1 ? undefined : i }))
        .join('\n') + '\n',
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  const reply = run.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(reply[1].result.tools.length, 4);
  const out = reply.slice(2, 6).map((r) => JSON.parse(r.result.content[0].text));
  assert.deepEqual(out, [plan_clip(clip), review_stock(stock), plan_posts(posts), check_flow(flow)]);
  assert.equal(reply.at(-1).error.code, -32602);
});
test('four project kits have executable sources, skill archive and role', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poc-test-'));
  try {
    for (const index of [0, 3, 6, 9]) {
      const p = interpret(recipes[index][2], index);
      const bundle = await projectKit(p, readFile);
      const path = join(dir, 'demo.zip');
      await writeFile(path, new Uint8Array(await bundle.arrayBuffer()));
      const raw = await bundle.text();
      for (const key of [...assets, 'expert.md', 'HOWTO.md', 'task.md', 'project.json', 'SKILL.md'])
        assert.ok(raw.includes(key));
      const check = spawnSync('unzip', ['-t', path]);
      if (!check.error) assert.equal(check.status, 0);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
