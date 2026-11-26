#!/usr/bin/env node
// Cadeia complementar (SM189.79A.1 Fase 7): executa, um a um e sequencialmente, os testes ativos
// aprovados que estão fora da cadeia npm test. Lista em scripts/qa/complementary-chain.json.
// Não repete arquivos da cadeia oficial. Falha se qualquer arquivo não passar.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./test-inventory.js');
const { decide } = require('./test-execution-policy.js');
const { runOne } = require('./test-runner-policy.js');

function main() {
  const root = path.resolve(__dirname, '..', '..');
  const { files } = JSON.parse(fs.readFileSync(path.join(__dirname, 'complementary-chain.json'), 'utf8'));
  const approvals = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-execution-approvals.json'), 'utf8')).approvals || {};
  const decisions = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));
  const timeout = 240000;

  if (!Array.isArray(files) || files.length === 0) throw new Error('COMPLEMENTARY_CHAIN_EMPTY_OR_INVALID.');
  const inventory = new Map(build().items.map(item => [item.PATH, item]));
  const seen = new Set();
  const rejected = [];
  for (const file of files) {
    const item = inventory.get(file);
    if (seen.has(file)) rejected.push(`${file}: duplicate`);
    seen.add(file);
    if (!item || item.KIND !== 'test' || item.EXECUTED_BY_TEST_CHAIN) {
      rejected.push(`${file}: not an active test outside npm test`);
      continue;
    }
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const permission = decide(file, source, { approvals, decisions });
    if (permission.action !== 'RUN') rejected.push(`${file}: ${permission.reason}`);
  }
  if (rejected.length) {
    console.error('COMPLEMENTARY_PREFLIGHT_DENIED; no tests executed:');
    for (const reason of rejected) console.error(`DENIED ${reason}`);
    process.exitCode = 1;
    return;
  }

  const failures = [];
  const blocked = [];
  const t0 = Date.now();
  for (const file of files) {
    const result = runOne(file, timeout, null, root, approvals[file].SHA256);
    const ok = result.status === 'PASS';
    console.log(`${result.status} ${file} tests=${result.tests} pass=${result.pass} fail=${result.fail} skipped=${result.skipped} cancelled=${result.cancelled}`);
    if (!ok) console.log(result.tail);
    if (result.status === 'BLOCKED_ISOLATION') blocked.push(file);
    else if (!ok) failures.push(file);
  }
  const seconds = Math.round((Date.now() - t0) / 1000);
  console.log(`cadeia complementar: ${files.length - failures.length - blocked.length}/${files.length} aprovados, ${blocked.length} bloqueados por isolamento, ${failures.length} falhas em ${seconds}s`);
  if (blocked.length) {
    console.log('BLOQUEADOS: executor isolado indisponível; nenhum arquivo de teste foi executado.');
    process.exitCode = 2;
  }
  if (failures.length) {
    console.log('falhas:\n' + failures.join('\n'));
    process.exitCode = 1;
  }
}

main();
