import assert from 'node:assert/strict';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};
globalThis.window = { location: { href: 'http://localhost:5173/' } };

const calls = [];
let unloadStatus = 200;
globalThis.fetch = async (url) => {
  const target = String(url);
  calls.push(target);
  await new Promise((resolve) => setTimeout(resolve, 40));
  if (target.endsWith('/health')) {
    return { ok: true, json: async () => ({ loaded: false }) };
  }
  if (target.endsWith('/unload') && unloadStatus !== 200) {
    return { ok: false, status: unloadStatus, json: async () => ({ status: 'busy', error: { message: 'busy' } }) };
  }
  return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
};

const server = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

const model = await server.ssrLoadModule('/src/services/model-control.js');
assert.equal(model.supportsModelControl(), true);
assert.equal(model.getCachedModelLoaded(), null);
assert.equal(await model.getModelLoaded(), false);
assert.equal(model.getCachedModelLoaded(), false);

const first = model.preloadModel();
const second = model.preloadModel();
assert.equal(first, second);
const results = await Promise.all([first, second]);
assert.equal(results.filter(result => result.ok).length, 2);
assert.equal(calls.filter(url => url.endsWith('/load')).length, 1);
assert.equal(model.getCachedModelLoaded(), true);

await model.unloadModel();
assert.equal(model.getCachedModelLoaded(), false);
assert.equal(calls.filter(url => url.endsWith('/unload')).length, 1);

const third = model.preloadModel();
await third;
assert.equal(calls.filter(url => url.endsWith('/load')).length, 2);
assert.equal(model.getCachedModelLoaded(), true);

unloadStatus = 409;
const conflict = await model.unloadModel();
assert.equal(conflict.ok, false);
assert.equal(conflict.httpStatus, 409);
assert.equal(model.getCachedModelLoaded(), true);

unloadStatus = 200;
const finalUnload = await model.unloadModel();
assert.equal(finalUnload.ok, true);
assert.equal(model.getCachedModelLoaded(), false);

console.log('model lifecycle tests passed: load dedupe, cache, 409 conflict, unload, reload');
await server.close();
