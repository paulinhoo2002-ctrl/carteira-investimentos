'use strict';
// SM189.77E: controles negativos do guard financeiro. Prova que o guard FALHA quando deve.
// Parte sintética (função pura) e parte com git real em repositório descartável (working tree).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const { evaluateScope, runGuard, sha256 } = require('./helpers/financial-scope-guard');

const repo = path.join(__dirname, '..');
const approval = JSON.parse(fs.readFileSync(path.join(repo, 'tests/fixtures/financial-scope-approvals.json'), 'utf8'));
const codes = violations => violations.map(v => v.code).sort();

function baseInput(overrides = {}) {
  return {
    changed: [{ path: 'index.html', status: 'M', untracked: false }],
    lines: { 'index.html': { added: [], removed: [] } },
    fileHashes: {},
    assertDelta: {},
    approval: {
      allowedFiles: { 'index.html': {}, 'package.json': { financialLines: false }, 'position-reconciliation.js': { engineHash: true } },
      approvedFinancialLines: [{ file: 'index.html', text: 'const tG = tC - tI;' }],
      approvedFinancialRemovals: [],
      approvedEngineHashes: { 'position-reconciliation.js': 'h1' },
      approvedAssertionLoss: {},
    },
    ...overrides,
  };
}

test('controle positivo sintético: estado legítimo passa', () => {
  assert.deepEqual(evaluateScope(baseInput()), []);
});

test('controle negativo: arquivo financeiro protegido alterado falha (PROTECTED_FILE_CHANGED)', () => {
  const v = evaluateScope(baseInput({ changed: [{ path: 'finance-core.js', status: 'M' }] }));
  assert.deepEqual(codes(v), ['PROTECTED_FILE_CHANGED']);
  assert.deepEqual(codes(evaluateScope(baseInput({ changed: [{ path: 'modern/src/app.tsx', status: 'M' }] }))), ['PROTECTED_FILE_CHANGED']);
});

test('modern/src/host.tsx permanece protegido nesta missão', () => {
  const file = 'modern/src/host.tsx';
  const result = evaluateScope(baseInput({ changed: [{ path: file, status: 'M' }] }));
  assert.deepEqual(codes(result), ['PROTECTED_FILE_CHANGED']);
});

test('controle negativo: arquivo de produto fora do escopo falha com mensagem específica', () => {
  const v = evaluateScope(baseInput({ changed: [{ path: 'api/novo.js', status: 'A' }] }));
  assert.deepEqual(codes(v), ['UNAUTHORIZED_PRODUCT_FILE']);
  assert.match(v[0].message, /fora do escopo autorizado/);
});

test('controle negativo: fórmula financeira nova em index.html falha (UNAPPROVED_FINANCIAL_LINE)', () => {
  const v = evaluateScope(baseInput({ lines: { 'index.html': { added: ['  const tG = tC + tI;'], removed: [] } } }));
  assert.deepEqual(codes(v), ['UNAPPROVED_FINANCIAL_LINE']);
});

test('controle negativo: remoção de linha financeira sem aprovação de remoção falha, mesmo se já aprovada como presente', () => {
  const v = evaluateScope(baseInput({ lines: { 'index.html': { added: [], removed: ['const tG = tC - tI;'] } } }));
  assert.deepEqual(codes(v), ['UNAPPROVED_FINANCIAL_REMOVAL']);
  const approved = evaluateScope(baseInput({
    lines: { 'index.html': { added: [], removed: ['const tG = tC - tI;'] } },
    approval: { ...baseInput().approval, approvedFinancialRemovals: [{ file: 'index.html', text: 'const tG = tC - tI;' }] },
  }));
  assert.deepEqual(codes(approved), []);
});

test('controle negativo: motor financeiro com hash alterado falha (ENGINE_HASH_MISMATCH)', () => {
  const v = evaluateScope(baseInput({ fileHashes: { 'position-reconciliation.js': 'h2' } }));
  assert.deepEqual(codes(v), ['ENGINE_HASH_MISMATCH']);
});

test('controle negativo: perda líquida de asserções sem justificativa falha', () => {
  const v = evaluateScope(baseInput({ assertDelta: { 'tests/reports-functional.e2e.test.js': -1 } }));
  assert.deepEqual(codes(v), ['UNAPPROVED_ASSERTION_LOSS']);
});

test('estado real do repositório passa no guard (pinado em tests/fixtures/financial-scope-approvals.json)', () => {
  assert.deepEqual(runGuard(repo, approval).violations, []);
});

test('o approval pinado contém hashes correspondentes aos motores atuais', () => {
  for (const [file, hash] of Object.entries(approval.approvedEngineHashes)) {
    assert.equal(sha256(fs.readFileSync(path.join(repo, file))), hash, `${file} divergente do pin`);
  }
});

// --- Controles com git real, em repositório descartável (nunca altera o repositório real).
function git(cwd, args) {
  const r = spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}
function freshRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-77e-guard-'));
  git(dir, ['init', '-q']);
  fs.mkdirSync(path.join(dir, 'tests'));
  fs.writeFileSync(path.join(dir, 'index.html'), 'const tG = tC - tI;\nok\n');
  fs.writeFileSync(path.join(dir, 'package.json'), '{}\n');
  fs.writeFileSync(path.join(dir, 'finance-core.js'), 'exports.x = 1;\n');
  fs.writeFileSync(path.join(dir, 'tests/a.test.js'), 'assert(1);\nassert(2);\n');
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'base']);
  git(dir, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return dir;
}
const tmpApproval = {
  allowedFiles: { 'index.html': {}, 'package.json': { financialLines: false } },
  approvedFinancialLines: [{ file: 'index.html', text: 'const tG = tC - tI;' }],
  approvedFinancialRemovals: [],
  approvedEngineHashes: {},
  approvedAssertionLoss: {},
};

test('git real: alteração NÃO commitada em arquivo protegido é detectada (unstaged)', () => {
  const dir = freshRepo();
  fs.writeFileSync(path.join(dir, 'finance-core.js'), 'exports.x = 2;\n');
  assert.deepEqual(codes(runGuard(dir, tmpApproval).violations), ['PROTECTED_FILE_CHANGED']);
});

test('git real: arquivo de produto novo NÃO rastreado é detectado (untracked)', () => {
  const dir = freshRepo();
  fs.writeFileSync(path.join(dir, 'extra.js'), 'x\n');
  assert.deepEqual(codes(runGuard(dir, tmpApproval).violations), ['UNAUTHORIZED_PRODUCT_FILE']);
});

test('git real: fórmula alterada e STAGED em index.html é detectada', () => {
  const dir = freshRepo();
  fs.writeFileSync(path.join(dir, 'index.html'), 'const tG = tC + tI;\nok\n');
  git(dir, ['add', 'index.html']);
  const v = runGuard(dir, tmpApproval).violations;
  assert.ok(codes(v).includes('UNAPPROVED_FINANCIAL_LINE'), JSON.stringify(v));
});

test('git real: remoção UNSTAGED de asserção em teste é detectada', () => {
  const dir = freshRepo();
  fs.writeFileSync(path.join(dir, 'tests/a.test.js'), 'assert(1);\n');
  assert.deepEqual(codes(runGuard(dir, tmpApproval).violations), ['UNAPPROVED_ASSERTION_LOSS']);
});

test('git real: estado legítimo (linha aprovada alterada apenas no working tree) passa', () => {
  const dir = freshRepo();
  fs.writeFileSync(path.join(dir, 'index.html'), 'const tG = tC - tI;\nok 2\n');
  assert.deepEqual(runGuard(dir, tmpApproval).violations, []);
});

// Controle real: mutação de uma linha financeira APROVADA do index.html real, em repositório descartável.
function repoWithIndex(indexContent) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-77e-real-'));
  git(dir, ['init', '-q']);
  fs.writeFileSync(path.join(dir, 'index.html'), indexContent);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'base']);
  git(dir, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return dir;
}

test('controle real: mutação de linha financeira aprovada em cópia do index.html real é detectada', () => {
  const { normalizeLine } = require('./helpers/financial-scope-guard');
  const real = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
  const lines = real.split('\n');
  const target = approval.approvedFinancialLines.find(item => lines.some(line => normalizeLine(line) === item.text));
  assert.ok(target, 'há ao menos uma linha financeira aprovada presente no index.html real');
  const idx = lines.findIndex(line => normalizeLine(line) === target.text);

  const legit = repoWithIndex(real);
  assert.deepEqual(runGuard(legit, approval).violations.filter(v => v.file === 'index.html'), [], 'cópia legítima passa');

  const mutated = lines.slice();
  mutated[idx] = `${mutated[idx]} + 0`; // mutação mínima de fórmula em cópia descartável
  const dir = repoWithIndex(real);
  fs.writeFileSync(path.join(dir, 'index.html'), mutated.join('\n'));
  const found = codes(runGuard(dir, approval).violations.filter(v => v.file === 'index.html'));
  assert.ok(found.includes('UNAPPROVED_FINANCIAL_LINE'), `inclusão não aprovada: ${found}`);
  assert.ok(found.includes('UNAPPROVED_FINANCIAL_REMOVAL'), `remoção não aprovada: ${found}`);
});

// SM189.79A.3 (Supermissão 21): exceção de arquivo protegido é estreita — conteúdo E diff exatos.
const PROTECTED = 'modern/src/host.tsx';
const EXACT = { sha256: 'aa'.repeat(32), diffSha256: 'bb'.repeat(32) };
function protectedInput({ fileSha = EXACT.sha256, diffSha = EXACT.diffSha256 } = {}) {
  return {
    changed: [{ path: PROTECTED, status: 'M', untracked: false }],
    lines: {},
    fileHashes: { [PROTECTED]: fileSha },
    protectedDiffs: { [PROTECTED]: diffSha },
    assertDelta: {},
    approval: {
      allowedFiles: {},
      approvedFinancialLines: [],
      approvedFinancialRemovals: [],
      approvedAssertionLoss: {},
      approvedEngineHashes: {},
      approvedProtectedChanges: { [PROTECTED]: { ...EXACT, commit: 'test', reviewedBy: 'teste', justification: 'teste' } },
    },
  };
}

test('guard: arquivo protegido com conteúdo e diff exatamente aprovados passa (positivo)', () => {
  const v = evaluateScope(protectedInput());
  assert.deepEqual(v.map(x => x.code), []);
});

test('guard: arquivo protegido alterado depois da aprovação falha (negativo: conteúdo)', () => {
  const v = evaluateScope(protectedInput({ fileSha: 'cc'.repeat(32) }));
  assert.deepEqual(v.map(x => x.code), ['PROTECTED_FILE_CHANGED']);
});

test('guard: mesmo conteúdo com diff diferente falha (negativo: diff)', () => {
  const v = evaluateScope(protectedInput({ diffSha: 'dd'.repeat(32) }));
  assert.deepEqual(v.map(x => x.code), ['PROTECTED_FILE_CHANGED']);
});

test('guard: arquivo protegido sem aprovação falha (negativo: sem exceção)', () => {
  const input = protectedInput();
  input.approval.approvedProtectedChanges = {};
  assert.deepEqual(evaluateScope(input).map(x => x.code), ['PROTECTED_FILE_CHANGED']);
});
