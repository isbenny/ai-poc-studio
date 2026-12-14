import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { scenes, instruction, verify } from './core.mjs';
const host = '127.0.0.1:17862';
const ollama = 'http://127.0.0.1:11434/api/';
const files = {
  '/index.html': 'text/html',
  '/style.css': 'text/css',
  '/app.mjs': 'text/javascript',
  '/core.mjs': 'text/javascript',
  '/mark.svg': 'image/svg+xml',
};
let busy = false;
async function models() {
  const response = await fetch(ollama + 'tags', {
    signal: AbortSignal.timeout(4000),
    redirect: 'error',
  });
  const { models } = await response.json();
  return models
    .map((m) => m.name)
    .filter((n) => /^[\w./:-]{1,128}$/.test(n) && !/(embed|bge-|cloud|remote)/i.test(n));
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  const send = (code, data = {}) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  const url = req.url === '/' ? '/index.html' : req.url;
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
    return send(403);
  try {
    if (req.method === 'GET' && Object.hasOwn(files, url)) {
      const data = await readFile(new URL('.' + url, import.meta.url));
      res.setHeader('Content-Type', files[url] + '; charset=utf-8');
      return res.end(data);
    }
    if (req.method === 'GET' && url === '/api/models') return send(200, { models: await models() });
    if (req.method !== 'POST' || url !== '/api/run') return send(404);
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
      return send(403);
    let body = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      body += part;
      if (body.length > 12000) return send(413);
    }
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return send(400);
    }
    const { scene, model, text } = payload || {};
    if (
      !Object.hasOwn(scenes, scene) ||
      typeof scene !== 'string' ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 1200
    )
      return send(400);
    if (busy) return send(429);
    busy = true;
    try {
      if (!(await models()).includes(model)) return send(400);
      const fields = scenes[scene].fields;
      const cancel = new AbortController();
      res.once('close', () => cancel.abort());
      const signal = AbortSignal.any([AbortSignal.timeout(210000), cancel.signal]);
      const info = await fetch(ollama + 'show', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model }),
      });
      const meta = await info.json();
      if (!info.ok || meta.remote_host || meta.remote_model || !meta.model_info) return send(400);
      const r = await fetch(ollama + 'chat', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          think: false,
          messages: [
            { role: 'system', content: instruction(scene) },
            { role: 'user', content: text },
          ],
          format: {
            type: 'object',
            properties: Object.fromEntries(fields.map((k) => [k, { type: 'string' }])),
            required: fields,
            additionalProperties: false,
          },
          options: { temperature: 0, num_ctx: 4096, num_predict: 384 },
        }),
      });
      if (!r.ok) return send(502);
      const answer = JSON.parse((await r.json()).message.content);
      send(200, verify(scene, text, answer));
    } finally {
      busy = false;
    }
  } catch {
    send(503);
  }
});
server.listen(17862, '127.0.0.1', () => console.log('PoC Studio   http://' + host + '   Ctrl+C 停止'));
