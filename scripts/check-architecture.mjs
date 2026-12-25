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
    if (lines > limit) violations.push(name + ' has ' + lines + ' lines');
    if (!name.startsWith('src/')) continue;
    const isModel = /^src\/(model|engine|context\/reducers)\//.test(name);
    const isPresenter = name.startsWith('src/presenters/');
    if (!isModel && !isPresenter) continue;
    for (const [, spec] of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      if (isModel && /^react(?:-dom)?(?:\/|$)/.test(spec)) violations.push(name + ' imports ' + spec);
      if (!spec.startsWith('.')) continue;
      const target = relative(root, resolve(folder, spec)).replaceAll('\\', '/');
      if (/^src\/(components|views)\//.test(target) || (isModel && target.startsWith('src/presenters/'))) {
        violations.push(name + ' depends on ' + target);
      }
    }
  }
}

inspect(root);
console.log(count + ' source files checked. Largest: ' + largest.name + ' (' + largest.lines + '/' + limit + ').');
if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
