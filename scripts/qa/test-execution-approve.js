#!/usr/bin/env node
// Gera scripts/qa/test-execution-approvals.json para os testes fora da cadeia oficial.
// Modo padrão: DRY-RUN (--check). Requer --write para gravar.
// Preserva aprovações existentes. Gravação atômica. Não renova automaticamente em divergência de hash.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./test-inventory.js');
const { scanSource, sha256 } = require('./test-execution-policy.js');

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS_PATH = path.join(__dirname, 'test-execution-approvals.json');
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));

const mode = process.argv.includes('--write') ? 'write' : 'check';
const forceRenew = process.argv.includes('--force-renew');

function loadExisting() {
  if (!fs.existsSync(APPROVALS_PATH)) return { approvals: {} };
  try {
    return JSON.parse(fs.readFileSync(APPROVALS_PATH, 'utf8'));
  } catch {
    return { approvals: {} };
  }
}

const existing = loadExisting();
const existingApprovals = existing.approvals || {};

const inv = build();
const out = {
  _doc: 'Aprovacões de execução (fail-closed). Cada entrada vincula um arquivo de teste ao SHA-256 revisado. Gerado por test-execution-approve.js após scan comportamental. Alterar o arquivo exige nova aprovação.',
  approvals: { ...existingApprovals },
};
const denied = [];
const updated = [];
const preserved = [];
const hashDivergences = [];

for (const it of inv.items) {
  if (it.KIND !== 'test' || it.EXECUTED_BY_TEST_CHAIN) continue;
  const d = DECISIONS[it.PATH] || {};
  if (d.RUN_POLICY === 'blocked' || d.RUN_POLICY === 'probe-manual') {
    denied.push([it.PATH, 'decisão ' + d.RUN_POLICY]);
    continue;
  }
  const src = fs.readFileSync(path.join(ROOT, it.PATH), 'utf8');
  const scan = scanSource(src);
  const allowed = new Set(d.ALLOW_SIGNALS || []);
  const blocking = scan.blocking.filter(s => !allowed.has(s));
  if (blocking.length) {
    denied.push([it.PATH, 'sinal bloqueante: ' + blocking.join(',')]);
    continue;
  }
  const currentHash = sha256(src);
  const existingEntry = existingApprovals[it.PATH];
  if (existingEntry && existingEntry.SHA256 === currentHash) {
    // Hash confere: preserva entrada existente (inclui REVIEW_SIGNALS, EXTERNAL_HOSTS, METHOD)
    preserved.push(it.PATH);
    continue;
  }
  if (existingEntry && existingEntry.SHA256 !== currentHash) {
    // Hash divergiu
    if (!forceRenew) {
      hashDivergences.push({ path: it.PATH, old: existingEntry.SHA256, new: currentHash });
      denied.push([it.PATH, 'hash divergente (use --force-renew para atualizar)']);
      continue;
    }
    // forceRenew: atualiza
    updated.push(it.PATH);
  } else {
    // Nova aprovação
    updated.push(it.PATH);
  }
  out.approvals[it.PATH] = {
    SHA256: currentHash,
    REVIEW_SIGNALS: scan.review,
    EXTERNAL_HOSTS: scan.externalHosts,
    METHOD: 'scan-comportamental'
  };
}

console.log('Modo:', mode === 'write' ? 'GRAVACAO' : 'DRY-RUN (--check)');
console.log('Aprovados (existentes preservados):', preserved.length);
console.log('Atualizados/novos:', updated.length);
console.log('Negados:', denied.length);
console.log('Divergências de hash (bloqueadas):', hashDivergences.length);
for (const h of hashDivergences) console.log('  ~', h.path, 'old=', h.old, 'new=', h.new);
for (const [p, why] of denied) console.log('  NEGADO', p, '-', why);

if (mode === 'write') {
  // Gravacao atomica: temp + rename
  const tempPath = APPROVALS_PATH + '.tmp.' + Date.now() + '.' + Math.random().toString(36).slice(2);
  fs.writeFileSync(tempPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  fs.renameSync(tempPath, APPROVALS_PATH);
  console.log('Arquivo gravado atomicamente:', APPROVALS_PATH);
} else {
  console.log('DRY-RUN: nenhuma alteração gravada. Use --write para confirmar.');
}
