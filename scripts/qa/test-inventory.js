#!/usr/bin/env node
// Inventário de cobertura de testes (SM189.79A.1). Somente leitura do repositório.
// Gera docs/ai/TEST_INVENTORY.json, docs/ai/TEST_INVENTORY.md e, com --write-chain, scripts/qa/complementary-chain.json.
// Uso: node scripts/qa/test-inventory.js [--results a.json,b.json] [--baseline base.json] [--write-chain]
//   --results : resultados de execução (scripts/qa/test-inventory-run.js). Vários arquivos separados por vírgula; os últimos prevalecem.
//   --baseline: status no checkpoint de referência por caminho: { "byPath": { "tests/x.js": "PASS|FAIL|..." } }.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { parseStrictJSON } = require('./test-execution-approval-core.js');

const ROOT = path.resolve(__dirname, '..', '..');
const DECISIONS_PATH = path.join(__dirname, 'test-inventory-decisions.json');
const CHAIN_PATH = path.join(__dirname, 'complementary-chain.json');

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
  return parseStrictJSON(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'), 'PACKAGE').scripts || {};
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
  if (/firebase/i.test(src)) sig.push('firebase-texto');
  if (/googleapis|apis\.google|identitytoolkit/i.test(src)) sig.push('google-api-texto');
  if (/brapi|yahoo|bcb\.gov|bcdata|cvm\.gov|b3\.com/i.test(src)) sig.push('fonte-mercado-texto');
  if (/https?:\/\/(?!localhost|127\.0\.0\.1)/i.test(src)) sig.push('url-externa-texto');
  return sig;
}

function build() {
  const scr = scripts();
  const reach = reachableFromTest(scr);
  const direct = new Map(); // arquivo -> [nomes de script]
  for (const [name, cmd] of Object.entries(scr)) {
    for (const f of filesOf(cmd)) {
      if (!direct.has(f)) direct.set(f, []);
      direct.get(f).push(name);
    }
  }
  const decisions = parseStrictJSON(fs.readFileSync(DECISIONS_PATH, 'utf8'), 'DECISIONS');
  const all = walk(path.join(ROOT, 'tests')).map(rel).sort();
  const items = all.map(file => {
    const abs = path.join(ROOT, file);
    const src = fs.readFileSync(abs, 'utf8');
    const d = decisions[file] || {};
    const subKind = /\/qa-probes\//.test(file) || /\/_probe/.test(file) ? 'probe' : (/\.guard\.js$/.test(file) ? 'guard' : '');
    const scriptsHit = direct.get(file) || [];
    const viaTest = scriptsHit.some(s => reach.has(s));
    // Um arquivo declarado generated-chain pode executar asserts no topo sem node:test.
    // Exigir decisão explícita, alcance por npm test e runner/asserts reais evita
    // promover helpers apenas por extensão ou nome.
    const generatedChainTest = d.RUN_POLICY === 'generated-chain' && viaTest
      && /^#!\/usr\/bin\/env node\r?\n\/\/ THIS FILE IS AUTO-GENERATED/m.test(src)
      && /\bconst\s+assert\s*=\s*require\(['"]node:assert\/strict['"]\)/.test(src)
      && /\bfunction\s+runTests\s*\(/.test(src)
      && /\brunTests\s*\(\s*\)\s*;\s*$/.test(src);
    const isHelper = /\/helpers\//.test(file) || /\/fixtures\//.test(file) || (!isExecutableTest(src) && !generatedChainTest);
    return {
      PATH: file,
      PURPOSE: purposeOf(src),
      KIND: isHelper ? 'helper' : 'test',
      SUBKIND: subKind,
      BROWSER: /chromium|playwright/.test(src),
      EXTERNAL_SIGNALS: externalSignals(src),
      CURRENT_COMMAND: scriptsHit.map(s => `npm run ${s}`),
      EXECUTED_BY_TEST_CHAIN: viaTest,
      EXECUTED_BY: scriptsHit,
      RUN_POLICY: viaTest ? 'chain' : (d.RUN_POLICY || 'run'),
      JUSTIFICATION: d.JUSTIFICATION || '',
      LINES: src.split(/\r?\n/).length,
    };
  });
  return { generatedFor: 'SM189.79A.1', scripts: Object.keys(scr).length, chainScripts: [...reach].sort(), items };
}

// Classificação A–G. Regras explícitas; D (histórico com equivalência comprovada) exige evidência registrada e nenhuma é aceita automaticamente.
function classify(it) {
  if (it.EXECUTED_BY_TEST_CHAIN) return 'A';
  if (it.SUBKIND === 'probe' || it.RUN_POLICY === 'probe-manual') return 'E';
  if (it.KIND === 'helper') return 'E';
  if (it.RUN_POLICY === 'blocked') return 'C';
  const s = it.CURRENT_STATUS;
  if (!s) return 'G';
  if (s === 'PASS') return 'B';
  if (s === 'FAIL' || s === 'TIMEOUT') return 'F';
  return 'G';
}

const DESTINATION = {
  A: 'npm test (gate oficial)',
  B: 'cadeia complementar test:complementar (scripts/qa/complementary-chain.json)',
  C: 'ambiente externo: não executado localmente; requisito documentado',
  D: 'histórico com equivalência comprovada (nenhum automático)',
  E: 'suporte: helper, fixture ou sonda manual (não é gate)',
  F: 'ativo com falha: permanece ativo; correção pendente, não transferir para cadeia opcional',
  G: 'não classificado',
};

function merge(inv, resultsArg, baselineArg) {
  const byFile = {};
  let generatedAt = null;
  for (const p of (resultsArg || '').split(',').filter(Boolean)) {
    if (!fs.existsSync(p)) continue;
    const res = JSON.parse(fs.readFileSync(p, 'utf8'));
    Object.assign(byFile, res.byFile);
    generatedAt = res.generatedAt || generatedAt;
  }
  const base = baselineArg && fs.existsSync(baselineArg) ? JSON.parse(fs.readFileSync(baselineArg, 'utf8')).byPath : {};
  for (const it of inv.items) {
    const r = byFile[it.PATH];
    if (r) Object.assign(it, { CURRENT_STATUS: r.status, CURRENT_TESTS: r.tests ?? null, CURRENT_PASS: r.pass ?? null, CURRENT_FAIL: r.fail ?? null, CURRENT_SECONDS: r.seconds ?? null, CURRENT_REASON: r.reason || null });
    it.BASELINE_STATUS = base[it.PATH] || (it.EXECUTED_BY_TEST_CHAIN ? 'NAO_MEDIDO_CHAIN' : 'NAO_MEDIDO');
    it.CATEGORY = classify(it);
    it.RECOMMENDED_DESTINATION = DESTINATION[it.CATEGORY];
    it.EXECUTION_STATUS = it.EXECUTED_BY_TEST_CHAIN ? 'EXECUTADO_PELO_NPM_TEST' : (it.CURRENT_STATUS || 'NAO_EXECUTADO');
    it.DEPENDENCIES = [...(it.BROWSER ? ['navegador'] : []), ...it.EXTERNAL_SIGNALS];
  }
  inv.resultsFrom = generatedAt;
  return inv;
}

function summarize(items) {
  const cat = c => items.filter(i => i.CATEGORY === c).length;
  const tests = items.filter(i => i.KIND === 'test');
  const s = {
    TOTAL_FILES: items.length,
    HELPERS_NON_CHAIN: items.filter(i => i.KIND === 'helper' && !i.EXECUTED_BY_TEST_CHAIN).length,
    EXECUTABLE_TEST_FILES: tests.length,
    PROBES: items.filter(i => i.SUBKIND === 'probe').length,
    GUARD_FILES_KIND_TEST: items.filter(i => i.SUBKIND === 'guard' && i.KIND === 'test').length,
    OFFICIAL_CHAIN_FILES: items.filter(i => i.CATEGORY === 'A').length,
    COMPLEMENTARY_CHAIN_FILES: items.filter(i => i.CATEGORY === 'B').length,
    HISTORICAL_FILES: items.filter(i => i.CATEGORY === 'D').length,
    EXTERNAL_FILES: items.filter(i => i.CATEGORY === 'C').length,
    FAILING_ACTIVE_FILES: items.filter(i => i.CATEGORY === 'F').length,
    HELPERS_E_PROBES: items.filter(i => i.CATEGORY === 'E').length,
    UNCLASSIFIED_FILES: items.filter(i => i.CATEGORY === 'G').length,
  };
  const check = Object.values({ A: cat('A'), B: cat('B'), C: cat('C'), D: cat('D'), E: cat('E'), F: cat('F'), G: cat('G') }).reduce((a, b) => a + b, 0);
  s.CATEGORY_SUM_EQUALS_TOTAL = check === items.length;
  s.UNIQUE_PATHS = new Set(items.map(i => i.PATH)).size === items.length;
  return s;
}

function main() {
  const args = process.argv;
  const idx = args.indexOf('--results');
  const bIdx = args.indexOf('--baseline');
  const inv = merge(build(), idx > -1 ? args[idx + 1] : null, bIdx > -1 ? args[bIdx + 1] : null);
  inv.summary = summarize(inv.items);
  const outDir = path.join(ROOT, 'docs', 'ai');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'TEST_INVENTORY.json'), JSON.stringify(inv, null, 2) + '\n');
  const lines = [
    '# Inventário de testes (SM189.79A.1)',
    '',
    'Gerado por `scripts/qa/test-inventory.js`. Fonte: `package.json`, árvore `tests/`, decisões em `scripts/qa/test-inventory-decisions.json` e resultados de execução.',
    '',
    '## Contagens',
    '',
    ...Object.entries(inv.summary).map(([k, v]) => `- ${k}: ${v}`),
    '',
    '## Arquivos',
    '',
    '| PATH | CATEGORY | EXECUTED_BY | CURRENT_COMMAND | EXECUTION_STATUS | BASELINE_STATUS | CURRENT_STATUS | DEPENDENCIES | RECOMMENDED_DESTINATION | JUSTIFICATION |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...inv.items.map(i => `| ${i.PATH} | ${i.CATEGORY} | ${i.EXECUTED_BY.join(', ') || '—'} | ${i.CURRENT_COMMAND.join(', ') || '—'} | ${i.EXECUTION_STATUS} | ${i.BASELINE_STATUS} | ${i.CURRENT_STATUS || '—'} | ${i.DEPENDENCIES.join(', ') || '—'} | ${i.RECOMMENDED_DESTINATION} | ${(i.JUSTIFICATION || i.PURPOSE || '').replace(/\|/g, '/')} |`),
    '',
  ];
  fs.writeFileSync(path.join(outDir, 'TEST_INVENTORY.md'), lines.join('\n'));
  if (args.includes('--write-chain')) {
    const chain = inv.items.filter(i => i.CATEGORY === 'B').map(i => i.PATH).sort();
    fs.writeFileSync(CHAIN_PATH, JSON.stringify({ description: 'Cadeia complementar: testes ativos aprovados fora da cadeia npm test. Executada sequencialmente por scripts/qa/run-complementary.js.', files: chain }, null, 2) + '\n');
  }
  console.log(JSON.stringify(inv.summary, null, 2));
}

if (require.main === module) main();
module.exports = { build, classify, summarize, reachableFromTest };
