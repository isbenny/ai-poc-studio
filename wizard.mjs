// Step numbers describe navigation, never approval. Only explicit evidence and a verdict unlock handoff.
export function transition(target, { hasEvidence, decided, valid = true }) {
  if (!Number.isInteger(target) || target < 0 || target > 4) throw Error('未知步骤');
  if (target > 1 && !valid) return { stage: 1, reason: '请先修正工作台中的参数。' };
  if (target > 1 && !hasEvidence) return { stage: 1, reason: '请先完成一项验证任务，再进入现场验收。' };
  if (target > 2 && !decided) return { stage: 2, reason: '请先选择现场验收结果。' };
  return { stage: Math.min(3, target), report: target === 4 };
}
export const guidance = {
  shop: ['确认目标天数，试改库存或导入商品表。', '勾选需要补货的商品，或导入本批复算结果。'],
  media: ['输入选题和日期，点击「重排草稿」。', '切换渠道审阅文案，至少确认一条排期。'],
  flow: ['设置环节和演练单名称，点击「新建演练单」。', '点击「确认推进」，也可以填写原因后退回。'],
  video: ['选择素材，调整入点、出点和画幅。', '预览裁切范围，导出剪辑单或视频。'],
};
