import { review_stock } from './scenarios.mjs';

// The correspondence between these aliases and business SKUs stays in the browser.
export function snapshot(items, days, batch = crypto.randomUUID()) {
  const rows = items.map(({ sold, stock, incoming }, i) => [
    'P' + String(i + 1).padStart(3, '0'),
    sold,
    stock,
    incoming,
  ]);
  review_stock({ rows, days });
  return { batch, days, rows };
}
export function orderPrompt({ batch, days, rows }) {
  return `请独立复算这批补货量，仅做核对，不下单、不读写文件、不联网。按 [代号,7天销量,可用库存,在途] 逐行计算，目标覆盖 ${days} 天。可用已配置的 review_stock 工具或直接复算。建议量 = max(0, 向上取整(销量 × ${days} / 7) − 可用 − 在途)。保留零值，禁止遗漏和合并。只返回 JSON，格式为 {"batch":"${batch}","days":${days},"items":[{"id":"代号","qty":整数}]}。
输入行：${JSON.stringify(rows)}`;
}
export function parseReply(raw) {
  if (!raw.trim() || raw.length > 65536) throw Error('请提供 64 KB 以内的完整 JSON 结果');
  try {
    return JSON.parse(
      raw
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, '')
        .replace(/\s*\x60{3}$/, ''),
    );
  } catch {
    throw Error('无法读取 JSON。请保留批次号、目标天数和全部商品行。');
  }
}
export function compare(s, result) {
  if (!result || s.batch !== result.batch || s.days !== result.days)
    throw Error('批次或目标天数不一致。请使用当前任务重新核对。');
  if (!Array.isArray(result.items) || result.items.length > 400) throw Error('缺少有效的 items 数组');
  const ref = review_stock(s),
    byId = new Map(),
    expected = new Set(ref.map((r) => r.sku));
  for (const entry of result.items) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !/^P\d{3}$/.test(entry.id) ||
      !Number.isSafeInteger(entry.qty) ||
      entry.qty < 0 ||
      entry.qty > 1e9
    )
      throw Error('逐行检查代号和数量，qty 必须是非负整数');
    if (byId.has(entry.id)) throw Error('结果有重复代号 ' + entry.id + '，请去重后重试');
    byId.set(entry.id, entry.qty);
  }
  const rows = ref.map((r) => {
    const actual = byId.get(r.sku);
    return {
      id: r.sku,
      expected: r.qty,
      actual,
      issue:
        actual === undefined ? '漏项' : actual === r.qty ? '一致' : actual > r.qty ? '多补' : '少补',
    };
  });
  for (const [id, actual] of byId) if (!expected.has(id)) rows.push({ id, actual, issue: '多余' });
  const correct = rows.filter((r) => r.issue === '一致').length;
  const more = rows.reduce((n, r) => n + Math.max(0, (r.actual ?? 0) - (r.expected ?? 0)), 0);
  const less = rows.reduce((n, r) => n + Math.max(0, (r.expected ?? 0) - (r.actual ?? 0)), 0);
  const missing = rows.filter((r) => r.issue === '漏项').length;
  const extra = rows.length - ref.length;
  return { rows, correct, total: ref.length, more, less, missing, extra, ok: correct === rows.length };
}
export function counterExample(s) {
  const items = review_stock(s).map(({ sku: id, qty }) => ({ id, qty }));
  const j = items.findIndex((o) => o.qty !== items[0].qty);
  if (j < 0) throw Error('请使用至少两条补货量不同的商品做演练');
  [items[0].qty, items[j].qty] = [items[j].qty, items[0].qty];
  return { batch: s.batch, days: s.days, items };
}

// Historical result. Do not attach this to a meeting or mark a new run as verified.
export const previous = {
  batch: 'b10ee9f4-ddb4-4e7c-a48d-f5711511d91d',
  days: 14,
  rows: [
    ['P001', 70, 25, 5],
    ['P002', 42, 68, 0],
    ['P003', 84, 16, 12],
    ['P004', 35, 0, 8],
  ],
};
export const historical = {
  batch: previous.batch,
  days: 14,
  items: [
    { id: 'P001', qty: 110 },
    { id: 'P002', qty: 16 },
    { id: 'P003', qty: 140 },
    { id: 'P004', qty: 62 },
  ],
};
export function summary(c) {
  return `逐项一致 ${c.correct}/${c.total} · 漏项 ${c.missing} · 多余 ${c.extra} · 多补 ${c.more} 件 · 少补 ${c.less} 件`;
}
function diff(c, aliases = new Map(), esc = String) {
  return `<div class="audit-table"><table><thead><tr><th>代号</th><th>规则值</th><th>返回值</th><th>判定</th></tr></thead><tbody>${c.rows.map((r) => `<tr><td>${r.id}${aliases.has(r.id) ? `<br><small>${esc(aliases.get(r.id))}</small>` : ''}</td><td>${r.expected ?? '—'}</td><td>${r.actual ?? '—'}</td><td class="${r.issue === '一致' ? 'good' : 'bad'}">${r.issue}</td></tr>`).join('')}</tbody></table></div><p>${summary(c)}${c.missing || c.extra ? '。缺失的一侧按 0 件计入差额。' : ''}</p>`;
}
export function auditUI(host, { dialog, save, esc, changed }) {
  let batch = null,
    result = null,
    invalid = false,
    aliases = new Map();
  const el = (id) => document.getElementById(id);
  host.hidden = false;
  function paint() {
    host.innerHTML = `<div class="row"><h2>补货核对</h2><span class="flag ${invalid || (result && !result.ok) ? 'bad' : result ? 'good' : ''}">${invalid ? '结果无效' : result ? (result.ok ? '逐项一致' : '发现偏差') : '待核对'}</span></div>
 <p>${invalid ? '本次导入未通过校验，请重新核对。' : result ? summary(result) : '核对 WorkBuddy 返回值，找出错配、漏项和数量偏差。'}</p>
 <button id="auditOpen" class="primary" ${!batch ? 'disabled' : ''}>${result ? '查看本批明细' : '核对本批结果'}</button>
 <button id="history" class="plain link">回放实测案例 · 4 项 ↗</button>`;
    el('history').onclick = () => {
      dialog(
        'WorkBuddy 实测回放',
        `<p>2026-12-14 · 虚构样例 · 目标 14 天<br>DeepSeek-V4.1-Flash · 客户端显示用时 9 秒。仅回放历史，未调用本批数据。</p><div id="diff"></div><button id="swap">演练两项错配</button>`,
      );
      let wrong = false;
      function draw() {
        const c = compare(previous, wrong ? counterExample(previous) : historical);
        el('diff').innerHTML =
          '<b>' +
          (wrong ? '模拟错配，两种结果合计仍为 328 件' : '历史实测，合计 328 件') +
          '</b>' +
          diff(c);
        el('swap').textContent = wrong ? '恢复历史实测' : '演练两项错配';
      }
      el('swap').onclick = () => {
        wrong = !wrong;
        draw();
      };
      draw();
    };
    el('auditOpen').onclick = () => {
      if (!batch) return;
      const current = batch;
      const prompt = orderPrompt(current);
      dialog(
        '核对本批补货结果',
        `<p>批次 ${current.batch.slice(0, 8)} · ${current.rows.length} 项 · 目标 ${current.days} 天</p>
 <details ${result ? '' : 'open'}><summary>1　核对待交给 WorkBuddy 的内容</summary><p>仅替换 SKU。销量和库存仍为业务数据，确认授权后再复制。客户端提交可能消耗积分。</p><textarea id="jobText" readonly aria-label="复算指令"></textarea>
 <div class="row"><button id="copyTrial">复制本批任务</button><a class="button" id="wbBlank">打开 WorkBuddy ↗</a></div><small>跳转只预填说明，请将完整任务粘贴到客户端，核对后自行提交。</small></details>
 <p>2　粘贴本批 JSON 或选择结果文件</p><textarea id="trialReply" aria-label="本批复算结果" maxlength="65536" placeholder="含 batch、days 和 items 的 JSON"></textarea>
 <div class="row"><label class="button">选择 JSON<input id="trialFile" type="file" accept=".json" hidden></label><button class="primary" id="checkTrial">逐项核对</button></div><div role="status" id="auditResult"></div>`,
      );
      el('jobText').value = prompt;
      el('wbBlank').href =
        'workbuddy://task?action=start&prompt=' +
        encodeURIComponent(
          '请等待我提供代号化的补货核对任务。仅按所给数据复算，不访问文件或外部服务，不下单。',
        );
      el('copyTrial').onclick = async () => {
        try {
          await navigator.clipboard.writeText(prompt);
          el('copyTrial').textContent = '已复制';
        } catch {
          el('jobText').select();
          el('copyTrial').textContent = '已选中，手动复制';
        }
      };
      function showResult() {
        el('auditResult').innerHTML =
          '<h3>手动导入 · 来源未验签</h3>' +
          diff(result, aliases, esc) +
          '<button id="exportTrial">导出差异 CSV</button>';
        el('exportTrial').onclick = () =>
          save('check-' + current.batch.slice(0, 8) + '.csv', [
            ['批次', '目标天数', '代号', '本地规则', '返回值', '结果'],
            ...result.rows.map((r) => [
              current.batch,
              current.days,
              r.id,
              r.expected ?? '',
              r.actual ?? '',
              r.issue,
            ]),
          ]);
      }
      if (result) showResult();
      const reject = (err) => {
        invalid = true;
        result = null;
        el('auditResult').textContent = err.message;
        paint();
        changed();
      };
      el('checkTrial').onclick = () => {
        if (current !== batch) return;
        try {
          result = compare(current, parseReply(el('trialReply').value));
          invalid = false;
          showResult();
          paint();
          changed();
        } catch (e) {
          reject(e);
        }
      };
      el('trialFile').onchange = async (e) => {
        const file = e.target.files[0],
          area = el('trialReply');
        if (!file) return;
        area.value = '';
        try {
          if (file.size > 65536) throw Error('文件超过 64 KB');
          const text = await file.text();
          if (area.isConnected && batch === current) {
            area.value = text;
            el('checkTrial').click();
          }
        } catch (e) {
          if (area.isConnected && batch === current) reject(e);
        }
      };
    };
  }
  return {
    update(items, days) {
      batch = items.length ? snapshot(items, days) : null;
      aliases = new Map(items.map((item, i) => [batch.rows[i][0], item.sku]));
      result = null;
      invalid = false;
      paint();
    },
    blocked() {
      return invalid || (!!result && !result.ok);
    },
    note() {
      return invalid
        ? '导入无效，待重新核对'
        : result
          ? '手动导入 · 来源未验签 · 批次 ' + batch.batch.slice(0, 8) + ' · ' + summary(result)
          : '本批尚未导入外部结果';
    },
    checked() {
      return !!result;
    },
  };
}
