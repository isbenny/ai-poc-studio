import { decorate } from './console.mjs';
import { auditUI } from './trial.mjs';
import { check_flow, plan_posts, review_stock, sampleStock } from './scenarios.mjs';
import { parseCSV } from './core.mjs';
import { download } from './kit.mjs';
export function mediaPanel(root, p, { save, record, esc, notify }) {
  const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  root.innerHTML = `<div class="command"><input id="topic" aria-label="选题" maxlength="80"><input id="date" type="date" aria-label="起始日" value="${date}"><button id="refresh">重排草稿</button></div>
 <div class="channels"></div><div class="spread"><div><canvas width="1080" height="1440" aria-label="封面预览"></canvas><button class="plain link" id="cover">下载 PNG 封面</button></div><div><input id="postTitle" aria-label="标题" maxlength="44"><textarea id="copyText" aria-label="平台文案" maxlength="3000"></textarea><p id="postState"></p><div class="command"><button id="approve" class="primary">确认排期</button><button id="schedule">导出已审稿</button></div></div></div>`;
  const el = (k) => root.querySelector('#' + k);
  el('topic').value = p.topic;
  let posts = [],
    current = 0,
    changed = false;
  const canvas = root.querySelector('canvas'),
    ctx = canvas.getContext('2d');
  function draw() {
    const item = posts[current],
      w = 1080,
      h = 1440;
    ctx.fillStyle = ['#b83e18', '#192c3c', '#214b49'][current];
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe4b0';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(item.platform + '    /    ' + item.date, 72, 110);
    ctx.font = 'bold 108px sans-serif';
    const chars = Array.from(item.title);
    let y = 308,
      line = '';
    for (const ch of chars) {
      if (ctx.measureText(line + ch).width > 933) {
        ctx.fillText(line, 72, y);
        y += 122;
        line = '';
      }
      line += ch;
    }
    ctx.fillText(line, 72, y);
    ctx.strokeStyle = '#ffd69b';
    ctx.lineWidth = 6;
    for (let i = 0; i < 19; i++) {
      ctx.beginPath();
      ctx.ellipse(680, 1450, 880 - i * 27, 205 + i * 14, -0.27, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  function sync() {
    root.querySelector('.channels').innerHTML = posts
      .map(
        (o, i) =>
          `<button class="plain ${i === current ? 'picked' : ''}" data-n="${i}">${o.platform} · ${o.approved ? '已审' : '草稿'}</button>`,
      )
      .join('');
    const item = posts[current],
      n = posts.filter((o) => o.approved).length;
    el('postState').textContent = item.date + ' · 已审 ' + n + '/3 · 仅本地排期';
    el('approve').textContent = item.approved ? '撤回确认' : '确认排期';
    el('schedule').disabled = !n;
    draw();
  }
  function display() {
    const o = posts[current];
    el('postTitle').value = o.title;
    el('copyText').value = o.body;
    sync();
  }
  function generate() {
    try {
      const next = plan_posts({ topic: el('topic').value, date: el('date').value });
      if (changed && !confirm('重排将替换本次编辑及审稿状态，继续吗？')) return;
      posts = next;
      p.topic = el('topic').value.trim();
      changed = false;
      record('');
      display();
    } catch (e) {
      notify(e.message);
    }
  }
  el('refresh').onclick = generate;
  root.querySelector('.channels').onclick = (e) => {
    if (e.target.dataset.n !== undefined) {
      current = +e.target.dataset.n;
      display();
    }
  };
  el('postTitle').oninput = el('copyText').oninput = () => {
    Object.assign(posts[current], {
      title: el('postTitle').value,
      body: el('copyText').value,
      approved: false,
    });
    changed = true;
    record('');
    sync();
  };
  el('approve').onclick = () => {
    const o = posts[current];
    if (!o.title.trim() || !o.body.trim()) return notify('请补齐标题和正文');
    o.approved = !o.approved;
    changed = true;
    sync();
    const n = posts.filter((o) => o.approved).length;
    record(n ? '已确认 ' + n + ' 条渠道排期，未发布' : '');
  };
  el('schedule').onclick = () =>
    save('schedule.csv', [
      ['渠道', '日期', '标题', '文案'],
      ...posts.filter((o) => o.approved).map((o) => [o.platform, o.date, o.title, o.body]),
    ]);
  el('cover').onclick = () => canvas.toBlob((b) => download('cover.png', b));
  generate();
  return {
    aiContext: () => posts[current].platform + '选题：' + el('topic').value,
    apply(content) {
      el('copyText').value = content;
      el('copyText').oninput();
    },
  };
}
export function shopPanel(root, p, { record, save, esc, notify, dialog }) {
  const header = ['SKU', '7天销量', '可用', '在途'];
  root.innerHTML = `<div class="command stock-tools"><label>目标天数 <input type="number" id="days" min="1" max="90" value="${p.days}"></label><button class="plain link" id="templateStock"><span data-glyph="download"></span>下载样表</button><label class="button"><span data-glyph="upload"></span>导入 CSV<input id="orders" type="file" accept=".csv" hidden></label></div><div id="kpis"></div>
 <div class="stock-scroll"><table><thead><tr>${[...header, '建议补货', '确认'].map((v) => '<th>' + v + '</th>').join('')}</tr></thead><tbody></tbody></table></div>
 <div class="command"><small id="shopHint"></small><button class="primary" id="purchase"><span data-glyph="download"></span>导出采购草稿</button></div>`;
  const el = (k) => root.querySelector('#' + k),
    body = root.querySelector('tbody');
  const checks = () => [...body.querySelectorAll('input[type=checkbox]')];
  let computed = [],
    label = '示例',
    seq = 0;
  const audit = auditUI(document.getElementById('auditBox'), {
    dialog,
    save,
    esc,
    changed: () => recalc(false),
  });
  function recalc(reset = true) {
    const selected = checks();
    if (reset || audit.blocked()) selected.forEach((a) => (a.checked = false));
    record('');
    try {
      const rows = Array.from(body.rows, (r) => [
        r.cells[0].textContent,
        ...Array.from(r.querySelectorAll('input[type=number]'), (inp) => inp.valueAsNumber),
      ]);
      computed = review_stock({ rows, days: el('days').valueAsNumber });
      if (reset) audit.update(computed, el('days').valueAsNumber);
      document.getElementById('verdict').options[1].disabled = audit.blocked();
      document.getElementById('demoKind').textContent = label + '数据';
      const total = computed.reduce((s, r) => s + r.qty, 0),
        chosen = selected.filter((a) => a.checked).length;
      computed.forEach((r, i) => {
        const cell = body.rows[i].cells[4];
        cell.innerHTML =
          '<span>' +
          r.qty +
          '</span><meter aria-label="补货占比" min="0" max="' +
          Math.max(1, total) +
          '" value="' +
          r.qty +
          '"></meter>';
        selected[i].disabled = !r.qty || audit.blocked();
      });
      el('kpis').innerHTML =
        `<div><span data-glyph="boxes"></span><span>商品总数</span><b>${computed.length}</b></div><div><span data-glyph="warn"></span><span>库存不足</span><b>${computed.filter((r) => r.qty > 0).length}</b></div><div><span data-glyph="plus"></span><span>建议补货</span><b>${total} <small>件</small></b></div>`;
      decorate(el('kpis'));
      el('purchase').disabled = !chosen || audit.blocked();
      el('shopHint').textContent = label + ' · 已确认 ' + chosen + ' 项 · 不会下单';
      if (audit.blocked()) el('shopHint').textContent = '核对异常，请先复核差异。';
      if (audit.blocked()) record('核对异常，待复核');
      else if (!chosen && audit.checked())
        record('已核对 ' + computed.length + ' 项 · 尚未确认采购');
      if (chosen) {
        const qty = computed.reduce((sum, r, i) => sum + (selected[i].checked ? r.qty : 0), 0);
        record(
          label +
            '数据 · 覆盖 ' +
            el('days').valueAsNumber +
            ' 天 · 确认 ' +
            chosen +
            ' 项采购建议，共 ' +
            qty +
            ' 件，未下单',
        );
      }
    } catch (e) {
      computed = [];
      audit.update([]);
      el('kpis').textContent = e.message;
      el('purchase').disabled = true;
      el('shopHint').textContent = '请检查参数';
      checks().forEach((box, i) => {
        box.disabled = true;
        body.rows[i].cells[4].textContent = '—';
      });
    }
  }
  function load(rows) {
    body.innerHTML = rows
      .map(
        ([sku, ...a]) =>
          `<tr><td><span data-glyph="${label === '示例' ? esc(sku) : 'box'}"></span>${esc(sku)}</td>${a.map((v, i) => `<td data-label="${header[i + 1]}"><input type="number" aria-label="${esc(sku)} ${header[i + 1]}" value="${v}" min="0"></td>`).join('')}<td data-label="建议补货"></td><td data-label="确认"><input type="checkbox" aria-label="确认 ${esc(sku)}"></td></tr>`,
      )
      .join('');
    decorate(body);
    recalc();
  }
  el('orders').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const n = ++seq;
    e.target.value = '';
    try {
      if (file.size > 262144) throw Error('CSV 请控制在 256 KB 内');
      const [h, ...r] = parseCSV(
        new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
      );
      if (n !== seq || !root.contains(body)) return;
      if (
        !h ||
        h.join(',') !== header.join(',') ||
        r.some((a) => a.length !== 4 || a.slice(1).some((s) => !/^\d+$/.test(s)))
      )
        throw Error('请使用样表列顺序，数量需为非负整数');
      const rows = r.map(([sku, ...a]) => [sku, ...a.map(Number)]);
      review_stock({ rows, days: el('days').valueAsNumber });
      label = '导入';
      load(rows);
    } catch (e) {
      notify('未导入，保留原数据。' + e.message);
    }
  };
  el('templateStock').onclick = () => save('stock.csv', [header, ...sampleStock]);
  body.oninput = (e) => recalc(e.target.type !== 'checkbox');
  el('days').oninput = () => recalc();
  el('purchase').onclick = () =>
    save('purchase-draft.csv', [
      [...header, '目标天数', '建议补货'],
      ...computed
        .filter((r, i) => body.rows[i].querySelector('input[type=checkbox]').checked)
        .map((r) => [r.sku, r.sold, r.stock, r.incoming, el('days').value, r.qty]),
    ]);
  load(sampleStock);
  return {
    auditNote: () => audit.note(),
    spec: () => (computed.length ? { ...p, days: el('days').valueAsNumber } : null),
    aiContext: () =>
      el('kpis').innerText + '，目标覆盖 ' + el('days').value + ' 天，不提供商品明细。',
  };
}
export function flowPanel(root, p, { record, save, esc, notify }) {
  root.innerHTML = `<label>环节名称 · 用 → 分隔<input id="steps" aria-label="环节名称"></label><div class="command"><input id="ticket" maxlength="64" aria-label="演练单名称"><button id="startFlow">新建演练单</button></div><div id="flowList"></div><input id="reason" maxlength="100" placeholder="备注或退回原因" aria-label="退回原因"><div class="command"><button id="returnStep">退回</button><button id="nextStep" class="primary">确认推进</button><button id="audit">导出流水</button></div><p id="flowHint"></p><div id="events"></div>`;
  const el = (k) => root.querySelector('#' + k);
  let steps = [],
    stage = 0,
    events = [],
    name = '';
  el('steps').value = p.steps.join(' → ');
  el('ticket').value = p.topic + ' #001';
  function show() {
    const complete = stage === steps.length - 1;
    el('flowList').innerHTML = steps
      .map(
        (s, i) =>
          `<div class="${i === stage ? 'now' : ''}">${i < stage ? '✓' : i + 1}　${esc(s)}</div>`,
      )
      .join('');
    el('returnStep').disabled = !stage || complete;
    el('nextStep').disabled = complete;
    el('audit').disabled = !events.length;
    el('flowHint').textContent =
      name + ' · ' + (complete ? '演练已结束' : '当前环节 ' + steps[stage]) + ' · 不触发实际审批';
    el('events').innerHTML = events
      .slice()
      .reverse()
      .map((r) => '<p>' + esc(r.slice(1).join(' · ')) + '</p>')
      .join('');
    record(
      events.length
        ? '流程演练 · 已记录 ' + events.length + ' 次流转 · ' + (complete ? '已走完' : '进行中')
        : '',
    );
  }
  function begin() {
    try {
      const next = el('steps')
        .value.split(/→|->/)
        .map((v) => v.trim());
      check_flow({ steps: next, stage: 0, action: 'next', reason: '' });
      if (!el('ticket').value.trim()) throw Error('需要演练单名称');
      if (events.length && !confirm('新建演练单将替换现有流水，请确认已导出。')) return;
      steps = next;
      stage = 0;
      events = [];
      name = el('ticket').value;
      el('reason').value = '';
      show();
    } catch (e) {
      notify(e.message);
    }
  }
  function move(action) {
    try {
      const reason = el('reason').value.trim();
      const next = check_flow({ steps, stage, action, reason });
      if (events.length >= 100) throw Error('本次记录已达 100 条，请先导出');
      events.push([
        name,
        new Date().toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' }),
        action === 'next' ? '推进' : '退回',
        next.from,
        next.to,
        reason,
      ]);
      stage = next.stage;
      el('reason').value = '';
      show();
    } catch (e) {
      notify(e.message);
    }
  }
  el('steps').oninput = el('ticket').oninput = () => {
    el('flowHint').textContent = '参数已变化，请新建演练单生效。';
    el('nextStep').disabled = el('returnStep').disabled = true;
    record('');
  };
  el('startFlow').onclick = begin;
  el('nextStep').onclick = () => move('next');
  el('returnStep').onclick = () => move('back');
  el('audit').onclick = () =>
    save('events.csv', [['演练单', '北京时间', '操作', '原环节', '新环节', '备注'], ...events]);
  begin();
  return { spec: () => ({ ...p, steps }) };
}
