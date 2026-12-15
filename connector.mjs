import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { tools } from './scenarios.mjs';
const schemas = {
  check_flow: [
    '按从零编号的 stage 校验下一步或退回，不写入审批系统。',
    {
      steps: { type: 'array', items: { type: 'string' } },
      stage: { type: 'integer' },
      action: { type: 'string', enum: ['next', 'back'] },
      reason: { type: 'string' },
    },
  ],
  plan_clip: [
    '校验单段视频入出点（秒）和画幅，返回渲染计划，不读取视频。',
    {
      start: { type: 'number' },
      end: { type: 'number' },
      duration: { type: 'number' },
      ratio: { enum: ['16:9', '9:16', '1:1'], type: 'string' },
      mute: { type: 'boolean' },
    },
  ],
  plan_posts: [
    '按选题和 YYYY-MM-DD 日期生成三渠道排期草稿，不发布。',
    { topic: { type: 'string' }, date: { type: 'string' } },
  ],
  review_stock: [
    '每行依次为 SKU、7 天销量、可用、在途。按目标天数计算缺口，不下单。',
    {
      rows: {
        type: 'array',
        items: { type: 'array', minItems: 4, maxItems: 4, items: { type: ['string', 'integer'] } },
      },
      days: { type: 'integer' },
    },
  ],
};
const list = Object.entries(schemas).map(([name, [description, properties]]) => ({
  name,
  description,
  inputSchema: {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
}));
function handle({ method, params, id }) {
  if (id === undefined) return;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize')
    return ok({
      protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(
        params?.protocolVersion,
      )
        ? params.protocolVersion
        : '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'poc-studio', version: '0.5.0' },
    });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: list });
  if (method === 'tools/call' && typeof params?.name === 'string' && Object.hasOwn(tools, params.name)) {
    try {
      return ok({
        content: [{ type: 'text', text: JSON.stringify(tools[params.name](params.arguments)) }],
      });
    } catch (e) {
      return ok({ isError: true, content: [{ type: 'text', text: e.message }] });
    }
  }
  return {
    jsonrpc: '2.0',
    id,
    error: { code: method === 'tools/call' ? -32602 : -32601, message: 'Unsupported request' },
  };
}
if (process.argv[2] === '--config') {
  console.log(
    JSON.stringify(
      {
        mcpServers: {
          'poc-studio': {
            type: 'stdio',
            command: process.execPath,
            args: [fileURLToPath(import.meta.url)],
          },
        },
      },
      null,
      2,
    ),
  );
} else {
  for await (const line of createInterface({ input: process.stdin })) {
    try {
      if (line.length > 131072) throw Error();
      const response = handle(JSON.parse(line));
      if (response) console.log(JSON.stringify(response));
    } catch {
      console.log(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid input' } }),
      );
    }
  }
}
