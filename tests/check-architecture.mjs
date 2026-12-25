import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skip = new Set(['node_modules', 'dist', 'coverage', '.git', '__pycache__', '.venv']);
const code = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.css', '.py', '.ps1', '.html', '.sh']);
const limit = 500;
const violations = [];
let count = 0;
let largest = { name: '', lines: 0 };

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

    for (const [, spec] of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      if ((isPureEngine || isAi || isMedia || isReducer) && /^react(?:-dom)?(?:\/|$)/.test(spec)) {
        violations.push(`${name} imports ${spec}`);
      }
      if (!spec.startsWith('.')) continue;
      const target = relative(root, resolve(folder, spec)).replaceAll('\\', '/');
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
  }
}

inspect(root);
console.log(`${count} source files checked. Largest: ${largest.name} (${largest.lines}/${limit}).`);
if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
