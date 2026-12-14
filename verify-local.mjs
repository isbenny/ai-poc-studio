import { gold } from './fixture.mjs';
import { scenes } from './core.mjs';
const origin = 'http://127.0.0.1:17862';
const model = process.argv[2] || 'qwen3:4b';
let same = 0,
  ok = 0;
for (const [scene, { samples }] of Object.entries(scenes))
  for (const [row, text] of samples.entries()) {
    const start = performance.now();
    const resp = await fetch(origin + '/api/run', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, scene, text }),
    });
    const { values, rejected } = await resp.json();
    if (!resp.ok) throw Error('HTTP ' + resp.status);
    ok++;
    const matches = values.filter((v, i) => v === gold[scene][row][i]).length;
    same += matches;
    console.log(scene, Math.round(performance.now() - start) + 'ms', values, rejected, matches);
  }
console.log({ model, ok, same, total: ok * 3 });
