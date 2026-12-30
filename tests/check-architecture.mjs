import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skip = new Set(['node_modules', 'dist', 'coverage', '.git', '__pycache__', '.venv']);
const code = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.css', '.py', '.ps1', '.html', '.sh']);
const limit = 500;
const violations = [];
const acyclicGraph = new Map();
let count = 0;
let largest = { name: '', lines: 0 };

function resolveLocalFile(folder, spec) {
  const base = resolve(folder, spec);
  for (const cand of [base, `${base}.js`, `${base}.jsx`, `${base}.mjs`, join(base, 'index.js')]) {
    if (existsSync(cand)) return relative(root, cand).replaceAll('\\', '/');
  }
  return relative(root, base).replaceAll('\\', '/');
}

function inspect(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = join(folder, entry.name);
    if (entry.isDirectory() && !skip.has(entry.name)) inspect(file);
    if (!entry.isFile() || !code.has(extname(file).toLowerCase())) continue;
    const name = relative(root, file).replaceAll('\\', '/');
    const source = readFileSync(file, 'utf8');
    const lines = source ? source.split(/\r\n|\n|\r/).length - Number(/[\r\n]$/.test(source)) : 0;
    count++;
    if (lines > largest.lines) largest = { name, lines };
    if (lines > limit) violations.push(`${name} has ${lines} lines (limit ${limit})`);

    const isPureEngine = name.startsWith('engine/');
    const isAi = name.startsWith('ai/');
    const isMedia = name.startsWith('media/');
    const isReducer = name.startsWith('app/state/reducers/');
    const isPresenter = name.startsWith('app/presenters/');
    if (!isPureEngine && !isAi && !isMedia && !isReducer && !isPresenter) continue;

    const deps = [];
    for (const [, spec] of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      if ((isPureEngine || isAi || isMedia || isReducer) && /^react(?:-dom)?(?:\/|$)/.test(spec)) {
        violations.push(`${name} imports ${spec}`);
      }
      if (!spec.startsWith('.')) continue;
      const target = resolveLocalFile(folder, spec);
      if (isMedia || isReducer) deps.push(target);
      if (isPureEngine && /^app\//.test(target) && !/^app\/state\/reducer(?:\.js)?$/.test(target)) {
        violations.push(`${name} depends on UI layer ${target}`);
      }
      if ((isAi || isMedia) && /^app\//.test(target)) violations.push(`${name} depends on UI layer ${target}`);
      if (isReducer && /^app\/(components|views|presenters)\//.test(target)) {
        violations.push(`${name} depends on ${target}`);
      }
      if (isPresenter && /^app\/(components|views)\//.test(target)) {
        violations.push(`${name} depends on ${target}`);
      }
    }
    if (isMedia || isReducer) acyclicGraph.set(name, deps);
  }
}

function checkCycles(graph) {
  const visited = new Set();
  const stack = new Set();
  function dfs(node, path) {
    if (stack.has(node)) {
      const idx = path.indexOf(node);
      violations.push(`Import cycle detected: ${[...path.slice(idx), node].join(' -> ')}`);
      return;
    }
    if (visited.has(node)) return;
    visited.add(node);
    stack.add(node);
    for (const next of (graph.get(node) || [])) {
      if (graph.has(next)) dfs(next, [...path, node]);
    }
    stack.delete(node);
  }
  for (const node of graph.keys()) dfs(node, []);
}

inspect(root);
checkCycles(acyclicGraph);
console.log(`${count} source files checked. Largest: ${largest.name} (${largest.lines}/${limit}).`);
if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
