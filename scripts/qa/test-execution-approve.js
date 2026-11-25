#!/usr/bin/env node
// Gera scripts/qa/test-execution-approvals.json para os testes fora da cadeia oficial (SM189.79A.1 Fase 1).
// Aprova somente arquivos sem sinal bloqueante no scan e sem decisão 'blocked' ou 'probe-manual'.
// Cada aprovação registra o SHA-256 do conteúdo revisado; alteração posterior revoga a aprovação.
// Uso: node scripts/qa/test-execution-approve.js [--check]
//   --check: não grava; apenas informa aprovados, negados e divergências.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./test-inventory.js');
const { scanSource, sha256 } = require('./test-execution-policy.js');

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS = path.join(__dirname, 'test-execution-approvals.json');
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));
const check = process.argv.includes('--check');

const inv = build();
const out = {
  _doc: 'Aprovações de execução (fail-closed). Cada entrada vincula um arquivo de teste ao SHA-256 revisado. Gerado por test-execution-approve.js após scan comportamental. Alterar o arquivo exige nova aprovação.',
  approvals: {},
};
const denied = [];
for (const it of inv.items) {
  if (it.KIND !== 'test' || it.EXECUTED_BY_TEST_CHAIN) continue;
  const d = DECISIONS[it.PATH] || {};
  if (d.RUN_POLICY === 'blocked' || d.RUN_POLICY === 'probe-manual') { denied.push([it.PATH, 'decisão ' + d.RUN_POLICY]); continue; }
  const src = fs.readFileSync(path.join(ROOT, it.PATH), 'utf8');
  const scan = scanSource(src);
  const allowed = new Set(d.ALLOW_SIGNALS || []);
  const blocking = scan.blocking.filter(s => !allowed.has(s));
  if (blocking.length) { denied.push([it.PATH, 'sinal bloqueante: ' + blocking.join(',')]); continue; }
  out.approvals[it.PATH] = { SHA256: sha256(src), REVIEW_SIGNALS: scan.review, EXTERNAL_HOSTS: scan.externalHosts, METHOD: 'scan-comportamental' };
}
console.log('aprovados:', Object.keys(out.approvals).length, '| negados:', denied.length);
for (const [p, why] of denied) console.log('  NEGADO', p, '-', why);
if (!check) fs.writeFileSync(APPROVALS, JSON.stringify(out, null, 2) + '\n');
