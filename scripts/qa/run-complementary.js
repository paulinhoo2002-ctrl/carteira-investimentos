#!/usr/bin/env node
// Cadeia complementar (SM189.79A.1 Fase 7): executa, um a um e sequencialmente, os testes ativos
// aprovados que estão fora da cadeia npm test. Lista em scripts/qa/complementary-chain.json.
// Não repete arquivos da cadeia oficial. Falha se qualquer arquivo não passar.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { files } = JSON.parse(fs.readFileSync(path.join(__dirname, 'complementary-chain.json'), 'utf8'));
const TIMEOUT = 240000;

const failures = [];
const t0 = Date.now();
for (const file of files) {
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', file], { cwd: ROOT, encoding: 'utf8', timeout: TIMEOUT, maxBuffer: 64 * 1024 * 1024 });
  const ok = r.status === 0 && !(r.error && r.error.code === 'ETIMEDOUT');
  console.log(`${ok ? 'PASS' : 'FAIL'} ${file}`);
  if (!ok) failures.push(file);
}
const secs = Math.round((Date.now() - t0) / 1000);
console.log(`cadeia complementar: ${files.length - failures.length}/${files.length} arquivos aprovados em ${secs}s`);
if (failures.length) {
  console.log('falhas:\n' + failures.join('\n'));
  process.exit(1);
}
