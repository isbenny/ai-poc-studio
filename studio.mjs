import { planner } from './diagnosis.mjs';
import { example, scope, sheet } from './intake.mjs';
import { controls, decorate } from './console.mjs';
import { transition, guidance } from './wizard.mjs';
import { types, recipes, interpret, check_flow, expert, task } from './scenarios.mjs';
import { projectKit, skillZip, download } from './kit.mjs';
import { videoPanel } from './video.mjs';
import { shopPanel, mediaPanel, flowPanel } from './panels.mjs';
const $ = (k) => document.getElementById(k);
export function mount({ esc, notify, dialog, save, local, refresh }) {
  let draftOrigin = '',
    p,
    panel,
    log = '',
    version = 0,
    attached = '',
    modelRun = '',
    revision = 0;
  const body = $('panel');
  const stageNames = {
    shop: '电商补货验证',
    media: '自媒体内容排期',
    flow: '业务流程演练',
    video: '视频剪辑验证',
  };
  $('env').textContent = local ? '本机运行' : '网页演示';
  let stage = 0,
    edited = false;
  let reselect = false;
  const dirty = () => reselect || $('brief').value.trim() !== p.brief;
  const render = controls(move, (kind) => {
    if (kind !== p.type || dirty())
      selectRecipe(kind === 'shop' ? 7 : recipes.findIndex(([type]) => type === kind));
  });
  const plan = planner($('diagnosis'), esc, () => move(1));
  function inputState() {
    $('briefCount').textContent = $('brief').value.length + ' / 480';
    const changed = dirty();
    $('match').textContent = changed ? '请在需求诊断中确认本轮交付物。' : '';
    $('diagnosis').hidden = !changed;
    $('preview').hidden = changed || stage === 3;
    $('quickSlot').hidden = changed || stage === 3;
    $('assist').hidden = changed || stage > 1;
    $('navigation').hidden = changed;
    $('tryLabel').textContent = changed
      ? '撤销修改'
      : scope(p).rest.length
        ? '重选交付物'
        : '试试混合需求';
    $('studio').classList.toggle('planning', changed);
    if (changed) {
      panel?.pause?.();
      plan.load($('brief').value, p.index);
    } else $('diagnosis').replaceChildren();
    render(stage, p.type, dirty());
  }
  function selectRecipe(i) {
    if (!replaceAllowed(true)) {
      $('examples').value = p.index;
      return;
    }
    build(i);
  }
  function replaceAllowed(replaceDraft = false) {
    return (
      (!edited && !log && !(replaceDraft && dirty())) ||
      confirm('重新配置会替换当前工作台的本次操作及验收记录，是否继续？')
    );
  }
  function display(next) {
    stage = next;
    $('studio').dataset.stage = stage;
    ['builder', 'runStep', 'outcome', 'finish'].forEach((key, i) => ($(key).hidden = i !== stage));
    $('assist').hidden = stage > 1;
    $('preview').hidden = stage === 3;
    $('quickSlot').hidden = stage === 3;
    $('deliverySlot').hidden = stage !== 3;
    $(stage === 3 ? 'deliverySlot' : 'quickSlot').append($('handoff'));
    $('runBrief').textContent = p.brief;
    const a = scope(p);
    $('scopeSummary').textContent =
      '本轮交付 · ' + a.file + (a.rest.length ? '。另行确认 · ' + a.rest.join('、') : '');
    $('progressNote').textContent = log;
    $('auditNote').textContent = panel?.auditNote?.() || '';
    if (stage === 3) {
      panel?.pause?.();
      $('finishName').textContent = stageNames[p.type] + ' · ' + recipes[p.index][1];
      $('finishLog').textContent = log;
      $('decision').textContent = '现场判定 · ' + $('verdict').value;
      $('decision').className = $('verdict').value === '通过' ? 'good' : 'bad';
      $('disclaimer').textContent =
        $('verdict').value === '通过'
          ? '仅代表本次现场验证结果。生产部署与实际报价待确认。'
          : '当前交付的是复测材料。请先处理未通过项，再评估落地。';
    }
    render(stage, p.type, dirty());
  }
  function move(target) {
    if (target > 0 && dirty()) {
      const text = $('brief').value;
      try {
        const selected = plan.choice();
        if (!replaceAllowed()) return;
        build(selected.index, text, {}, selected);
      } catch (e) {
        notify(e.message);
        if (!text.trim()) $('brief').focus();
        else plan.focus();
        return;
      }
    }
    const next = transition(target, {
      hasEvidence: !!log,
      decided: $('verdict').selectedIndex > 0,
      valid: !!spec(),
    });
    if (next.reason) notify(next.reason);
    if (next.report) {
      location.hash = 'report';
      return;
    }
    display(next.stage);
    if (innerWidth < 900 && stage === 1) $('preview').scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }
  body.addEventListener('input', () => {
    edited = true;
  });
  body.addEventListener('change', () => {
    edited = true;
  });
  function evidenceChanged() {
    $('progressNote').textContent = log;
    if (stage === 2 || stage === 3) display(1);
  }
  const model = $('models');
  recipes.forEach(([type, name], i) =>
    $('examples').add(new Option(types[type].name + ' · ' + name, i)),
  );
  function record(value) {
    log = value;
    $('receipt').textContent = value || '待操作 · 完成一次业务流程后再验收';
    $('verdict').disabled = !value;
    $('verdict').selectedIndex = 0;
    if (p) evidenceChanged();
  }
  function fresh() {
    if (dirty()) {
      notify('需求已变化，请先生成工作台');
      return false;
    }
    return true;
  }
  const spec = () => (panel?.spec ? panel.spec() : p);
  function build(index, brief = recipes[index][2], config = {}, selected) {
    const next =
      selected ??
      interpret(brief, index, {
        kind: config.kind,
        topic: config.topic,
        amount:
          config.kind === 'video'
            ? config.seconds
            : config.kind === 'shop'
              ? config.days
              : undefined,
      });
    if (next.type === 'flow' && config.steps) {
      check_flow({ steps: config.steps, stage: 0, action: 'next', reason: '' });
      next.steps = config.steps;
    }
    if (
      next.type === 'video' &&
      config.clip &&
      ['16:9', '9:16', '1:1'].includes(config.clip.ratio) &&
      typeof config.clip.mute === 'boolean' &&
      Number.isFinite(config.clip.start) &&
      Number.isFinite(config.clip.end)
    )
      Object.assign(next, { clip: config.clip, ratio: config.clip.ratio, mute: config.clip.mute });
    if (
      next.type === 'shop' &&
      Number.isInteger(config.days) &&
      config.days >= 1 &&
      config.days <= 90
    )
      next.days = config.days;
    version++;
    revision++;
    panel?.destroy?.();
    attached = '';
    modelRun = '';
    reselect = false;
    p = next;
    $('brief').value = p.brief;
    $('examples').value = p.index;

    $('suggestion').hidden = true;
    $('proposal').value = '';
    $('assist').open = false;
    $('infer').disabled = false;
    const t = types[p.type];
    edited = false;
    $('instructions').innerHTML = guidance[p.type].map((item) => '<li>' + item + '</li>').join('');
    $('panelName').textContent = stageNames[p.type];
    $('auditBox').replaceChildren();
    $('auditBox').hidden = true;
    $('demoKind').textContent = p.type === 'shop' ? '示例数据' : '交互演示';
    $('verdict').options[1].disabled = false;
    $('workflow').textContent = t.source;
    $('criteria').textContent = t.check;
    $('parts').innerHTML = [
      ['role', '专家配置', t.role],
      ['skill', 'Skill 技能包', t.skill],
      ['mcp', 'MCP 连接器', t.tool],
    ]
      .map(
        ([id, title, name]) =>
          `<button id="${id}"><span data-glyph="${id}"></span><span><small>${title}</small><b>${name}</b></span><span data-glyph="${id === 'skill' ? 'download' : 'link'}"></span></button>`,
      )
      .join('');
    decorate($('parts'));
    $('role').onclick = () =>
      show('我的专家 → 创建专家', expert(p.type), '核对指令、模型和权限后在客户端创建。');
    $('skill').onclick = () => download(t.skill + '.zip', skillZip(p.type));
    $('mcp').onclick = () =>
      show(
        '本地 MCP 连接器',
        'node connector.mjs --config',
        '下载场景包并解压，在目录中运行下方命令。将输出配置加入支持 stdio 的客户端并确认授权。当前工具 ' +
          t.tool +
          ' 只处理显式参数，不读外部账号。' +
          t.check,
      );
    record('');
    const v = version;
    body.replaceChildren();
    $('preview').classList.remove('fresh');
    void $('preview').offsetWidth;
    $('preview').classList.add('fresh');
    panel = { flow: flowPanel, video: videoPanel, media: mediaPanel, shop: shopPanel }[p.type](
      body,
      p,
      {
        save,
        dialog,
        notify,
        esc,
        record: (s) => {
          if (v === version) record(s);
        },
      },
    );
    decorate(body);
    inputState();
    display(0);
    $('aiInfo').textContent = local
      ? '仅向本机 Ollama 发送需求' +
        (p.type === 'media'
          ? '和当前选题'
          : p.type === 'shop'
            ? '和库存汇总'
            : p.type === 'video'
              ? '，不上传原片'
              : '') +
        '。'
      : '网页可直接操作。下载本机版后，可用 Ollama 生成' +
        { video: '剪辑方案', media: '渠道文案', shop: '经营建议', flow: '验收方案' }[p.type] +
        '。';
    $('infer').textContent = local
      ? p.type === 'media'
        ? '起草当前渠道文案'
        : '生成执行方案'
      : '查看本机接入';
    $('applyPost').hidden = p.type !== 'media';
    $('appendPlan').textContent = '附在搭建指令中';
  }
  function show(title, text, note) {
    dialog(
      title,
      `<p>${esc(note)}</p><textarea readonly id="configText" aria-label="配置内容"></textarea><button class="primary" id="cp">复制内容</button>`,
    );
    $('configText').value = text;
    $('cp').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('configText').value);
        $('cp').textContent = '已复制';
      } catch {
        $('configText').select();
        $('cp').textContent = '已选中，请手动复制';
      }
    };
  }
  function reset() {
    build(7);
  }
  reset();
  $('tryBrief').onclick = () => {
    const cancel = dirty();
    reselect = !cancel && scope(p).rest.length > 0;
    $('brief').value = cancel || reselect ? p.brief : example;
    revision++;
    inputState();
  };
  $('saveScope').onclick = () => {
    const s = spec();
    if (!s) return notify('请先核对工作台参数，视频需要等待素材加载完成。');
    download(
      'scope-' + p.type + '.md',
      new Blob([sheet(s)], { type: 'text/markdown;charset=utf-8' }),
    );
  };
  const preset = new URLSearchParams(location.search).get('demo');
  if (preset === 'diagnose') $('tryBrief').click();
  if (preset && Object.hasOwn(types, preset))
    build(preset === 'shop' ? 7 : recipes.findIndex((r) => r[0] === preset));
  const rev = revision;
  fetch('./project.json')
    .then((r) => r.json())
    .then((d) => {
      if (
        !preset &&
        !edited &&
        !log &&
        !stage &&
        revision === rev &&
        Number.isInteger(d.index) &&
        recipes[d.index] &&
        typeof d.brief === 'string' &&
        d.brief.length <= 480
      ) {
        build(d.index, d.brief, d);
        if (!location.hash) location.hash = 'studio';
        refresh();
      }
    })
    .catch(() => {
      if (!preset) notify('未能恢复场景配置，请核对项目文件。');
    });
  $('examples').onchange = (e) => selectRecipe(+e.target.value);
  $('brief').oninput = () => {
    revision++;
    inputState();
  };
  $('openTask').onclick = () => {
    if (!fresh()) return;
    const s = spec();
    if (!s) return notify('请检查当前参数');
    show(
      '在 WorkBuddy 中搭建',
      task(s),
      '先预览指令，再在客户端确认发送。桌面链接可能受版本或长度限制，预填不完整时复制全文。',
    );
    $('configText').insertAdjacentHTML(
      'beforebegin',
      '<label class="consent"><input type="checkbox" id="include">附上需求原文、选题和已选择的 AI 建议（可能进入链接历史）</label>',
    );
    $('cp').insertAdjacentHTML(
      'afterend',
      ' <a id="launch" class="button primary">打开 WorkBuddy ↗</a>',
    );
    const update = () => {
      const inc = $('include').checked;
      const text =
        task(s, inc) +
        (inc && attached ? '\n以下为未核验的建议，仅供参考：' + JSON.stringify(attached) : '');
      $('configText').value = text;
      $('launch').href = 'workbuddy://task?action=start&prompt=' + encodeURIComponent(text);
      $('cp').textContent = '复制指令';
    };
    $('include').onchange = update;
    update();
  };
  $('kit').onclick = async () => {
    if (!fresh()) return;
    const s = spec();
    if (!s) return notify('请检查当前参数');
    if (
      !confirm(
        '场景包包含需求原文、选题、当前参数与流程名称、公开样例、专家、Skill 和本机连接器源码。请确认已脱敏。不会打包客户视频、稿件和商品表。',
      )
    )
      return;
    $('kit').disabled = true;
    try {
      download('poc-' + s.type + '.zip', await projectKit(s));
      notify('交付包已生成，请解压后阅读 HOWTO.md');
    } catch (e) {
      notify(e.message);
    } finally {
      $('kit').disabled = false;
    }
  };
  model.hidden = !local;
  const discover = async () => {
    model.replaceChildren();
    try {
      const { models } = await (await fetch('/api/models')).json();
      for (const m of models) model.add(new Option(m, m));
      if (models.includes('qwen3:4b')) model.value = 'qwen3:4b';
    } catch {}
    if (!model.value) model.add(new Option('未发现模型', ''));
  };
  if (local) {
    $('edition').innerHTML = '<span data-glyph="cpu"></span>刷新本机模型';
    decorate($('edition'));
    $('edition').href = '#studio';
    $('edition').onclick = (e) => {
      e.preventDefault();
      discover().then(() =>
        notify(model.value ? '已刷新本机模型' : '未发现本机模型，请检查 Ollama'),
      );
    };
    discover();
  }
  $('infer').onclick = async () => {
    if (!local)
      return show(
        '接入本机算力',
        'node server.mjs',
        '下载并解压本机版。准备 Node.js 22+ 与本地 Ollama 模型，在解压目录中运行命令。访问 http://127.0.0.1:17862 后选择模型。浏览器剪辑、排期和库存计算无需模型。',
      );
    if (!fresh()) return;
    if (!model.value) return notify('请启动 Ollama 并刷新模型');
    const n = version,
      who = model.value,
      start = performance.now(),
      context = panel.aiContext?.() || '';
    $('infer').disabled = true;
    $('aiInfo').textContent = '正在调用 ' + who + ' …';
    try {
      const r = await fetch('/api/brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scene: p.type, model: who, text: p.brief + '\n' + context }),
      });
      if (!r.ok) throw Error('请检查 Ollama 是否忙碌及模型是否支持结构化输出');
      const { draft } = await r.json();
      if (version !== n) return;
      if (!fresh() || (panel.aiContext?.() || '') !== context)
        throw Error('需求或渠道变化，请重新生成');
      draftOrigin = context;
      modelRun = who + ' · ' + ((performance.now() - start) / 1000).toFixed(1) + ' 秒';
      $('aiInfo').textContent = '本机实测 ' + modelRun + ' · 内容待核实';
      $('suggestion').hidden = false;
      $('proposal').value = draft;
      attached = '';
      $('appendPlan').textContent = '附在搭建指令中';
    } catch (e) {
      if (version === n) $('aiInfo').textContent = e.message;
    } finally {
      if (version === n) $('infer').disabled = false;
    }
  };
  $('proposal').oninput = () => {
    attached = '';
    $('appendPlan').textContent = '附在搭建指令中';
  };
  $('appendPlan').onclick = () => {
    attached = $('proposal').value.slice(0, 1200);
    $('appendPlan').textContent = '已选用 · 跳转前勾选附上';
  };
  $('applyPost').onclick = () => {
    if (panel.aiContext?.() !== draftOrigin) return notify('选题或渠道已变化，请重新起草');
    panel.apply?.($('proposal').value);
    notify('已填入草稿，请逐条审稿');
  };
  return {
    reset,
    present: () => {
      if (!fresh()) return false;
      if (stage === 3) display(2);
      return true;
    },
    pause: () => panel?.pause?.(),
    report() {
      const t = types[p.type];
      if (dirty())
        return '<h3>需求待应用</h3><p>请返回操作台应用最新需求，重新验证后再生成报告。</p>';
      const a = scope(p);
      return `<h3>${t.name} · ${recipes[p.index][1]}</h3><p>${t.source}</p><p>本轮交付　${a.file}${a.rest.length ? '。另行确认　' + a.rest.join('、') : ''}</p><p>现场判定　<b>${esc($('verdict').value)}</b>　${esc(log || '尚未完成操作')}</p><p>验收依据　${t.check}</p>${panel?.auditNote ? '<p>批次核对　' + esc(panel.auditNote()) + '</p>' : ''}<p>本机 AI　${esc(modelRun || '本场景暂无模型运行记录')}。剪辑、排期、补货计算与大模型推理分开记录。</p><p>WorkBuddy 配置　${t.role} / ${t.skill} / ${t.tool}。本页不能验证客户端是否执行成功，请另核专家、技能和连接器回执。</p>`;
    },
  };
}
