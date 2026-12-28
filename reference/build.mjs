// Build/verify step: syntax-check every JS module in src/ with `node --check`.
import { readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.js') || p.endsWith('.mjs')) out.push(p);
  }
  return out;
}
const files = [...walk(join(here, 'src')), join(here, 'build.mjs'), join(here, 'server.mjs')];
let ok = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf-8' });
  if (r.status !== 0) {
    console.error('SYNTAX FAIL', f, r.stderr);
    process.exit(1);
  }
  ok++;
}
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(join(here, 'dist', 'build-manifest.json'), JSON.stringify({ checked: ok, modules: files.length }, null, 2));
console.log(`BUILD OK: ${ok} JavaScript modules passed node --check`);
