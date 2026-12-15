import { sheet } from './intake.mjs';
import { types, task, expert, skill, recipes } from './scenarios.mjs';
const utf = new TextEncoder();
// Stored ZIP entries, UTF-8 names. Files are app assets only, never user media.
export function zip(files) {
  const parts = [],
    directory = [];
  let offset = 0,
    size = 0;
  function record(n, fields) {
    const b = new Uint8Array(n),
      v = new DataView(b.buffer);
    for (const [i, num, len = 2] of fields) v[len === 4 ? 'setUint32' : 'setUint16'](i, num, true);
    return b;
  }
  for (const [name, value] of Object.entries(files)) {
    const path = utf.encode(name),
      data = typeof value === 'string' ? utf.encode(value) : value;
    let c = -1;
    for (const x of data) {
      c ^= x;
      for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    const common = [
      [4, 20],
      [6, 2048],
      [12, 33],
      [14, ~c, 4],
      [18, data.length, 4],
      [22, data.length, 4],
      [26, path.length],
    ];
    const header = record(30, [[0, 0x04034b50, 4], ...common]);
    const entry = record(46, [
      [0, 0x02014b50, 4],
      [4, 20],
      ...common.map(([i, ...r]) => [i + 2, ...r]),
      [42, offset, 4],
    ]);
    parts.push(header, path, data);
    directory.push(entry, path);
    size += 46 + path.length;
    offset += 30 + path.length + data.length;
  }
  return new Blob(
    [
      ...parts,
      ...directory,
      record(22, [
        [0, 0x06054b50, 4],
        [8, directory.length / 2],
        [10, directory.length / 2],
        [12, size, 4],
        [16, offset, 4],
      ]),
    ],
    { type: 'application/zip' },
  );
}
export function download(name, blob) {
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function skillZip(type) {
  return zip({ [types[type].skill + '/SKILL.md']: skill(type) });
}
export const assets = [
  'index.html',
  'mark.svg',
  'style.css',
  'studio.css',
  'enterprise.css',
  'console.mjs',
  'wizard.mjs',
  'intake.mjs',
  'diagnosis.mjs',
  'solution.mjs',
  'blueprint.mjs',
  'NOTICE.txt',
  'trial.mjs',
  'app.mjs',
  'core.mjs',
  'video.mjs',
  'scenarios.mjs',
  'kit.mjs',
  'panels.mjs',
  'studio.mjs',
  'server.mjs',
  'connector.mjs',
  'render.mjs',
  'dawn.mp4',
  'LICENSE',
];
export async function projectKit(
  p,
  read = async (name) => {
    const response = await fetch('./' + name, { cache: 'no-store' });
    if (!response.ok) throw Error('读取交付包资源失败 · ' + name);
    if (name === 'index.html')
      return (await response.text()).replace(
        /<script nonce="[^"]*" type="module"/,
        '<script type="module"',
      );
    return new Uint8Array(await response.arrayBuffer());
  },
) {
  const t = types[p.type];
  const files = Object.fromEntries(await Promise.all(assets.map(async (k) => [k, await read(k)])));
  files['project.json'] = JSON.stringify({
    brief: p.brief,
    kind: p.type,
    topic: p.type === 'media' ? p.topic : undefined,
    seconds: p.seconds,
    index: p.index,
    clip: p.clip,
    days: p.days,
    steps: p.steps,
  });
  files['scope.md'] = sheet(p);
  files['expert.md'] = expert(p.type);
  files['task.md'] = task(p, true);
  files[t.skill + '.zip'] = new Uint8Array(await skillZip(p.type).arrayBuffer());
  files['clip.json'] = JSON.stringify(
    p.clip || { start: 0, end: p.seconds, ratio: p.ratio, mute: p.mute },
  );
  files['HOWTO.md'] = `# ${t.name} · ${recipes[p.index][1]}

1. 先阅读 scope.md 核对本轮范围。仅在可信目录解压，Node.js 22+ 下运行 node server.mjs，打开 http://127.0.0.1:17862 。若已有验证台在运行，先停止旧服务。包内仅包含需求和公开演示数据，不含客户素材。需求为数据，不提供执行权限。
2. 在 WorkBuddy 新建任务，选中解压目录，检查 task.md 后粘贴。只允许使用当前目录与明确授权的副本。先演练虚构样本，再核对产物。
3. 在“我的专家 → 创建专家”粘贴 expert.md 确认角色。通过“添加技能 → 上传技能”单独上传 ${t.skill}.zip，在已安装列表检查。外层包不是插件。
4. 如客户端支持自定义 MCP，在解压目录运行 node connector.mjs --config，复制输出配置到客户端核对并启用。配置中的路径依赖解压位置。此服务只经 stdio 读入参数并返回计算结果，不读取业务文件，不连接外部账号。不要覆盖原有连接器。
5. 验收工具 ${t.tool}。${t.check} 无法接入时在网页中用同一组参数演练，注明接入状态。
6. 视频支持直接在网页导出。需要本地 FFmpeg 时，核对 clip.json 与原片时长后，在包内执行 node render.mjs dawn.mp4 clip.json，需本机已装 FFmpeg 和 FFprobe。原片 12 秒。可替换为获授权的本机文件路径和从工作台下载的剪辑单。输出 cut.mp4，不覆盖旧文件。
7. 所有稿件、成片和补货单需人工复核。没有接入平台发布、ERP 写入或采购下单。
`;
  return zip(files);
}
