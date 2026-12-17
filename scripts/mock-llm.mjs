import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const port = Number(process.env.MOCK_LLM_PORT || 8080);
const requestLog = process.env.MOCK_LLM_LOG || path.join(process.cwd(), 'mock-llm-requests.json');
let loaded = true;
let loads = 0;
let unloads = 0;
const requests = [];

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const readBody = (req) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', chunk => { body += chunk; if (body.length > 20_000_000) reject(new Error('body too large')); });
  req.on('end', () => resolve(body));
  req.on('error', reject);
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return json(res, 200, {
      status: 'ok', max_context: 524288, model: 'Qwen4-35B-A3B-Mock',
      images: true, api_key: false, loaded, loading: false, loads, unloads, service: 'basalt', percent: null, swap: null,
    });
  }
  if (req.method === 'GET' && url.pathname === '/v1/models') {
    return json(res, 200, { object: 'list', data: [{ id: 'Qwen4-35B-A3B-Mock', object: 'model', loaded }] });
  }
  if (req.method === 'POST' && url.pathname === '/unload') {
    loaded = false;
    unloads++;
    return json(res, 200, { status: 'unloaded', unloads });
  }
  if (req.method === 'POST' && url.pathname === '/load') {
    loaded = true;
    loads++;
    return json(res, 200, { status: 'loaded', loads });
  }
  if (req.method === 'POST' && url.pathname === '/v1/chat/completions') {
    const raw = await readBody(req);
    let body = {};
    try { body = JSON.parse(raw); } catch {}
    requests.push({ at: new Date().toISOString(), body });
    fs.writeFileSync(requestLog, JSON.stringify(requests, null, 2));
    const turn = requests.length;
    const text = `The road ahead is quiet. A cool wind carries woodsmoke from Thornwall's chimneys. Mock turn ${turn} ends with the question hanging in the air.`;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    const chunk = (content) => res.write(`data: ${JSON.stringify({
      id: `mock-${turn}`, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000),
      model: 'Qwen4-35B-A3B-Mock', choices: [{ index: 0, delta: { content }, finish_reason: null }],
    })}\n\n`);
    const words = text.split(' ');
    for (let i = 0; i < words.length; i += 4) {
      chunk(`${words.slice(i, i + 4).join(' ')} `);
    }
    res.write(`data: ${JSON.stringify({
      id: `mock-${turn}`, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000),
      model: 'Qwen4-35B-A3B-Mock', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
    })}\n\n`);
    res.write('data: [DONE]\n\n');
    return res.end();
  }
  return json(res, 404, { error: { message: 'not found' } });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[mock-llm] listening on 127.0.0.1:${port}; request log ${requestLog}`);
});
