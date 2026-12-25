import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const storage = new Map();
const makeStorage = () => ({
  getItem: (key) => (storage.has(String(key)) ? storage.get(String(key)) : null),
  setItem: (key, value) => { storage.set(String(key), String(value)); },
  removeItem: (key) => { storage.delete(String(key)); },
  clear: () => storage.clear(),
  key: (index) => Array.from(storage.keys())[index] ?? null,
  get length() { return storage.size; },
});

globalThis.localStorage = makeStorage();
globalThis.sessionStorage = makeStorage();
if (!globalThis.window) {
  globalThis.window = {
    location: { href: 'http://localhost:5173/' },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
}
if (!globalThis.document) {
  globalThis.document = {
    addEventListener() {},
    removeEventListener() {},
    documentElement: { setAttribute() {}, style: {} },
    body: { appendChild() {}, style: {} },
    hidden: false,
  };
}

function listModules(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listModules(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const root = process.cwd();
const modules = ['app', 'engine', 'ai', 'media']
  .flatMap(dir => listModules(path.join(root, dir)))
  .map(file => path.relative(root, file).replace(/\\/g, '/'))
  .filter(file => file !== 'app/main.jsx')
  .sort();

const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

const failures = [];
for (const file of modules) {
  try {
    const loaded = await server.ssrLoadModule(`/${file}`);
    assert.ok(loaded && typeof loaded === 'object');
    console.log(`PASS ${file}`);
  } catch (err) {
    failures.push({ file, message: err?.message || String(err) });
    console.log(`FAIL ${file}: ${err?.message || err}`);
  }
}

await server.close();
console.log(`\n${modules.length - failures.length}/${modules.length} modules loaded cleanly`);
if (failures.length > 0) {
  console.error('Module load failures:', failures);
  process.exitCode = 1;
}
