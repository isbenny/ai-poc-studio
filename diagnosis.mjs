import { diagnose, outputs, parameter, scope } from './intake.mjs';
import { interpret, types, recipes } from './scenarios.mjs';
import { decorate } from './console.mjs';

export function planner(root, esc, apply) {
  let text = '',
    index = 0,
    kind,
    hits;
  const at = (id) => root.querySelector('#' + id);
  function choice() {
    if (!text) throw Error('请先描述要验证的业务。');
    if (!kind) throw Error('请先选择这次要验证的交付物。');
    const amount = at('amount')?.valueAsNumber;
    return interpret(text, index, { kind, amount, topic: at('planTopic')?.value });
  }
  function update() {
    const card = at('plan'),
      state = at('planState');
    at('acceptPlan').disabled = true;
    if (!kind || !text) {
      state.textContent = '待确认';
      card.textContent = text
        ? '选定后可核对所需材料、验收要求和 WorkBuddy 配置。'
        : '请先填写客户需求。';
      return;
    }
    try {
      const p = choice(),
        s = scope(p);
      state.textContent = '待应用';
      at('acceptPlan').disabled = false;
      card.innerHTML = `<dl>
    <dt>需要准备</dt><dd>${s.input}</dd>
    <dt>本轮目标</dt><dd>${s.file} · ${s.amount}</dd>
    <dt>验收要求</dt><dd>${s.limit}</dd>
    <dt>WorkBuddy</dt><dd>${types[kind].role} · ${types[kind].skill} · ${types[kind].tool}</dd>
    ${s.rest.length ? '<dt>暂不执行</dt><dd>' + s.rest.join('、') + '</dd>' : ''}
    </dl>`;
      if (kind === 'video' && p.seconds > 12)
        card.innerHTML += '<p class="warn">示例片仅 12 秒，请换用足够长的授权原片。</p>';
    } catch (e) {
      card.innerHTML = '<p class="warn">' + esc(e.message) + '</p>';
      state.textContent = '待确认';
    }
  }
  function select(key) {
    kind = key;
    for (const b of root.querySelectorAll('[data-kind]'))
      b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    const info = parameter(text, kind),
      field = at('setting');
    field.replaceChildren();
    if (kind === 'media') {
      const quoted = text.match(/[「《“](.+?)[」》”]/)?.[1];
      field.innerHTML =
        '<label for="planTopic">内容选题</label><input id="planTopic" maxlength="80" placeholder="例如，春季门店活动"><small></small>';
      at('planTopic').value = quoted?.slice(0, 80) || '门店露营活动';
      field.querySelector('small').textContent = quoted ? '从需求提取，可修改' : '示例选题，请修改';
      at('planTopic').oninput = update;
    }
    if (info) {
      const { name, source, targets, unit, min, max } = info;
      const i = recipes[index][0] === kind ? index : recipes.findIndex((r) => r[0] === kind);
      const value = targets.length > 1 ? '' : (targets[0] ?? recipes[i][4]);
      const origin =
        targets.length > 1
          ? '有多个候选值，请填写本轮目标'
          : targets.length
            ? '从需求提取，可修改'
            : '沿用模板，请确认';
      const input = kind === 'shop' ? '销量周期' : '原片时长';
      field.innerHTML = `<label for="amount">${name}</label><input id="amount" type="number" step="${kind === 'shop' ? 1 : 'any'}" min="${min}" max="${max}" value="${value}" aria-label="${name}">${unit}<small>${source.length ? input + ' ' + source.join('、') + ' ' + unit + ' · ' : ''}${origin}</small>`;
      at('amount').oninput = update;
    }
    update();
  }
  function load(raw, fallback) {
    text = raw.trim();
    index = fallback;
    hits = diagnose(text);
    const list = hits.length ? hits : Object.keys(outputs).map((kind) => ({ kind, words: [] }));
    root.innerHTML = `<div class="row"><h2><span data-glyph="tools"></span>需求诊断</h2><small id="planState">待确认</small></div>
  <p>${hits.length === 1 ? '已匹配一个场景，请核对验证范围。' : hits.length ? '这条需求有多个目标。今天先验证哪一项？' : '暂时无法判断交付物，请选择一个场景或补充需求。'}</p>
  <div class="options">${list.map(({ kind: k }) => `<button data-kind="${k}" type="button" aria-pressed="false"><span data-glyph="${k}"></span><span><b>${outputs[k].name}</b><small>${outputs[k].file}</small></span><span class="tick"></span></button>`).join('')}</div>
  <div id="setting"></div><div id="plan" role="status"></div>
  <div class="row consult"><small>浏览器规则匹配 · 未发送需求</small><button id="acceptPlan" class="primary">应用需求并验证 →</button></div>`;
    for (const b of root.querySelectorAll('[data-kind]')) b.onclick = () => select(b.dataset.kind);
    at('acceptPlan').onclick = apply;
    decorate(root);
    select(hits.length === 1 ? hits[0].kind : null);
  }
  function focus() {
    (at('amount') || at('planTopic') || root.querySelector('[data-kind]'))?.focus();
  }
  return { load, choice, focus };
}
