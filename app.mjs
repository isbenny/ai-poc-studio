import { solution, exportReport } from './solution.mjs';
import { compareServer } from './blueprint.mjs';
import { decorate } from './console.mjs';
decorate(document);
import { mount } from './studio.mjs';
import {
  scenes,
  baseline,
  inputs,
  readBuddy,
  instruction,
  toCSV,
  assumptions,
  defaults,
  estimate,
} from './core.mjs';
const $ = (id) => document.getElementById(id);
const icons = {
  display: 'M3 4H21V17H3Z M12 17V21 M8 21H16',
  layers: 'M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17',
  calc: 'M5 2H19Q21 2 21 4V20Q21 22 19 22H5Q3 22 3 20V4Q3 2 5 2Z M3 9H21 M7 13H11 M9 11V15 M14 13H18 M7 18H11 M14 17H18 M14 19H18',
  doc: 'M5 2H15L20 7V22H5Z M14 2V8H20 M8 12H16 M8 16H14',
  result: 'M5 3H21V18H5Z M2 6V21H17 M8 7H18 M8 11H16 M8 15H12',
  down: 'M12 3V15 M6 9 12 15 18 9 M3 14V20H21V14',
  edit: 'M4 16 17 3Q18 2 19 3L21 5Q22 6 21 7L8 20 3 21Z M15 5 19 9',
  trend: 'M2 19 10 11 14 15 22 5 M15 5H22V12',
  chip: 'M5 5H19V19H5Z M9 2V5 M15 2V5 M9 19V22 M15 19V22 M2 9H5 M2 15H5 M19 9H22 M19 15H22',
  play: 'M6 3 20 12 6 21Z',
  git: 'M9 22V18C6 19 5 18 4 16M15 22V18Q15 16 14 16C21 15 22 9 19 6L19 2 15 4Q12 3 9 4L5 2V6C2 9 3 15 10 16Q9 17 9 18',
};
const icon = (k) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg>';
document
  .querySelectorAll('[data-i]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.i)));
const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const fmt = (n, d = 1) => n.toLocaleString('zh-CN', { maximumFractionDigits: d });
const money = (v) => '¥' + fmt(v, 2);
const id = (i) => String(i + 1).padStart(2, '0');
const local = location.origin === 'http://127.0.0.1:17862';
let scene = 'sales',
  source = 'sample',
  rows = [],
  results = [],
  engine = '',
  elapsed = '',
  running = false,
  abort,
  epoch = 0,
  timer,
  finance,
  costError = '',
  costSource = '示例参数',
  derived = false;
const status = ['待复核', '通过', '需返工', '不可用'];
const reviewed = () => results.filter((r) => r.review).length;
const passed = () => results.filter((r) => r.review === 1).length;
function notify(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('toast').hidden = true), 4000);
}
function dialog(title, html) {
  $('dialogTitle').textContent = title;
  $('body').innerHTML = html;
  $('modal').showModal();
}
$('close').onclick = () => $('modal').close();
$('modal').onclose = () => $('body').replaceChildren();
$('privacy').onclick = () =>
  dialog(
    '数据与引擎',
    '<p>规则基线仅在浏览器内运行，不调用大模型。页面不保存样本，刷新后清空。请先脱敏，避免上传原件。</p><p>本机版需要 Node.js 22 或更新版本。解压后执行 node server.mjs，打开 http://127.0.0.1:17862。仅在主动调用时，需求、选题或汇总指标、字段评测样本才会提交到本机 Ollama。视频渲染在本地进行。使用受信任的离线模型。</p><p>WorkBuddy 默认只接收任务说明和场景参数，可选附上已脱敏需求。场景包包含需求原文，不包含客户视频和业务表。请先确认客户授权和所用模型的数据边界，再手工交付脱敏样本。CSV 含提取字段，请妥善保管。客户方案会包含业务描述、编排和现场结论，不含试跑样本与回执原文，请先脱敏。</p>',
  );
function save(name, rows) {
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function detach() {
  if (derived) {
    $('fallback').value = defaults().fallback;
    derived = false;
    invalidateCosts();
    costSource = '自定义参数 · 回退率已重置';
    calculate();
  }
}
function invalidate() {
  epoch++;
  abort?.abort();
  running = false;
  results = [];
  elapsed = '';
  engine = '';
  detach();
  $('hint').textContent = '';
  renderTable();
  button();
}
function button() {
  $('run').innerHTML = running
    ? '停止'
    : icon('play') + ($('engine').value === 'wb' ? '连接 WorkBuddy' : '运行验证');
}
function setSource(next) {
  invalidate();
  source = next;
  rows = [];
  for (const k of ['sample', 'paste', 'import']) $(k).classList.toggle('on', k === source);
  $('editor').hidden = source !== 'paste';
  $('uploader').hidden = source !== 'import';
  $('file').value = '';
  if (source === 'sample') rows = [...scenes[scene].samples];
  if (source === 'paste') {
    edit();
    $('raw').focus();
  }
  renderLines();
}
function renderLines() {
  $('lines').hidden = source === 'paste' || !rows.length;
  $('count').textContent = rows.length + ' 条';
  $('lines').innerHTML = rows
    .map((v, i) => '<div class="line"><span>' + id(i) + '</span>' + esc(v) + '</div>')
    .join('');
}
function edit() {
  invalidate();
  rows = [];
  if ($('raw').value.trim())
    try {
      rows = inputs($('raw').value);
    } catch (e) {
      $('hint').textContent = e.message;
    }
  renderLines();
}
$('raw').oninput = edit;
for (const k of ['sample', 'paste', 'import'])
  $(k).onclick = () => {
    if (k !== source || k === 'import') setSource(k);
  };
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  invalidate();
  const batch = epoch;
  rows = [];
  renderLines();
  try {
    if (file.size > 262144 || !/\.(txt|md|csv)$/i.test(file.name))
      throw Error('请检查文件大小和格式');
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (batch !== epoch) return;
    rows = inputs(raw, /\.csv$/i.test(file.name));
    $('uploader').hidden = true;
    renderLines();
    $('hint').innerHTML = '<button class="plain link" id="again">重新导入</button>';
    $('again').onclick = () => setSource('import');
  } catch (e) {
    if (batch === epoch)
      $('hint').textContent = e instanceof TypeError ? '请先另存为 UTF-8 文件' : e.message;
  }
};
$('template').onclick = () =>
  save('samples.csv', [['原文'], ...scenes[scene].samples.map((t) => [t])]);
Object.entries(scenes).forEach(([k, s]) => $('scene').add(new Option(s.title, k)));
$('scene').onchange = () => {
  scene = $('scene').value;
  invalidate();
  if (source === 'sample') {
    setSource('sample');
    if ($('engine').value === 'rule') run();
  }
};
$('engine').onchange = () => {
  invalidate();
  $('hint').textContent =
    $('engine').value === 'wb'
      ? '仅传递任务说明，手动粘贴脱敏资料及结果。'
      : $('engine').value === 'rule'
        ? '无需模型，仅做格式与规则检查。'
        : '将逐条调用本机 Ollama，请确认样本已脱敏。';
};
if (local) {
  $('download').textContent = '本机版 · 检查模型';
  $('download').href = '#lab';
  const load = async () => {
    try {
      const { models } = await (await fetch('/api/models')).json();
      for (const m of models)
        if (!Array.from($('engine').options).some((o) => o.value === m))
          $('engine').add(new Option('Ollama · ' + m, m));
      if (models.length)
        return (
          location.hash === '#lab' &&
          notify('已发现 ' + models.length + ' 个模型，可在规则基线下拉框中选择')
        );
    } catch {}
    notify('未找到本机模型，请启动 Ollama 并加载模型');
  };
  $('download').onclick = (e) => {
    e.preventDefault();
    load();
  };
  load();
}
function workbuddy() {
  const prompt =
    '等待我提供编号从 1 开始的脱敏样本。不要自行读文件、联网或执行其他任务。逐条处理，保持顺序。' +
    instruction(scene) +
    ' 每条另加数字 id，从 1 连续递增，最终只返回 JSON 数组。';
  dialog(
    'WorkBuddy 协作',
    '<p>1. 打开任务或复制指令。链接只包含场景指令，不传样本。</p><div class="row"><a class="button primary" id="openWB">打开 WorkBuddy</a><button id="copy">复制指令</button></div><p>2. 核对模型与授权后，将本批脱敏样本粘贴到任务中。</p><button id="copies">复制 ' +
      rows.length +
      ' 条原文（请先脱敏）</button><p>3. 将返回的 JSON 数组粘贴到下方，对照原文检查。</p><textarea autocomplete="off" aria-label="WorkBuddy 返回值" id="answer"></textarea><p id="wbError" role="status"></p><button class="primary" id="read">导入复核</button>',
  );
  $('openWB').href = 'workbuddy://task?action=start&prompt=' + encodeURIComponent(prompt);
  const copy = async (b, text) => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = '已复制';
    } catch {
      $('wbError').textContent = text;
    }
  };
  $('copy').onclick = (e) => copy(e.currentTarget, prompt);
  $('copies').onclick = (e) =>
    copy(e.currentTarget, JSON.stringify(rows.map((text, i) => ({ id: i + 1, text }))));
  $('read').onclick = () => {
    try {
      const checked = readBuddy($('answer').value, scene, rows);
      invalidate();
      engine = 'WorkBuddy · 手动导入';
      results = checked.map((r) => ({ ...r, review: 0 }));
      $('modal').close();
      renderTable();
    } catch (e) {
      $('wbError').textContent = e instanceof SyntaxError ? '请粘贴完整的 JSON 数组' : e.message;
    }
  };
}
async function run() {
  if (running) {
    invalidate();
    notify('已停止，本轮结果已清除');
    return;
  }
  if (!rows.length) return notify('请先准备有效样本');
  const model = $('engine').value;
  if (model === 'wb') return workbuddy();
  invalidate();
  const batch = epoch,
    start = performance.now(),
    out = [];
  running = true;
  button();
  abort = new AbortController();
  try {
    for (const text of rows) {
      if (model === 'rule') out.push({ values: baseline(scene, text), rejected: [], review: 0 });
      else {
        $('hint').textContent =
          '本机推理中 · ' + (out.length + 1) + ' / ' + rows.length + '，首次加载可能较慢';
        const resp = await fetch('/api/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abort.signal,
          body: JSON.stringify({ scene, text, model }),
        });
        if (!resp.ok)
          throw Error(
            resp.status === 429
              ? '本机正在处理任务，请稍后再试'
              : '模型未完成，请检查 Ollama 和模型对结构化输出的支持',
          );
        out.push({ ...(await resp.json()), review: 0 });
        if (batch !== epoch) return;
      }
    }
    engine = model === 'rule' ? '规则基线 · 未调用大模型' : 'Ollama · ' + model;
    elapsed = model === 'rule' ? '' : fmt((performance.now() - start) / 1000, 2) + ' 秒';
    results = out;
    $('hint').textContent = '';
    renderTable();
    if (location.hash === '#report') report();
    $('table').animate?.([{ opacity: 0.38 }, { opacity: 1 }], { duration: 300 });
  } catch (e) {
    if (batch === epoch) $('hint').textContent = e.message + '。本批未计入报告。';
  } finally {
    if (batch === epoch) {
      running = false;
      button();
    }
  }
}
$('run').onclick = () => {
  if (!running && reviewed() && !confirm('重新运行会清除本批复核记录，继续吗？')) return;
  run();
};
function renderTable() {
  $('stat').textContent = results.length
    ? '已复核 ' + reviewed() + '/' + results.length + ' · 通过 ' + passed()
    : '尚未验证';
  $('export').disabled = !results.length;
  $('engineNote').textContent = results.length
    ? [engine, elapsed, '点击编号查看原文与规则对照。核对字段归属后再判定通过。']
        .filter(Boolean)
        .join(' · ')
    : '';
  const head = ['编号', ...scenes[scene].fields, '人工复核'];
  $('table').innerHTML = !results.length
    ? '<p>选择引擎并运行验证后，在这里逐条核对输出。</p>'
    : '<table><thead><tr>' +
      head.map((h) => '<th>' + h + '</th>').join('') +
      '</tr></thead><tbody>' +
      results
        .map(
          (r, i) =>
            '<tr><td><button class="plain" data-row="' +
            i +
            '">' +
            id(i) +
            '</button></td>' +
            r.values
              .map(
                (v, j) =>
                  '<td>' +
                  (esc(v) ||
                    '<span class="warn">' +
                      (r.rejected.includes(head[j + 1]) ? '无原文依据' : '待确认') +
                      '</span>') +
                  '</td>',
              )
              .join('') +
            '<td><select class="' +
            (r.review ? 'done' : '') +
            '" aria-label="复核 ' +
            id(i) +
            '" data-review="' +
            i +
            '">' +
            status
              .map(
                (k, j) => '<option ' + (j === r.review ? 'selected' : '') + '>' + k + '</option>',
              )
              .join('') +
            '</select></td></tr>',
        )
        .join('') +
      '</tbody></table>';
}
$('table').onchange = (e) => {
  const idx = e.target.dataset.review;
  if (idx === undefined) return;
  results[idx].review = e.target.selectedIndex;
  detach();
  renderTable();
};
$('table').onclick = (e) => {
  const idx = e.target.dataset.row;
  if (idx === undefined) return;
  const rule = baseline(scene, rows[idx]);
  dialog(
    '样本 ' + id(+idx) + ' · 原文核对',
    '<p>' +
      esc(rows[idx]) +
      '</p><h3>字段对照</h3>' +
      scenes[scene].fields
        .map(
          (k, j) =>
            '<p><b>' +
            k +
            '</b>　' +
            esc(results[idx].values[j] || '待确认') +
            '<br>规则基线　' +
            esc(rule[j] || '待确认') +
            '</p>',
        )
        .join('') +
      '<small>原文出现过的内容也可能属于其他对象。多笔业务、否定、缺项和时间归属需人工核对。</small>',
  );
};
$('export').onclick = () =>
  save('poc-results.csv', [
    ['编号', '引擎', ...scenes[scene].fields, '无依据字段', '人工复核'],
    ...results.map((r, i) => [id(i), engine, ...r.values, r.rejected.join('、'), status[r.review]]),
  ]);
const pair = (l, r) => '<div class="pair"><span>' + esc(l) + '</span><b>' + esc(r) + '</b></div>';
const pay = (c) =>
  c.payback === null
    ? '无法回本'
    : c.payback === 0
      ? '无前期投入'
      : c.payback > 999
        ? '>999 个月'
        : fmt(Math.ceil(c.payback * 10) / 10) + ' 个月';
function graph(c) {
  const a = -c.initial,
    b = c.total,
    lo = Math.min(a, b, 0),
    hi = !a && !b ? 1 : Math.max(a, b, 0);
  const y = (v) => 12 + ((hi - v) / (hi - lo || 1)) * 116;
  const label = (v) => (Math.abs(v) >= 10000 ? fmt(v / 10000, 2) + '万' : fmt(v, 1));
  const ticks = [0, 6, 12, 18, 24];
  return (
    '<svg class="graph" viewBox="0 0 412 160" role="img" aria-label="24个月累计净收益，从' +
    money(a) +
    '到' +
    money(b) +
    '"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#655bea" stop-opacity=".34"/><stop offset="1" stop-color="#655bea" stop-opacity=".02"/></linearGradient></defs>' +
    ticks
      .map((m, i) => {
        const x = 78 + 78 * i,
          yy = 12 + 29 * i;
        return (
          '<path d="M' +
          x +
          ' 12V128 M78 ' +
          yy +
          'H390" stroke="#dce3ef" stroke-dasharray="3 3"/><text x="' +
          x +
          '" y="151" text-anchor="middle">' +
          m +
          '月</text><text x="70" y="' +
          (yy + 4) +
          '" text-anchor="end">' +
          label(hi - ((hi - lo) * i) / 4) +
          '</text>'
        );
      })
      .join('') +
    '<path d="M78 ' +
    y(0) +
    'H390" stroke="#9ea9be"/><path d="M78 128V' +
    y(a) +
    'L390 ' +
    y(b) +
    'V128Z" fill="url(#shade)"/><path class="curve" pathLength="1" d="M78 ' +
    y(a) +
    'L390 ' +
    y(b) +
    '" stroke="#5648da" stroke-width="2.25"/><circle cx="390" cy="' +
    y(b) +
    '" r="6" fill="#5648da" stroke="white" stroke-width="2"/></svg>'
  );
}
const keys = Object.keys(assumptions);
$('params').innerHTML = [
  ['人工与业务量', 0, 6],
  ['硬件与服务', 6, 10],
  ['用电', 10, 15],
]
  .map(
    ([title, start, end]) =>
      '<h3>' +
      title +
      '</h3><div class="fields">' +
      keys
        .slice(start, end)
        .map(
          (k) =>
            '<label>' +
            assumptions[k][0] +
            '<input type="number" min="0" max="' +
            assumptions[k][2] +
            '" step="any" id="' +
            k +
            '" value="' +
            defaults()[k] +
            '"></label>',
        )
        .join('') +
      '</div>',
  )
  .join('');
const values = () => Object.fromEntries(keys.map((k) => [k, $(k).valueAsNumber]));
function breakdown(c) {
  return (
    pair('前期投入', money(c.initial)) +
    pair('每月用电', fmt(c.kwh, 2) + ' kWh · ' + money(c.power)) +
    pair('每月运行费（含电费）', money(c.monthly)) +
    pair('月工时变化', fmt(c.before) + ' → ' + fmt(c.after) + ' 小时') +
    pair('每月可兑现人工价值', money(c.value)) +
    pair('每月净收益', money(c.net)) +
    pair('预计回本', pay(c)) +
    pair('两年非人工总投入', money(c.tco)) +
    pair('两年累计净收益', money(c.total))
  );
}
function hardware() {
  const fee = $('cloudFee').valueAsNumber;
  const c = finance && compareServer(values(), finance, fee);
  if (!c) return '<p>待确认。请填写可被替代的月度推理费用并核实测算参数。</p>';
  return (
    '<div class="fields">' +
    pair('可停用的现有费用 / 月', money(fee)) +
    pair('本地电费与维护 / 月', money(c.recurring)) +
    pair('每月增量净节省', money(c.saving)) +
    pair('硬件与部署回本', pay({ payback: c.months })) +
    pair('两年累计差额', money(c.delta24)) +
    pair('两年回本所需替代额 / 月', money(c.threshold)) +
    '</div><p>仅比较同等任务量、质量和人力下的推理替代。两端共同费用抵消，新增成本须另计。与整套方案回报分开看，不能相加。</p>'
  );
}
function invalidateCosts() {
  $('costReady').checked = false;
}
$('cost').addEventListener('input', (e) => {
  if (e.target.id !== 'costReady') invalidateCosts();
});
$('cloudFee').oninput = calculate;
function calculate() {
  try {
    finance = estimate(values());
    costError = '';
  } catch (e) {
    finance = null;
    invalidateCosts();
    $('serverDelta').textContent = '请先修正测算参数。';
    costError = e.message;
    $('chart').textContent = $('balance').textContent = costError;
    return;
  }
  $('serverDelta').innerHTML = hardware();
  const c = finance;
  $('chart').innerHTML =
    '<div><div class="money"><span>¥ </span>' +
    fmt(c.net, 2) +
    '</div><small>预计每月净收益 · ' +
    costSource +
    '</small></div>' +
    graph(c) +
    '<div class="metrics"><div>预计回本<b>' +
    pay(c) +
    '</b></div><div>' +
    (c.saved < 0 ? '每月增加' : '每月节省') +
    '<b>' +
    fmt(Math.abs(c.saved)) +
    ' 小时</b></div></div>';
  $('chart')
    .querySelector('svg')
    .insertAdjacentHTML('beforebegin', '<small>累计净收益（元）</small>');
  $('balance').innerHTML =
    breakdown(c) +
    '<p>每条都需复核。返工和不可用的记录另计一次完整人工处理。节省工时按兑现比例折算，新增工时全额计费。</p><p>每月净收益扣除电费、维护和订阅。回本按固定月收益算，未计税费、融资和残值。工时兑现设为 0 可查看没有现金节省的情形。</p>';
}
$('params').oninput = (e) => {
  if (e.target.id === 'fallback') derived = false;
  costSource = derived ? '含本批回退率' : '自定义参数';
  calculate();
};
$('restore').onclick = () => {
  invalidateCosts();
  $('cloudFee').value = '';
  for (const k of keys) $(k).value = defaults()[k];
  $('device').selectedIndex = 0;
  costSource = '示例参数';
  derived = false;
  calculate();
};
$('useRate').onclick = () => {
  if (!results.length || reviewed() !== results.length) return notify('请先逐条完成复核');
  $('fallback').value = +(100 * (1 - passed() / results.length)).toFixed(2);
  derived = true;
  invalidateCosts();
  costSource = '含本批回退率';
  calculate();
  notify('已采用本批非通过比例，其他参数保持不变');
};
const studio = mount({
  esc,
  notify,
  dialog,
  save,
  local,
  refresh: () => {
    if (location.hash === '#report') report();
  },
});
const plan = solution({
  local,
  notify,
  dialog,
  esc,
  resetCost: invalidateCosts,
  refresh: () => {
    if (location.hash === '#report') report();
  },
});
$('saveReport').onclick = exportReport;
function report() {
  const isPlan = $('reportMode').value === 'solution';
  $('reportTitle').textContent = isPlan ? '客户方案与验证报告' : 'AI 场景验证报告';
  $('solutionLinks').hidden = $('saveReport').hidden = !isPlan;
  $('withCosts').disabled = isPlan && !$('costReady').checked;
  const showCosts = $('withCosts').checked;
  const pending =
    '<h3>成本与回报</h3><p>待确认。请核实业务量、人工成本、硬件报价、用电和维护费用后再附上测算。</p>';

  if (isPlan) {
    $('stamp').textContent =
      new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) +
      ' · 售前试点方案 · 请确认脱敏后再分享';
    try {
      let html = plan.report() + '<h3>04　人工与整套方案对比</h3>';
      if (showCosts && $('costReady').checked && finance) {
        const c = finance;
        html +=
          '<p>设备标记　' +
          esc($('device').value) +
          ' · ' +
          costSource +
          '。仅为假设测算，未验证报价。' +
          (derived ? '回退率取自独立字段评测，需核实适用性。' : '') +
          '</p>' +
          '<div class="proposalPair"><div>每月工时变化<b>' +
          fmt(c.before) +
          ' → ' +
          fmt(c.after) +
          ' 小时</b></div><div>每月净收益<b>' +
          money(c.net) +
          '</b></div><div>静态回本<b>' +
          pay(c) +
          '</b></div></div>' +
          '<div class="fields">' +
          breakdown(c) +
          '</div><h3>05　单独评估本地服务器</h3>' +
          (plan.hasLocal() ? hardware() : '<p>未配置本地任务，硬件价值待确认。</p>') +
          '<h3>测算依据</h3><div class="fields">' +
          keys.map((k) => pair(assumptions[k][0], fmt(values()[k], 4))).join('') +
          '</div><p>按每月 720 小时通电、全量复核、回退另计一次人工计算。人工价值按兑现比例折算，新增工时全额计费。静态估算未计税费、融资和残值，实测速度不直接折算人工收益。</p>';
      } else
        html +=
          '<p>成本和回报待确认。请在成本测算页核对工时、报价、电费、可替代推理费用与维护费用，再决定是否附上。</p>';
      $('paper').innerHTML = html;
      $('saveReport').disabled = $('print').disabled = false;
    } catch (e) {
      $('paper').textContent = e.message;
      $('print').disabled = $('saveReport').disabled = true;
    }
    return;
  }
  if ($('reportMode').value === 'studio') {
    $('stamp').textContent =
      new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) + ' · 工作台现场验收';
    $('print').disabled = showCosts && !finance;
    $('paper').innerHTML =
      studio.report() +
      (!showCosts
        ? pending
        : finance
          ? '<h3>独立测算 · ' +
            esc($('device').value) +
            ' · ' +
            costSource +
            '</h3><p>请将每条换算为一条视频、一篇稿件或一项 SKU。以下按月度人工、能耗与维护假设估算，未从演示自动推算。' +
            (derived ? '当前使用字段评测的回退率，请先核对是否适用。' : '') +
            '</p><div class="fields">' +
            breakdown(finance) +
            '</div><div class="fields">' +
            keys.map((k) => pair(assumptions[k][0], fmt(values()[k], 2))).join('') +
            '</div><p>按每月 720 小时、全量复核、回退另计人工计算，未计税费和融资成本。演示通过不代表生产验收。</p>'
          : esc(costError));
    return;
  }
  const n = results.length,
    done = reviewed(),
    ok = passed();
  const evidence = results.reduce((s, r) => s + r.rejected.length, 0);
  const missing = results.reduce((s, r) => s + r.values.filter((v) => !v).length, 0);
  const sample = source === 'sample';
  $('stamp').textContent =
    new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) +
    ' · ' +
    scenes[scene].title +
    ' · ' +
    (sample ? '虚构示例' : '用户提供样本') +
    ' · ' +
    (engine || '未完成运行');
  const c = finance;
  const note = !n
    ? '尚未完成验证，请先跑一批样本。'
    : done < n
      ? '先完成剩余 ' + (n - done) + ' 条复核，暂不判断可用性。'
      : sample || engine.includes('基线')
        ? '当前仅供演示。请用授权的代表性样本和实际模型复测。'
        : ok < n
          ? '请先复盘未通过项，调整提取规则后用新样本复测。'
          : '本批全部通过。下一步用独立样本盲测，记录人工耗时与失败成本。';
  $('print').disabled = (showCosts && !c) || !n;
  $('paper').innerHTML =
    '<h3>验证结论</h3><p>' +
    note +
    '</p><p>共 ' +
    n +
    ' 条，已复核 ' +
    done +
    ' 条。通过 ' +
    ok +
    ' 条，需返工 ' +
    results.filter((r) => r.review === 2).length +
    ' 条，不可用 ' +
    results.filter((r) => r.review === 3).length +
    ' 条。' +
    (done ? '已复核通过率 ' + fmt((100 * ok) / done) + '%。' : '') +
    (elapsed ? '本批端到端耗时 ' + elapsed + '。' : '') +
    '</p><p>待确认字段 ' +
    missing +
    ' 个，含原文依据不足 ' +
    evidence +
    ' 个。缺项可能来自原文，请结合业务判定。</p>' +
    (!showCosts
      ? pending
      : !c
        ? '<p>' + esc(costError) + '</p>'
        : '<h3>经济性 · ' +
          $('device').value +
          ' · ' +
          costSource +
          '</h3><p>' +
          (c.net <= 0
            ? '现有假设下无法靠节省人工回本。建议先核实业务量和实际可兑现工时。'
            : c.total < 0
              ? '两年内无法覆盖前期投入。建议比较已有设备或更低报价。'
              : '按当前假设，两年内可覆盖前期投入。采购前需核实报价、实测功率与人工节省。') +
          '</p><div class="fields">' +
          breakdown(c) +
          '</div><h3>测算依据</h3><div class="fields">' +
          keys.map((k) => pair(assumptions[k][0], fmt(values()[k], 2))).join('') +
          '</div><p>' +
          (derived ? '回退率取自本批非通过比例。' : '回退率为独立假设，未套用本批结果。') +
          ' 每月按 720 小时计算，工作以外按待机计。全量复核，回退另加完整人工。节省工时按兑现比例计价，增加工时全额计价。净收益扣除维护、用电与订阅。静态试算，未计税费、融资与残值。</p>') +
    '<small>PoC Studio · 小样本不能代表生产准确率或实际回款。本报告不包含业务原文和提取值。</small>';
}
const mode = $('present');
mode.onclick = () => {
  if (
    !document.body.classList.contains('present') &&
    document.body.dataset.view === 'studio' &&
    !studio.present()
  )
    return;
  const on = document.body.classList.toggle('present');

  mode.setAttribute('aria-pressed', String(on));
  $('presentText').textContent = on ? '退出演示' : '客户演示';
};
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('modal').open && document.body.classList.contains('present'))
    mode.click();
});
function route() {
  const current =
    ['solution', 'studio', 'lab', 'cost', 'report'].find((k) => '#' + k === location.hash) ||
    (new URLSearchParams(location.search).has('demo') ? 'studio' : 'solution');
  document.body.dataset.view = current;
  if (current !== 'studio') studio.pause();
  if (['solution', 'studio', 'lab'].includes(current)) $('reportMode').value = current;
  $('useRate').hidden = $('rateHint').hidden = $('reportMode').value !== 'lab';
  document.querySelectorAll('main>section').forEach((el) => (el.hidden = el.id !== current));
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('on', a.hash === '#' + current));
  $('rateHint').textContent =
    '返工和不可用均按回退处理。需全部复核后手动采用。换批或修改复核会将关联比例重置为 10%。';
  calculate();
  if (current === 'report') {
    $('withCosts').checked = $('reportMode').value === 'solution' && $('costReady').checked;
    report();
  }
  window.scrollTo(0, 0);
}
$('withCosts').onchange = report;
$('reportMode').onchange = () => {
  $('withCosts').checked = false;
  report();
};
$('print').onclick = () => window.print();
$('reset').onclick = () => {
  if (!confirm('清空样本、复核与成本参数，恢复演示？')) return;
  $('raw').value = '';
  $('scene').value = scene = 'sales';
  $('engine').value = 'rule';
  $('restore').click();
  setSource('sample');
  run();
  studio.reset();
  plan.reset();
  location.hash = 'solution';
  route();
};
window.onhashchange = route;
setSource('sample');
run();
route();
