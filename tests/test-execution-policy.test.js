// SM189.79A.1 Fase 1: testes da política fail-closed do runner e guarda de divergência do inventário.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { decide, sha256, scanSource } = require('../scripts/qa/test-execution-policy.js');
const { build } = require('../scripts/qa/test-inventory.js');

const ROOT = path.join(__dirname, '..');
const APPROVALS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/qa/test-execution-approvals.json'), 'utf8')).approvals;
const DECISIONS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/qa/test-inventory-decisions.json'), 'utf8'));
const CLEAN = "const test = require('node:test');\ntest('x', () => {});\n";

test('arquivo sem aprovação registrada é negado (UNKNOWN_FILE_EXECUTION=DENIED)', () => {
  const d = decide('tests/novo-desconhecido.test.js', CLEAN, { approvals: {}, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /UNKNOWN_FILE_EXECUTION=DENIED/);
});

test('arquivo aprovado com o mesmo SHA-256 é executado', () => {
  const approvals = { 'tests/a.test.js': { SHA256: sha256(CLEAN) } };
  assert.equal(decide('tests/a.test.js', CLEAN, { approvals, decisions: {} }).action, 'RUN');
});

test('conteúdo alterado após a aprovação é negado (UNREVIEWED_FILE_EXECUTION=DENIED)', () => {
  const approvals = { 'tests/a.test.js': { SHA256: sha256(CLEAN) } };
  const d = decide('tests/a.test.js', CLEAN + '// alterado\n', { approvals, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /UNREVIEWED_FILE_EXECUTION=DENIED/);
});

// Padrões sensíveis são montados em tempo de execução para que este arquivo não seja ele mesmo negado pelo scan.
const FB_ADMIN = ['firebase', 'admin'].join('-');
const KILL = ['ki', 'll'].join('');

test('sinal bloqueante (SDK Firebase) nega mesmo com aprovação', () => {
  const src = "const admin = require('" + FB_ADMIN + "');\n";
  const approvals = { 'tests/f.test.js': { SHA256: sha256(src) } };
  const d = decide('tests/f.test.js', src, { approvals, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /FIREBASE_SDK/);
});

test('decisão blocked nega mesmo com aprovação de hash', () => {
  const approvals = { 'tests/b.test.js': { SHA256: sha256(CLEAN) } };
  const decisions = { 'tests/b.test.js': { RUN_POLICY: 'blocked', JUSTIFICATION: 'emulador ausente' } };
  assert.equal(decide('tests/b.test.js', CLEAN, { approvals, decisions }).action, 'DENY');
});

test('sonda manual nunca é executada pelo runner', () => {
  const approvals = { 'tests/_p.js': { SHA256: sha256(CLEAN) } };
  const decisions = { 'tests/_p.js': { RUN_POLICY: 'probe-manual' } };
  assert.equal(decide('tests/_p.js', CLEAN, { approvals, decisions }).action, 'DENY');
});

test('exceção por sinal só vale quando registrada em ALLOW_SIGNALS', () => {
  // Encerrar processo é bloqueante por padrão (fail-closed): só passa com exceção revisada e registrada.
  const src = "server." + KILL + "();\n";
  const approvals = { 'tests/k.test.js': { SHA256: sha256(src) } };
  assert.equal(decide('tests/k.test.js', src, { approvals, decisions: {} }).action, 'DENY');
  assert.equal(decide('tests/k.test.js', src, { approvals, decisions: { 'tests/k.test.js': { ALLOW_SIGNALS: ['PROCESS_KILL'] } } }).action, 'RUN');
  const fbSrc = "const admin = require('" + FB_ADMIN + "');\n" + "server." + KILL + "();\n";
  const approvals2 = { 'tests/k2.test.js': { SHA256: sha256(fbSrc) } };
  assert.equal(decide('tests/k2.test.js', fbSrc, { approvals: approvals2, decisions: {} }).action, 'DENY');
  const decisions = { 'tests/k2.test.js': { ALLOW_SIGNALS: ['PROCESS_KILL'] } };
  assert.equal(decide('tests/k2.test.js', fbSrc, { approvals: approvals2, decisions }).action, 'DENY', 'exceção de um sinal não libera o SDK Firebase');
});

// Guarda de divergência: nenhum teste fora da cadeia oficial pode ficar sem decisão de execução.
test('divergência: todo teste fora da cadeia tem aprovação atual ou bloqueio explícito', () => {
  const inv = build();
  const orphans = [];
  for (const it of inv.items) {
    if (it.KIND !== 'test' || it.EXECUTED_BY_TEST_CHAIN) continue;
    const d = DECISIONS[it.PATH] || {};
    if (d.RUN_POLICY === 'blocked' || d.RUN_POLICY === 'probe-manual') continue;
    const a = APPROVALS[it.PATH];
    const src = fs.readFileSync(path.join(ROOT, it.PATH), 'utf8');
    if (!a || a.SHA256 !== sha256(src)) orphans.push(it.PATH);
  }
  assert.deepEqual(orphans, [], 'testes sem aprovação atual: rode node scripts/qa/test-execution-approve.js após revisão');
});

test('divergência: arquivos referenciados pelo package.json existem em disco', () => {
  const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts;
  const missing = [];
  for (const cmd of Object.values(scripts)) {
    for (const m of cmd.matchAll(/tests\/[A-Za-z0-9_.\-\/]+\.js/g)) {
      if (!fs.existsSync(path.join(ROOT, m[0]))) missing.push(m[0]);
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});

test('import dinâmico com alvo não literal é sinal de revisão e não bloqueia por si só', () => {
  const src = "const modulo = import(caminho);\n";
  const scan = scanSource(src);
  assert.ok(scan.review.includes('DYNAMIC_IMPORT'), 'deve registrar DYNAMIC_IMPORT na revisão');
  assert.equal(scan.blocking.length, 0, 'não é sinal bloqueante');
  const approvals = { 'tests/d.test.js': { SHA256: sha256(src) } };
  assert.equal(decide('tests/d.test.js', src, { approvals, decisions: {} }).action, 'RUN');
});

test('import dinâmico com alvo literal não é sinal de revisão desconhecido', () => {
  const src = "import('./helper.js');\n";
  assert.equal(scanSource(src).review.includes('DYNAMIC_IMPORT'), false);
});

test('divergência: complementary-chain.json contém apenas arquivos existentes e fora da cadeia oficial', () => {
  const { files } = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/qa/complementary-chain.json'), 'utf8'));
  const inv = build();
  const official = new Set(inv.items.filter(i => i.EXECUTED_BY_TEST_CHAIN).map(i => i.PATH));
  const bad = files.filter(f => !fs.existsSync(path.join(ROOT, f)) || official.has(f));
  assert.deepEqual(bad, []);
});
