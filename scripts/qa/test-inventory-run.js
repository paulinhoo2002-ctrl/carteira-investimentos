#!/usr/bin/env node
// Executa, um a um e sequencialmente, os arquivos de teste que NÃO estão na cadeia npm test.
// Arquivos com sinal de ambiente externo/produção/Firebase são bloqueados e não são executados.
// Uso: node scripts/qa/test-inventory-run.js <saida.json> [--only <caminho>] [--timeout-ms 240000]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { build } = require('./test-inventory.js');

const ROOT = path.resolve(__dirname, '..', '..');
const out = process.argv[2];
const onlyIdx = process.argv.indexOf('--only');
const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;
const tIdx = process.argv.indexOf('--timeout-ms');
const timeout = tIdx > -1 ? Number(process.argv[tIdx + 1]) : 240000;

// Decisões por arquivo, tomadas por inspeção do comportamento efetivo (ver test-inventory-decisions.json).
// Sem decisão, o arquivo roda por padrão: palavras como "firebase" ou "product" não bloqueiam mais.
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));

function blocked(item) {
  const d = DECISIONS[item.PATH];
  if (!d) return null;
  if (d.RUN_POLICY === 'blocked') return { status: 'BLOCKED_ENVIRONMENT', reason: d.JUSTIFICATION };
  if (d.RUN_POLICY === 'probe-manual') return { status: 'PROBE_MANUAL_NOT_GATE', reason: d.JUSTIFICATION };
  return null;
}

function parseSummary(text) {
  const grab = k => { const m = text.match(new RegExp('^ℹ ' + k + ' (\\d+)$', 'm')); return m ? Number(m[1]) : null; };
  return { tests: grab('tests'), pass: grab('pass'), fail: grab('fail'), cancelled: grab('cancelled'), skipped: grab('skipped') };
}

function runOne(file) {
  const t0 = Date.now();
  const useTap = true;
  const args = useTap ? ['--test', '--test-concurrency=1', file] : [file];
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  const text = `${r.stdout || ''}\n${r.stderr || ''}`;
  const s = parseSummary(text);
  let status;
  if (r.error && r.error.code === 'ETIMEDOUT') status = 'TIMEOUT';
  else if (s.tests === null) status = r.status === 0 ? 'PASS_NO_TAP' : 'ERROR_NO_TAP';
  else if (r.status === 0 && (s.fail || 0) === 0) status = 'PASS';
  else status = 'FAIL';
  return { status, exit: r.status, seconds, ...s, tail: text.trim().split('\n').slice(-3).join(' | ').slice(0, 300) };
}

function main() {
  const inv = build();
  // --skip-from <resultados.json>: não repete arquivos já registrados em execução anterior.
  const skipIdx = process.argv.indexOf('--skip-from');
  const prior = skipIdx > -1 ? JSON.parse(fs.readFileSync(process.argv[skipIdx + 1], 'utf8')).byFile : {};
  const targets = inv.items.filter(i => i.KIND === 'test' && !i.EXECUTED_BY_TEST_CHAIN && !prior[i.PATH] && (!only || i.PATH === only));
  const res = { generatedAt: new Date().toISOString(), byFile: {} };
  for (const item of targets) {
    const why = blocked(item);
    if (why) {
      res.byFile[item.PATH] = why;
      continue;
    }
    res.byFile[item.PATH] = runOne(item.PATH);
    fs.writeFileSync(out, JSON.stringify(res, null, 2));
    console.log(`${res.byFile[item.PATH].status} ${item.PATH}`);
  }
  fs.writeFileSync(out, JSON.stringify(res, null, 2));
  const tally = {};
  for (const r of Object.values(res.byFile)) tally[r.status] = (tally[r.status] || 0) + 1;
  console.log(JSON.stringify(tally));
}

main();
