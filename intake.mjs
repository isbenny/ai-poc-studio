// Only the confirmed deliverable and its own parameters can enter the active workspace.
export const outputs = {
  video: {
    name: '视频剪辑',
    input: '一段可使用的原片',
    file: '成片与剪辑单',
    limit: '单段裁切，导出后复核画幅与声音。',
  },
  media: {
    name: '自媒体运营',
    input: '选题、发布渠道和日期',
    file: '渠道草稿、封面与排期表',
    limit: '逐篇审稿，只导出已确认的排期，不发到平台。',
  },
  shop: {
    name: '电商补货',
    input: 'SKU、连续 7 天销量、可用库存和在途量',
    file: '补货建议与采购草稿',
    limit: '按商品复算缺口，人工确认后导出，不下单。',
  },
  flow: {
    name: '业务流程',
    input: '环节、办理顺序和退回原因',
    file: '流程演练流水',
    limit: '只演练流转，正式权限和审批系统待确认。',
  },
};
export const example = '把 60 秒原片剪成 8 秒竖屏短片，再做公众号和小红书的内容排期。';
const cues = {
  video:
    /剪辑|剪成|剪出|剪视频|视频剪|原片|横屏|竖屏|片头|切片|录[像屏]|片段|静音|画幅|短片|短视频|成片|素材/g,
  media: /自媒体|主编|排期|稿件|小红书|公众号|视频号|内容创作|选题|审稿|种草|多平台|图文|文案/g,
  shop: /电商|库存|补货|店铺|sku|销量|备货|缺货|采购单|在途/gi,
  flow: /审批|流程|工单|流转|售后维修|退回/g,
};
export function diagnose(raw) {
  const text = raw.trim();
  const hits = Object.keys(cues)
    .map((kind) => ({ kind, words: [...new Set(text.match(cues[kind]) || [])] }))
    .filter((x) => x.words.length);
  // An explicitly drawn pipeline is itself a requested flow, even if its steps mention several tools.
  if (/→|->/.test(text)) return [{ kind: 'flow', words: ['自定义环节'] }];
  return hits;
}

// Common whole-number durations in Chinese, such as 近七天 and 三十秒.
function normalizeUnits(text) {
  const digits = '零一二三四五六七八九';
  return text.replace(/[零一二两三四五六七八九十百千万]+(?=\s*[天秒])/g, (word) => {
    const value = word.replaceAll('两', '二');
    const hit = value.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/);
    if (hit) return String((hit[1] ? digits.indexOf(hit[1]) : 1) * 10 + digits.indexOf(hit[2]));
    return value.length === 1 && digits.includes(value) ? String(digits.indexOf(value)) : word;
  });
}
function measures(text, kind) {
  text = normalizeUnits(text);
  const source = [],
    targets = [],
    loose = [];
  const video = kind === 'video';
  const pattern = video ? /(-?\d+(?:\.\d+)?)\s*秒/g : /(-?\d+(?:\.\d+)?)\s*天/g;
  for (const m of text.matchAll(pattern)) {
    const before = text.slice(0, m.index).trimEnd(),
      after = text.slice(m.index + m[0].length).trimStart();
    const value = Number(m[1]);
    const input = video
      ? /^(?:的)?(?:原片|原视频|源片|素材|原始视频)/.test(after) ||
        /(?:原片|原视频|素材)(?:时长|长度)?[为共约长：: ]*$/.test(before)
      : /(?:过去|近|最近|前|上)\s*$/.test(before) ||
        /^(?:的)?(?:销量|销售量|销售数据|销售记录|动销)/.test(after);
    const output = video
      ? /(?:剪成|剪出|剪到|裁成|压缩到|截取|保留|输出|成片|时长控制在|生成)(?:一段|一个)?[为共约长：: ]*$/.test(
          before,
        ) || /^(?:的)?(?:成片|短片|片头|切片)/.test(after)
      : /(?:未来|覆盖|备货|补货|目标|可售|维持|保障|够卖)[为到共约：: ]*$/.test(before) ||
        /^(?:的)?(?:备货量|库存覆盖|补货量)/.test(after);
    if (output && !input) targets.push(value);
    else if (input && !output) source.push(value);
    else loose.push(value);
  }
  return { source: [...new Set(source)], targets: [...new Set([...targets, ...loose])] };
}

export function parameter(text, kind) {
  if (!['video', 'shop'].includes(kind)) return null;
  const video = kind === 'video';
  const { source, targets } = measures(text, kind);
  const block =
    !video && source.some((x) => x !== 7)
      ? '补货计算仅接受连续 7 天销量。请先取得 7 天明细并修正需求。'
      : '';
  return {
    source,
    targets,
    block,
    min: video ? 0.5 : 1,
    max: video ? 60 : 90,
    unit: video ? '秒' : '天',
    name: video ? '成片时长' : '目标覆盖天数',
  };
}
export function resolveParameter(info, override, defaultValue) {
  if (!info) return;
  if (info.block) throw Error(info.block);
  if (override === undefined && info.targets.length > 1)
    throw Error('有多个候选值，请确认' + info.name);
  const num = override ?? info.targets[0] ?? defaultValue;
  if (
    !Number.isFinite(num) ||
    num < info.min ||
    num > info.max ||
    (info.unit === '天' && !Number.isInteger(num))
  )
    throw Error(
      info.name +
        '支持 ' +
        info.min +
        '–' +
        info.max +
        ' ' +
        info.unit +
        (info.unit === '天' ? '的整数' : ''),
    );
  return num;
}
export function scope(p) {
  const conf = outputs[p.type];
  const amount =
    p.type === 'video'
      ? p.seconds + ' 秒 · ' + p.ratio + ' · ' + (p.mute ? '静音' : '保留声音')
      : p.type === 'shop'
        ? '以 7 天销量计算，目标覆盖 ' + p.days + ' 天'
        : p.type === 'flow'
          ? p.steps.length + ' 个环节'
          : '三个渠道分别审稿';
  const rest = diagnose(p.brief)
    .filter((hit) => hit.kind !== p.type)
    .map((hit) => outputs[hit.kind].name);
  return { ...conf, amount, rest };
}
export function sheet(p) {
  const a = scope(p);
  return [
    '# 现场验证单 · ' + a.name,
    '',
    '仅记录本轮验证范围，验收结果待确认。',
    '',
    '- 输入材料　' + a.input,
    '- 当前设置　' + a.amount,
    '- 交付物　' + a.file,
    '- 验收边界　' + a.limit,
    ...(a.rest.length ? ['- 另行确认　' + a.rest.join('、')] : []),
    '',
    '## 现场记录',
    '',
    '- [ ] 已核对样本授权与业务口径',
    '- [ ] 已测试正常样本和一条反例',
    '- [ ] 已记录复核结论、例外与复测条件',
    '',
  ].join('\n');
}
