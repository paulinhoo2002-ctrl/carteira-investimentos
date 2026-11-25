#!/usr/bin/env node
// Inventário de cobertura de testes (SM189.79A.1). Somente leitura do repositório.
// Gera docs/ai/TEST_INVENTORY.json e docs/ai/TEST_INVENTORY.md.
// Uso: node scripts/qa/test-inventory.js [--results <arquivo.json>]
//   --results: resultados de execução por arquivo (produzidos por scripts/qa/test-inventory-run.js).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const TESTS_DIR = path.join(ROOT, 'tests');
const TEST_RE = /\.test\.js$|\.spec\.js$|\.browser\.test\.js$|\.smoke\.test\.js$/;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const rel = p => path.relative(ROOT, p).split(path.sep).join('/');

function scripts() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts || {};
}

// Scripts npm alcançáveis a partir de "test" (npm run X, npm test, npm.cmd run X).
function reachableFromTest(scr) {
  const seen = new Set();
  const stack = ['test'];
  while (stack.length) {
    const k = stack.pop();
    if (seen.has(k) || !(k in scr)) continue;
    seen.add(k);
    for (const m of scr[k].matchAll(/npm(?:\.cmd)?\s+(?:run(?:-script)?\s+)?([A-Za-z0-9:_\-]+)/g)) stack.push(m[1]);
    for (const m of scr[k].matchAll(/npm(?:\.cmd)?\s+test\b/g)) stack.push('test');
  }
  return seen;
}

function filesOf(cmd) {
  return [...new Set([...cmd.matchAll(/tests\/[A-Za-z0-9_.\-\/]+\.js/g)].map(m => m[0]))];
}

function purposeOf(src) {
  const first = src.split(/\r?\n/).find(l => /^\s*\/\/\s*\S/.test(l) || /^\s*\/\*\*?\s*\S/.test(l));
  if (first) return first.replace(/^\s*(\/\/|\/\*\*?)\s*/, '').replace(/\s*\*\/\s*$/, '').trim().slice(0, 160);
  const t = src.match(/^\s*(?:test|describe)\(\s*['"`]([^'"`]{3,160})['"`]/m);
  return t ? `Testes: ${t[1]}` : '';
}

function isExecutableTest(src) {
  return /require\(['"]node:test['"]\)|from ['"]node:test['"]|\btest\(\s*['"`]/.test(src);
}

function externalSignals(src) {
  const sig = [];
  if (/firebase/i.test(src)) sig.push('firebase');
  if (/googleapis|apis\.google|identitytoolkit/i.test(src)) sig.push('google-api');
  if (/brapi|yahoo|bcb\.gov|bcdata|cvm\.gov|b3\.com/i.test(src)) sig.push('market-data-network');
  if (/https?:\/\/(?!localhost|127\.0\.0\.1)/i.test(src)) sig.push('external-url');
  return sig;
}

function build() {
  const scr = scripts();
  const reach = reachableFromTest(scr);
  const direct = new Map(); // file -> [script names]
  for (const [name, cmd] of Object.entries(scr)) {
    for (const f of filesOf(cmd)) {
      if (!direct.has(f)) direct.set(f, []);
      direct.get(f).push(name);
    }
  }
  const all = walk(path.join(ROOT, 'tests')).map(rel).sort();
  const items = all.map(file => {
    const abs = path.join(ROOT, file);
    const src = fs.readFileSync(abs, 'utf8');
    const isHelper = /\/helpers\//.test(file) || /\/fixtures\//.test(file) || !isExecutableTest(src);
    const subKind = /\/qa-probes\//.test(file) || /\/_probe/.test(file) ? 'probe' : (/\.guard\.js$/.test(file) ? 'guard' : '');
    const scriptsHit = direct.get(file) || [];
    const viaTest = scriptsHit.some(s => reach.has(s));
    return {
      PATH: file,
      PURPOSE: purposeOf(src),
      KIND: isHelper ? 'helper' : 'test',
      SUBKIND: subKind,
      BROWSER: /chromium|playwright/.test(src),
      EXTERNAL_SIGNALS: externalSignals(src),
      CURRENT_COMMAND: scriptsHit.map(s => `npm run ${s}`),
      EXECUTED_BY_TEST_CHAIN: viaTest,
      EXECUTED_BY: scriptsHit.length ? scriptsHit : [],
      LINES: src.split(/\r?\n/).length,
    };
  });
  return { generatedFor: 'SM189.79A.1', counts: summarize(items), items, scripts: Object.keys(scr).length, chainScripts: [...reach].sort() };
}

function summarize(items) {
  const tests = items.filter(i => i.KIND === 'test');
  return {
    filesDiscovered: items.length,
    helpers: items.filter(i => i.KIND === 'helper').length,
    testFiles: tests.length,
    probes: items.filter(i => i.SUBKIND === 'probe').length,
    guards: items.filter(i => i.SUBKIND === 'guard').length,
    executedByNpmTestTransitive: items.filter(i => i.EXECUTED_BY_TEST_CHAIN).length,
    executedByOtherScriptsOnly: items.filter(i => !i.EXECUTED_BY_TEST_CHAIN && i.EXECUTED_BY.length).length,
    notExecutedByAnyScript: items.filter(i => !i.EXECUTED_BY.length && i.KIND !== 'helper').length,
    browserFiles: items.filter(i => i.BROWSER).length,
    externalSignalFiles: items.filter(i => i.EXTERNAL_SIGNALS.length).length,
  };
}

function merge(inv, resultsPath) {
  if (!resultsPath || !fs.existsSync(resultsPath)) return inv;
  const res = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
  for (const it of inv.items) {
    const r = res.byFile[it.PATH];
    if (r) Object.assign(it, { CURRENT_STATUS: r.status, CURRENT_TESTS: r.tests, CURRENT_PASS: r.pass, CURRENT_FAIL: r.fail, CURRENT_SECONDS: r.seconds });
  }
  inv.resultsFrom = res.generatedAt;
  return inv;
}

function main() {
  const idx = process.argv.indexOf('--results');
  const resultsPath = idx > -1 ? process.argv[idx + 1] : null;
  const inv = merge(build(), resultsPath);
  const outDir = path.join(ROOT, 'docs', 'ai');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'TEST_INVENTORY.json'), JSON.stringify(inv, null, 2) + '\n');
  const lines = [
    '# Inventário de testes (SM189.79A.1)',
    '',
    'Gerado por `scripts/qa/test-inventory.js`. Fonte: `package.json` e árvore `tests/`.',
    '',
    '## Contagens',
    '',
    ...Object.entries(inv.counts).map(([k, v]) => `- ${k}: ${v}`),
    '',
    '## Arquivos',
    '',
    '| PATH | KIND | executado pela cadeia npm test | scripts | browser | sinais externos |',
    '| --- | --- | --- | --- | --- | --- |',
    ...inv.items.map(i => `| ${i.PATH} | ${i.KIND} | ${i.EXECUTED_BY_TEST_CHAIN ? 'sim' : 'não'} | ${i.EXECUTED_BY.join(', ') || '—'} | ${i.BROWSER ? 'sim' : 'não'} | ${i.EXTERNAL_SIGNALS.join(', ') || '—'} |`),
    '',
  ];
  fs.writeFileSync(path.join(outDir, 'TEST_INVENTORY.md'), lines.join('\n'));
  console.log(JSON.stringify(inv.counts, null, 2));
}

if (require.main === module) main();
module.exports = { build, reachableFromTest };
