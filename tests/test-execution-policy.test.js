// SM189.79A.1 Fase 1: testes da política fail-closed do runner e guarda de divergência do inventário.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { decide, sha256: exactSha256, approvalSha256: sha256, scanSource } = require('../scripts/qa/test-execution-policy.js');
const { createApprovalPlan } = require('../scripts/qa/test-execution-approval-core.js');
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

test('hash de aprovação é estável entre LF e CRLF, enquanto hashes exatos permanecem distintos', () => {
  const crlf = CLEAN.replace(/\n/g, '\r\n');
  assert.equal(sha256(CLEAN), sha256(crlf));
  assert.notEqual(exactSha256(CLEAN), exactSha256(crlf));
  assert.notEqual(exactSha256(Buffer.from(CLEAN, 'utf8')), exactSha256(Buffer.from(crlf, 'utf8')));
  assert.equal(exactSha256(Buffer.from(CLEAN, 'utf8')), exactSha256(CLEAN), 'string UTF-8 e bytes iguais mantêm o mesmo hash bruto');
  const approvals = { 'tests/a.test.js': { SHA256: sha256(CLEAN) } };
  assert.equal(decide('tests/a.test.js', crlf, { approvals, decisions: {} }).action, 'RUN');
});

test('hash canônico preserva BOM e CR isolado; alteração semântica continua negada', () => {
  const approvals = { 'tests/a.test.js': { SHA256: sha256(CLEAN) } };
  assert.notEqual(sha256('\uFEFF' + CLEAN), sha256(CLEAN), 'BOM não é removido');
  assert.notEqual(sha256(CLEAN.replace(/\n/g, '\r')), sha256(CLEAN), 'CR isolado não é normalizado');
  const changed = CLEAN.replace("test('x'", "test('y'");
  const d = decide('tests/a.test.js', changed, { approvals, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /UNREVIEWED_FILE_EXECUTION=DENIED/);
});

test('approval com SHA-256 malformado é negada explicitamente', () => {
  const approvals = { 'tests/a.test.js': { SHA256: 'not-a-sha256' } };
  const d = decide('tests/a.test.js', CLEAN, { approvals, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /INVALID_APPROVAL_HASH=DENIED/);
});

test('plano de aprovação preserva aprovação equivalente em CRLF sem renovar hash', () => {
  const file = 'tests/a.test.js';
  const crlf = CLEAN.replace(/\n/g, '\r\n');
  const plan = createApprovalPlan({
    items: [{ PATH: file, KIND: 'test', EXECUTED_BY_TEST_CHAIN: false }],
    decisions: { [file]: { RUN_POLICY: 'run', JUSTIFICATION: 'fixture de teste' } },
    existing: { [file]: { SHA256: sha256(CLEAN) } },
    readSource: () => crlf,
    requestedPaths: [file],
  });
  assert.deepEqual(plan.preserved, [file]);
  assert.deepEqual(plan.updated, []);
  assert.deepEqual(plan.denied, []);
  assert.equal(plan.canWrite, false);
});

test('plano de aprovação não renova automaticamente mudança semântica', () => {
  const file = 'tests/a.test.js';
  const changed = CLEAN.replace("test('x'", "test('y'");
  const plan = createApprovalPlan({
    items: [{ PATH: file, KIND: 'test', EXECUTED_BY_TEST_CHAIN: false }],
    decisions: { [file]: { RUN_POLICY: 'run', JUSTIFICATION: 'fixture de teste' } },
    existing: { [file]: { SHA256: sha256(CLEAN) } },
    readSource: () => changed,
    requestedPaths: [file],
  });
  assert.deepEqual(plan.updated, []);
  assert.equal(plan.denied[0]?.reason, 'HASH_DIVERGENTE_REQUER_REVISAO_EXPLICITA');
  assert.equal(plan.canWrite, false);
});

test('conteúdo alterado após a aprovação é negado (UNREVIEWED_FILE_EXECUTION=DENIED)', () => {
  const approvals = { 'tests/a.test.js': { SHA256: sha256(CLEAN) } };
  const d = decide('tests/a.test.js', CLEAN + '// alterado\n', { approvals, decisions: {} });
  assert.equal(d.action, 'DENY');
  assert.match(d.reason, /UNREVIEWED_FILE_EXECUTION=DENIED/);
});

// Amostras de dado (fixtures .txt em tests/fixtures/sm189-d1, nunca executadas) para os sinais bloqueantes.
const readFixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', 'sm189-d1', name), 'utf8');
const FB_REQUIRE_SRC = readFixture('firebase-sdk-require.txt');
const KILL_SRC = readFixture('process-kill.txt');
const FB_KILL_SRC = readFixture('process-kill-firebase-sdk.txt');

test('sinal bloqueante (SDK Firebase) nega mesmo com aprovação', () => {
  const src = FB_REQUIRE_SRC;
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
  const src = KILL_SRC;
  const approvals = { 'tests/k.test.js': { SHA256: sha256(src) } };
  assert.equal(decide('tests/k.test.js', src, { approvals, decisions: {} }).action, 'DENY');
  assert.equal(decide('tests/k.test.js', src, { approvals, decisions: { 'tests/k.test.js': { ALLOW_SIGNALS: ['PROCESS_KILL'] } } }).action, 'RUN');
  const fbSrc = FB_KILL_SRC;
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

test('inventário inclui somente o generated-chain declarado e chamado pela cadeia npm test', () => {
  const inv = build();
  const generated = inv.items.find(item => item.PATH === 'tests/dividends-visual-refinement.test.js');
  const helper = inv.items.find(item => item.PATH === 'tests/dividend-review-queue.test.js');
  assert.equal(DECISIONS[generated.PATH]?.RUN_POLICY, 'generated-chain');
  assert.equal(generated.KIND, 'test');
  assert.equal(generated.EXECUTED_BY_TEST_CHAIN, true);
  assert.equal(helper.KIND, 'helper');
  assert.equal(helper.EXECUTED_BY_TEST_CHAIN, false);
  assert.equal(inv.items.filter(item => item.EXECUTED_BY_TEST_CHAIN).length, 190);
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
