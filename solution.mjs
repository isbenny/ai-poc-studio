import {
  actors,
  handoff,
  samplePlan,
  scaffold,
  validate,
  instructionFor,
  readReceipt,
  compareBatch,
} from './blueprint.mjs';
import { solutionSteps, decorate } from './console.mjs';
import { download } from './kit.mjs';

export function solution({ local, notify, dialog, esc, refresh, resetCost }) {
  const $ = (id) => document.getElementById(id),
    root = $('solution');
  const labels = {
    name: '项目名称',
    goal: '客户要解决什么问题',
    input: '可用材料',
    output: '期望交付物',
    check: '怎样算通过',
  };
  const glyph = (k) => `<span data-glyph="${k}"></span>`;
  let exercise,
    steps,
    stage = 0,
    batch,
    receipt,
    run,
    comparison,
    controller,
    custom = false;
  root.innerHTML = `<div class="workspace-title"><h1>企业 AI 方案验证台</h1><a href="#studio" class="plain link">${glyph('display')} 试用专项演示 →</a></div>
 <div id="solutionBar" aria-label="方案步骤"></div>
 <div class="planGrid" id="define">
 <article><div class="row"><h2>${glyph('settings')} 业务需求</h2><button class="plain link" id="switchPlan">自定义需求</button></div>
 <div id="requirements">${Object.entries(labels)
   .map(
     ([k, l]) =>
       `<label>${l}${k === 'goal' || k === 'check' ? `<textarea id="req-${k}" rows="2" maxlength="240"></textarea>` : `<input id="req-${k}" maxlength="70">`}</label>`,
   )
   .join('')}</div>
 <div class="row solFoot"><small id="planKind">虚构示例 · 可编辑</small><button class="primary" id="composeNow">编排任务 →</button></div></article>
 <article><div class="row"><h2>${glyph('stack')} WorkBuddy 协作流程</h2><small>拟定方案</small></div>
 <p id="scenarioLine"></p><div id="team"></div>
 <div class="computeNote">${glyph('cpu')}<div><b>本地算力负责什么？</b><p id="computeHint"></p></div></div></article></div>
 <article id="compose" hidden><div class="row"><h2>${glyph('flow')} 任务编排</h2><button id="addNode">＋ 添加环节</button></div>
 <p id="composeTitle"></p><div id="nodes"></div>
 <div class="row solFoot"><button id="backToGoal">上一步</button><button id="practice">交接演练</button><button id="makeTask">${glyph('tools')} 生成 WorkBuddy 指令</button><button class="primary" id="toCompute">验证算力 →</button></div>
 <details><summary>核对 WorkBuddy 回执 <span id="receiptState"></span></summary><p>在客户端确认运行后，粘贴本轮返回的 JSON。只检查结构与批次，执行情况需核实原始产物。</p>
 <textarea id="receiptText" aria-label="WorkBuddy 编排回执" rows="3" maxlength="16000"></textarea><button id="checkReceipt">核对环节</button><div id="verified"></div></details></article>
 <div id="compute" class="planGrid" hidden><article>
 <h2>${glyph('cpu')} 本地算力试跑</h2><p id="computeWhat"></p>
 <div id="benchLocal" hidden><label>执行环节<select id="taskNode"></select></label><label>本机模型<select id="pilotModel"></select></label><label>一条授权的脱敏文本样本<textarea maxlength="400" rows="3" id="pilotText" placeholder="只发送到本机 Ollama，勿填客户原文"></textarea></label>
 <button id="pilotRun">在本机试跑</button><button id="cancelPilot" hidden>停止试跑</button><p id="runState" role="status"></p><div id="pilotResult"></div></div>
 <div id="benchWeb" hidden><p>网页版不连接客户设备。下载本机版，在目标主机启动本地服务与 Ollama，可用一条脱敏文本检查模型的输出与耗时。</p><a class="button" href="https://github.com/isbenny/ai-poc-studio/releases/latest/download/poc-studio.zip">下载本机版 ↗</a></div>
 <div class="solFoot"><h3>成本与回报</h3><p>分别比较人工与整套方案、现有推理服务与本地服务器。未核对的测算不会进入客户方案。</p><a class="plain link" href="#cost">填写工时、电费和设备投入 →</a></div></article>
 <article><h2>${glyph('lab')} 同批任务对照</h2><p>选用同一批样本、相同任务和质量标准。填写实际记录，未测可留空。</p>
 <label>对照环境与任务<input id="benchName" maxlength="90" placeholder="原环境 → 目标主机、模型、任务"></label>
 <div class="benchFields">${Object.entries({
   n: '样本数',
   ok: '目标环境合格数',
   base: '原环境总耗时 / 秒',
   run: '目标环境总耗时 / 秒',
 })
   .map(
     ([k, l]) =>
       `<label>${l}<input id="bench-${k}" type="number" min="0" step="any" placeholder="待确认"></label>`,
   )
   .join('')}</div>
 <div id="comparison" role="status"></div><label>现场结论与遗留问题<textarea id="conclusion" rows="2" maxlength="240" placeholder="记录已核对的产物、未达标项和复测条件"></textarea></label>
 <div class="row solFoot"><button id="prevNodes">上一步</button><button class="primary" id="makeProposal">生成客户方案 →</button></div></article></div>`;
  decorate(root);
  const read = () =>
    Object.fromEntries(Object.keys(labels).map((k) => [k, $('req-' + k).value.trim()]));
  const progress = solutionSteps(go);
  function go(i) {
    try {
      if (i > 0) validate(read(), i === 1 ? scaffold(read()) : steps);
      if (i === 3) {
        if (!measure()) return notify('请补全同批对照，或清空对照数字后生成待验证方案。');
        $('reportMode').value = 'solution';
        location.hash = 'report';
        return;
      }
      stage = i;
      progress(i);
      ['define', 'compose', 'compute'].forEach((k, j) => ($(k).hidden = j !== i));
      if (!i) overview();
      if (i === 1) editor();
      if (i === 2) bench();
      window.scrollTo(0, 0);
    } catch (e) {
      notify(e.message);
    }
  }
  function evidence() {
    exercise = { at: 0, log: [] };
    batch = crypto.getRandomValues(new Uint32Array(2)).join('-');
    controller?.abort();
    controller = null;
    receipt = run = comparison = null;
    for (const k of [
      'receiptText',
      'pilotText',
      'benchName',
      'conclusion',
      'bench-n',
      'bench-run',
      'bench-base',
      'bench-ok',
    ])
      $(k).value = '';
    for (const k of ['verified', 'pilotResult', 'runState', 'receiptState', 'comparison'])
      $(k).replaceChildren();
    $('pilotRun').disabled = false;
    $('cancelPilot').hidden = true;
    resetCost();
  }
  function reset(blank = false) {
    custom = blank;
    for (const [k, v] of Object.entries(samplePlan)) {
      const field = $('req-' + k);
      field.value = blank ? '' : v;
      field.placeholder = '例如，' + v;
    }
    $('switchPlan').textContent = blank ? '载入示例' : '自定义需求';
    $('planKind').textContent = blank ? '仅保留在本次会话' : '虚构示例 · 可编辑';
    steps = scaffold(read());
    evidence();
    go(0);
  }
  function overview() {
    const d = read();
    $('scenarioLine').textContent =
      (d.name || '自定义业务') + ' · ' + steps.length + ' 个环节，点击「编排任务」可调整分工。';
    $('team').innerHTML = steps
      .map(
        ({ role, action, output }, i) =>
          `<div class="teamRow"><span class="actor ${role}">${glyph(actors[role][2])}</span><div><b>${esc(actors[role][0])}</b><small>${esc(action)}</small></div><div><small>交付给${i + 1 === steps.length ? '业务负责人' : actors[steps[i + 1].role][0]}</small><strong>${esc(output) || '待确认'}</strong></div></div>`,
      )
      .join('');
    decorate($('team'));
    const localNodes = steps.filter((x) => x.role === 'local');
    $('computeHint').textContent = localNodes.length
      ? localNodes.map((s) => s.action).join('、') +
        '。用同批样本比较处理速度和合格数，再核算硬件投入。'
      : '本流程未安排本地计算，暂不建议据此采购服务器。';
  }
  $('requirements').oninput = (e) => {
    const d = read();
    if (e.target.id === 'req-input' && steps[0].role === 'expert') steps[0].output = d.input;
    if (e.target.id === 'req-output' && steps.at(-1).role === 'review')
      steps.at(-1).output = d.output;
    $('planKind').textContent = '草案 · 请先脱敏';
    evidence();
    overview();
  };
  $('switchPlan').onclick = () => {
    if (
      ($('planKind').textContent.includes('草案') ||
        receipt ||
        run ||
        comparison ||
        exercise.log.length ||
        steps.length !== 5) &&
      !confirm('切换将替换当前方案与试跑记录。已导出需要保留的内容吗？')
    )
      return;
    reset(!custom);
    $('req-name').focus();
  };
  function editor() {
    $('composeTitle').textContent =
      read().name + ' · 将每一步产物交给下一环节。变更任务后需重新验证。';
    $('nodes').innerHTML = steps
      .map(
        (
          s,
          i,
        ) => `<div class="nodeRow"><b>${String(i + 1).padStart(2, '0')}</b><label>负责方<select data-field="role">${Object.entries(
          actors,
        )
          .map(
            ([k, a]) => `<option value="${k}" ${k === s.role ? 'selected' : ''}>${a[0]}</option>`,
          )
          .join('')}</select></label>
 <label>任务<input data-field="action" maxlength="96" value="${esc(s.action)}"></label>
 <label>输出<input data-field="output" maxlength="90" value="${esc(s.output)}"></label>
 <div class="row"><button data-op="up" aria-label="上移第 ${i + 1} 步" ${i === 0 ? 'disabled' : ''}>↑</button><button data-op="down" aria-label="下移第 ${i + 1} 步" ${i === steps.length - 1 ? 'disabled' : ''}>↓</button><button data-op="remove" aria-label="移除第 ${i + 1} 步" ${steps.length === 1 ? 'disabled' : ''}>×</button></div></div>`,
      )
      .join('');
    [...$('nodes').children].forEach((row, i) => {
      row.oninput = (e) => {
        if (e.target.dataset.field) {
          steps[i][e.target.dataset.field] = e.target.value;
          evidence();
          $('planKind').textContent = '草案 · 请先脱敏';
        }
      };
      row.onclick = (e) => {
        const op = e.target.dataset.op;
        if (!op) return;
        if (op === 'remove') steps.splice(i, 1);
        else {
          const j = i + (op === 'up' ? -1 : 1);
          [steps[i], steps[j]] = [steps[j], steps[i]];
        }
        evidence();
        editor();
        $('planKind').textContent = '草案 · 请先脱敏';
      };
    });
  }
  $('addNode').onclick = () => {
    steps.splice(steps.length - 1, 0, { role: 'expert', action: '', output: '' });
    evidence();
    editor();
    $('nodes').children[steps.length - 2].querySelector('input').focus();
  };
  $('practice').onclick = () => {
    try {
      validate(read(), steps);
    } catch (e) {
      return notify(e.message);
    }
    dialog(
      '交接演练 · 浏览器模拟',
      '<p>按编排传递产物，演示退回与复核。没有调用 WorkBuddy、模型或外部系统。</p><div id="passState" role="status"></div><div class="row"><button id="passBack">退回上一步</button><button class="primary" id="passNext">交给下一步</button></div><div id="passLog"></div>',
    );
    function show() {
      const { at, log } = exercise,
        s = steps[at];
      $('passBack').disabled = !at || !s;
      $('passNext').disabled = !s;
      $('passNext').textContent = !s
        ? '演练完成'
        : at === steps.length - 1
          ? '模拟人工确认'
          : '交给下一步';
      $('passState').innerHTML = s
        ? '<h3>' +
          (at + 1) +
          ' / ' +
          steps.length +
          '　' +
          actors[s.role][0] +
          '</h3><p>' +
          actors[s.role][1] +
          '</p><p>收到　' +
          esc(at ? steps[at - 1].output : read().input) +
          '</p><b>' +
          esc(s.action) +
          '</b><p>输出　' +
          esc(s.output) +
          '</p>' +
          (s.role === 'review' ? '<p>核对　' + esc(read().check) + '</p>' : '') +
          (at
            ? '<input id="backReason" aria-label="退回修改原因" maxlength="100" placeholder="退回前填写原因">'
            : '')
        : '<h3>模拟交付完成</h3><p>' + esc(steps.at(-1).output) + '</p>';
      $('passLog').innerHTML = log
        .slice()
        .reverse()
        .map((v) => '<p>' + esc(v) + '</p>')
        .join('');
    }
    function pass(op) {
      try {
        exercise = handoff(steps, exercise, op, $('backReason')?.value);
        show();
      } catch (e) {
        $('backReason')?.focus();
        if ($('backReason')) $('backReason').placeholder = e.message;
      }
    }
    $('passNext').onclick = () => pass('next');
    $('passBack').onclick = () => pass('back');
    show();
  };
  $('makeTask').onclick = () => {
    try {
      const text = instructionFor(read(), steps, batch);
      dialog(
        'WorkBuddy 搭建指令',
        '<p>包括当前项目描述、任务与验收标准，不含样本和成本。请先脱敏。打开客户端只预填，链接可能进入历史记录，提交可能消耗积分。长指令可手动复制。</p><textarea readonly aria-label="编排指令" rows="10" id="taskPreview"></textarea><div class="row"><button id="taskFile">下载指令</button><button id="takeTask">复制指令</button><a id="launchTask" class="button primary">打开 WorkBuddy ↗</a></div>',
      );
      $('taskPreview').value = text;
      $('taskFile').onclick = () =>
        download('workbuddy-task.txt', new Blob([text], { type: 'text/plain;charset=utf-8' }));
      $('launchTask').href = 'workbuddy://task?action=start&prompt=' + encodeURIComponent(text);
      $('takeTask').onclick = async () => {
        try {
          await navigator.clipboard.writeText(text);
          $('takeTask').textContent = '已复制';
        } catch {
          $('taskPreview').select();
        }
      };
    } catch (e) {
      notify(e.message);
    }
  };
  $('receiptText').oninput = () => {
    receipt = null;
    $('receiptState').textContent = '';
    $('verified').replaceChildren();
  };
  $('checkReceipt').onclick = () => {
    try {
      receipt = readReceipt($('receiptText').value, batch, steps);
      $('receiptState').textContent = '· 已匹配 ' + steps.length + ' 步';
      $('verified').innerHTML = receipt
        .map((s, i) => `<p>${i + 1}. ${s.status} · ${esc(s.evidence)}</p>`)
        .join('');
    } catch (e) {
      notify(e.message);
    }
  };
  function measure() {
    const v = Object.fromEntries(
      ['n', 'base', 'run', 'ok'].map((k) => [k, $('bench-' + k).valueAsNumber]),
    );
    comparison = null;
    if (Object.values(v).every(Number.isNaN)) {
      $('comparison').textContent = '尚无同批数据，算力收益待确认。';
      return true;
    }
    try {
      const title = $('benchName').value.trim();
      if (!title) throw Error('请说明对照环境与任务。');
      const r = compareBatch(v);
      comparison = `${title} · 同批 ${v.n} 条，用时 ${v.base} → ${v.run} 秒。相对速度 ${r.speed.toFixed(2)} 倍，目标环境合格 ${v.ok} 条（${r.rate.toFixed(1)}%），折合每小时 ${r.throughput.toFixed(1)} 条合格产物。`;
      $('comparison').textContent = comparison;
      return true;
    } catch (e) {
      $('comparison').textContent = e.message;
      return false;
    }
  }
  function bench() {
    const list = steps.filter((s) => s.role === 'local');
    $('computeWhat').textContent = list.length
      ? list.map((s) => s.action).join('、') + '。单条试跑只测文本推理，不代表端到端吞吐。'
      : '当前未安排本地计算，无需试跑。';
    $('benchLocal').hidden = !local || !list.length;
    $('benchWeb').hidden = local || !list.length;
    const selected = $('taskNode').selectedIndex;
    $('taskNode').replaceChildren(...list.map((s) => new Option(s.action)));
    if (selected >= 0 && selected < list.length) $('taskNode').selectedIndex = selected;
    measure();
  }
  function clearRun() {
    controller?.abort();
    controller = null;
    run = null;
    $('pilotRun').disabled = false;
    $('cancelPilot').hidden = true;
    $('pilotResult').textContent = $('runState').textContent = '';
  }
  for (const k of ['pilotText', 'taskNode', 'pilotModel']) $(k).oninput = clearRun;
  if (local)
    fetch('/api/models')
      .then((r) => r.json())
      .then(({ models }) => {
        if (!models?.length) throw Error();
        $('pilotModel').replaceChildren(...models.map((m) => new Option(m)));
        if (models.includes('qwen3:4b')) $('pilotModel').value = 'qwen3:4b';
      })
      .catch(() => {
        $('pilotModel').add(new Option('未发现可用模型', ''));
      });
  $('cancelPilot').onclick = () => {
    clearRun();
    $('runState').textContent = '已停止等待，未记录成绩。';
  };
  $('pilotRun').onclick = async () => {
    const d = read(),
      sample = $('pilotText').value.trim(),
      model = $('pilotModel').value;
    if (!sample || !model) return notify('请选择本机模型并填写脱敏样本。');
    clearRun();
    const current = (controller = new AbortController()),
      start = performance.now(),
      task = $('taskNode').value;
    $('pilotRun').disabled = true;
    $('cancelPilot').hidden = false;
    $('runState').textContent = '正在调用本机 Ollama…';
    const tick = setInterval(() => {
      if (controller === current)
        $('runState').textContent =
          '本机推理中 · ' +
          Math.floor((performance.now() - start) / 1000) +
          ' 秒，首次加载模型可能较慢。';
    }, 1000);
    try {
      const text = JSON.stringify({ 目标: d.goal, 任务: task, 验收: d.check, 样本: sample });
      const r = await fetch('/api/pilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scene: 'flow', model, text }),
        signal: current.signal,
      });
      const data = await r.json();
      if (current !== controller) return;
      if (!r.ok || !data.draft) throw Error();
      run =
        task +
        ' · ' +
        model +
        ' · 一条文本请求 ' +
        ((performance.now() - start) / 1000).toFixed(2) +
        ' 秒（含服务开销，质量待复核）';
      $('pilotResult').textContent = data.draft;
      $('runState').textContent = run;
      refresh();
    } catch {
      if (controller === current)
        $('runState').textContent = '试跑未完成，请核对本机服务、模型与输入长度。';
    } finally {
      clearInterval(tick);
      if (current === controller) {
        $('pilotRun').disabled = false;
        $('cancelPilot').hidden = true;
      }
    }
  };
  for (const id of ['benchName', 'bench-n', 'bench-ok', 'bench-base', 'bench-run'])
    $(id).oninput = measure;
  for (const [k, i] of Object.entries({
    composeNow: 1,
    backToGoal: 0,
    toCompute: 2,
    prevNodes: 1,
    makeProposal: 3,
  }))
    $(k).onclick = () => go(i);
  $('revise').onclick = () => {
    location.hash = 'solution';
    go(1);
  };
  function report() {
    const d = read();
    validate(d, steps);
    if (!measure()) throw Error('对照记录不完整，请返回验证算力步骤核对。');
    const localTasks = steps.filter((s) => s.role === 'local');
    const conclusion = $('conclusion').value.trim();
    return `<h2>${esc(d.name)} · ${esc($('planKind').textContent.split(' · ')[0])}</h2>
 <p>${esc(d.goal)}</p><div class="proposalPair"><div>输入材料<b>${esc(d.input)}</b></div><div>交付物<b>${esc(d.output)}</b></div></div>
 <h3>01　WorkBuddy 如何组织交付</h3><p>由 WorkBuddy 统筹任务和上下文，按下列顺序交接。专家与工具的实际授权需在客户环境核实。</p>
 <table class="briefTable"><thead><tr><th>负责方</th><th>任务</th><th>交接产物</th><th>回执</th></tr></thead><tbody>${steps.map((s, i) => `<tr><td>${i + 1} · ${actors[s.role][0]}</td><td>${esc(s.action)}</td><td>${esc(s.output)}</td><td>${receipt?.[i].status || '待确认'}</td></tr>`).join('')}</tbody></table>
 <p>${receipt ? '批次 ' + batch + ' 与环节已匹配。回执来自人工导入，未验签，须对照产物。' : '尚未导入本轮回执，以上为方案设计。'}</p>
 <h3>02　算力验证与处理效果</h3><p>${localTasks.length ? '计划在本地执行　' + esc(localTasks.map((s) => s.action).join('、')) : '当前没有本地任务，缺少新增服务器的业务依据。'}</p>
 <p>本机试跑　${esc(run || '待确认')}<br>同批对照（手工记录）　${esc(comparison || '待确认。请保持样本与验收标准一致。')}</p>
 <h3>03　验收与试点建议</h3><p>验收标准　${esc(d.check)}<br>现场记录　${esc(conclusion || '待确认')}</p><p>建议用授权样本验证正常与异常两条路径，复核「${esc(d.output)}」后再决定是否扩大试点。${localTasks.length && !comparison ? '先补测目标主机与原环境的耗时和质量，再评估采购。' : ''}正式接入、报价和服务承诺待确认。</p>`;
  }
  reset();
  return {
    reset,
    report,
    hasLocal: () => steps.some((s) => s.role === 'local'),
    resume: () => go(stage),
  };
}

export function exportReport() {
  const stamp = document.getElementById('stamp').textContent;
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>客户方案与验证报告</title><style>body{font:15px/1.7 system-ui;color:#192135;max-width:940px;margin:4% auto;padding:0 4%;overflow-wrap:anywhere}h3{margin:24px 0 6px;color:#4537bc}h2{margin:12px 0}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th,.pair,.proposalPair>div{padding:8px;text-align:left;border-bottom:1px solid #dde2ea;break-inside:avoid}.pair,.proposalPair{display:flex;justify-content:space-between;gap:16px}.proposalPair b{display:block}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:0 22px}h3{break-after:avoid}small{color:#626d84}@media print{body{font-size:10pt;margin:0}}</style><h1>客户方案与验证报告</h1><small>${stamp}</small>${document.getElementById('paper').innerHTML}</html>`;
  download('pilot-report.html', new Blob([html], { type: 'text/html;charset=utf-8' }));
}
