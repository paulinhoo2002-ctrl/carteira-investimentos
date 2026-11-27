'use strict';
// SM189.79A.3 (Supermissão 30): modo de execução real do runner no guest (runInGuest) — positivos e negativos.
// Fixtures somente em os.tmpdir(); nenhum arquivo do repositório é alterado; sem rede; sem Firebase.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { runInGuest, runOne } = require('../scripts/qa/test-runner-policy.js');
const { sha256 } = require('../scripts/qa/test-execution-policy.js');

const RUNNER = path.join(__dirname, '..', 'scripts', 'qa', 'test-inventory-run.js');

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeSuite(dir, name, body) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, body, 'utf8');
  return file;
}

test('runInGuest: suíte aprovada com hash conferido passa (positivo)', () => {
  const dir = tmp('sm189-guest-ok-');
  const work = tmp('sm189-guest-work-');
  try {
    writeSuite(dir, 'ok.test.js', "const test=require('node:test');const assert=require('node:assert/strict');test('um',()=>assert.equal(1,1));\n");
    const body = fs.readFileSync(path.join(dir, 'ok.test.js'));
    const result = runInGuest('ok.test.js', 60000, null, dir, sha256(body), { workDir: work });
    assert.equal(result.status, 'PASS', result.tail);
    assert.equal(result.tests, 1);
    assert.equal(result.pass, 1);
    assert.equal(result.fail, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('runInGuest: hash divergente não executa a suíte (negativo: rejeição antes da execução)', () => {
  const dir = tmp('sm189-guest-hash-');
  const work = tmp('sm189-guest-work-');
  try {
    const marker = path.join(work, 'EXECUTOU.txt');
    writeSuite(dir, 'marca.test.js', `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'x');\nconst test=require('node:test');test('m',()=>{});\n`);
    const result = runInGuest('marca.test.js', 60000, null, dir, 'a'.repeat(64), { workDir: work });
    assert.equal(result.status, 'HASH_DIVERGENTE');
    assert.equal(fs.existsSync(marker), false, 'suíte não deve ter iniciado');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('runInGuest: falha real e teste pulado nunca viram PASS (negativos)', () => {
  const dir = tmp('sm189-guest-fail-');
  const work = tmp('sm189-guest-work-');
  try {
    writeSuite(dir, 'falha.test.js', "const test=require('node:test');test('f',()=>{throw new Error('falha esperada');});\n");
    writeSuite(dir, 'pulado.test.js', "const test=require('node:test');test('p',{skip:true},()=>{});\n");
    assert.equal(runInGuest('falha.test.js', 60000, null, dir, null, { workDir: work }).status, 'FAIL');
    assert.equal(runInGuest('pulado.test.js', 60000, null, dir, null, { workDir: work }).status, 'FAIL');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('runInGuest: sem diretório de trabalho exclusivo é recusado (negativo)', () => {
  const dir = tmp('sm189-guest-nowork-');
  try {
    writeSuite(dir, 'a.test.js', "const test=require('node:test');test('a',()=>{});\n");
    assert.throws(() => runInGuest('a.test.js', 60000, null, dir, null, {}), /GUEST_WORKDIR_REQUIRED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('host: runOne continua bloqueando por isolamento (comportamento padrão preservado)', () => {
  const result = runOne('tests/qualquer.test.js', 1000, null, process.cwd(), null);
  assert.equal(result.status, 'BLOCKED_ISOLATION');
});

test('runner --guest-run sem --sandbox-evidence é recusado antes de qualquer execução (negativo)', () => {
  const out = path.join(tmp('sm189-guest-cli-'), 'saida.json');
  let error = null;
  try {
    execFileSync(process.execPath, [RUNNER, out, '--guest-run'], { stdio: 'pipe', encoding: 'utf8' });
  } catch (e) {
    error = String(e.stderr || e.message);
  }
  assert.ok(error && /GUEST_RUN_REQUIRES_SANDBOX_EVIDENCE/.test(error), 'deve recusar: ' + error);
  assert.equal(fs.existsSync(out), false);
});

test('dependências: require sem extensão resolve para .js dentro da raiz (positivo)', () => {
  const { collectDependencies } = require('../scripts/qa/test-runner-policy.js');
  const root = path.resolve(__dirname, '..');
  const src = "const { x } = require('./helpers/fixture-dep');\nconst test = require('node:test');\ntest('a', () => {});\n";
  const deps = collectDependencies('tests/fixture-origem.test.js', src, {
    readFile: abs => {
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (rel === 'tests/helpers/fixture-dep.js') return 'module.exports = {};';
      throw new Error('ENOENT');
    },
  });
  assert.equal(deps.filter(d => d.reason).length, 0, JSON.stringify(deps));
  assert.ok(deps.some(d => d.path === 'tests/helpers/fixture-dep.js'));
});

test('dependências: require ausente continua NAO_ENCONTRADO (negativo)', () => {
  const { collectDependencies } = require('../scripts/qa/test-runner-policy.js');
  const deps = collectDependencies('tests/x.test.js', "require('./nao-existe-xyz');\n", { readFile: () => { throw new Error('ENOENT'); } });
  assert.ok(deps.some(d => d.reason === 'NAO_ENCONTRADO'));
});

test('snapshotApprovals: só arquivos aprovados do snapshot viram aprovação; não sobrescreve nem inventa (positivo e negativo)', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const snap = { files: { 'scripts/qa/a.js': { sha256: 'a'.repeat(64), aprovado: true }, 'scripts/qa/b.js': { sha256: 'b'.repeat(64), aprovado: false } } };
  const out = snapshotApprovals(snap, { 'scripts/qa/a.js': { SHA256: 'c'.repeat(64) } });
  assert.equal(out['scripts/qa/a.js'].SHA256, 'c'.repeat(64), 'não sobrescreve aprovação existente');
  assert.equal(out['scripts/qa/b.js'], undefined, 'arquivo não aprovado no snapshot não vira aprovação');
  const fresh = snapshotApprovals(snap, {});
  assert.equal(fresh['scripts/qa/a.js'].SHA256, 'a'.repeat(64));
});

test('snapshotApprovals: inclui dependências registradas pelo sanitizador (positivo); recusa as não aprovadas (negativo)', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const snap = {
    files: {},
    dependencies: { 'tests/x.test.js': [{ path: 'tests/local-http-server.js', sha256: 'd'.repeat(64), aprovado: true }, { path: 'tests/nao.js', sha256: 'e'.repeat(64), aprovado: false }] },
  };
  const out = snapshotApprovals(snap, {});
  assert.equal(out['tests/local-http-server.js'].SHA256, 'd'.repeat(64));
  assert.equal(out['tests/nao.js'], undefined);
});

test('plano de execução: dependência aprovada com hash conferido é aceita; sem aprovação é recusada (positivo e negativo)', () => {
  const { buildExecutionPlan } = require('../scripts/qa/test-runner-policy.js');
  const crypto = require('node:crypto');
  const item = { PATH: 'tests/irpf-surface.smoke.test.js', KIND: 'test' };
  const source = fs.readFileSync(path.join(__dirname, 'irpf-surface.smoke.test.js'), 'utf8');
  const depSrc = fs.readFileSync(path.join(__dirname, 'local-http-server.js'), 'utf8');
  const depHash = crypto.createHash('sha256').update(depSrc, 'utf8').digest('hex');
  const readSource = () => source;
  const authorize = () => ({ action: 'RUN' });
  const ok = buildExecutionPlan([item], { readSource, authorize, approvals: { 'tests/local-http-server.js': { SHA256: depHash } } });
  assert.ok(!ok.denied.some(d => /DEPENDENCY_UNAPPROVED/.test(d.reason)), JSON.stringify(ok.denied.map(d => d.reason)));
  const none = buildExecutionPlan([item], { readSource, authorize, approvals: {} });
  assert.ok(none.denied.some(d => /DEPENDENCY_UNAPPROVED: tests\/local-http-server\.js/.test(d.reason)));
});

test('runner --guest-run recusa prova de isolamento com runtime adulterado antes de executar (negativo)', () => {
  const dir = tmp('sm189-guest-proof-');
  const out = path.join(dir, 'saida.json');
  const proof = path.join(dir, 'guest-results.json');
  const binding = 'c'.repeat(64);
  fs.writeFileSync(proof, JSON.stringify({
    expectedBinding: binding,
    results: [
      { id: 'runtime-hash', status: 'FAIL' },
      { id: 'snapshot-bytes', status: 'PASS' },
      { id: 'snapshot-readonly', status: 'PASS' },
      { id: 'evidence-writable', status: 'PASS' },
      { id: 'external-network-blocked', status: 'PASS' },
      { id: 'loopback-functional', status: 'PASS' },
      { id: 'subprocess-confinement', status: 'PASS' },
      { id: 'guest-tamper-rejection', status: 'PASS' },
      { id: 'node-runs', status: 'PASS' },
      { id: 'chromium-runs', status: 'PASS' },
    ],
  }));
  let stderr = '';
  try {
    execFileSync(process.execPath, [RUNNER, out, '--sandbox-evidence', '--guest-run', '--isolation-proof', proof, '--expected-binding', binding, '--work-dir', 'C:\qa\work'], { stdio: 'pipe', encoding: 'utf8' });
  } catch (e) {
    stderr = String(e.stderr || e.message);
  }
  assert.ok(/ISOLATION_PROOF_INCOMPLETE: runtime-hash/.test(stderr), 'deve recusar por runtime-hash: ' + stderr);
  assert.equal(fs.existsSync(out), false, 'nenhum resultado de execução pode ser criado');
});
