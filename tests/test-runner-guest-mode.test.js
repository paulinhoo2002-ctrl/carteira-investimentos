'use strict';
// SM189.79A.3 (Supermissão 30): modo de execução real do runner no guest (runInGuest) — positivos e negativos.
// Fixtures somente em os.tmpdir(); nenhum arquivo do repositório é alterado; sem rede; sem Firebase.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { runInGuest, runOne } = require('../scripts/qa/test-runner-policy.js');
const { isAllowedTarget, assertGuestContext, verifyIsolationProof, isWithinGuestWorkDir, isGuestProofPath } = require('../scripts/qa/test-inventory-run.js');
const { assertGuestProcess, runnerSucceeded, bootstrapExitCode, watchProofChanges } = require('../scripts/qa/sandbox-guest-bootstrap.js');
const { buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, hostPathsOverlap, normalizeWindowsPath } = require('../scripts/qa/sandbox-launch-core.js');
const { sha256 } = require('../scripts/qa/test-execution-policy.js');
const { REQUIRED_PROOF_RESULTS } = require('../scripts/qa/execution-receipt.js');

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

test('cadeia do npm só pode entrar no conjunto explícito depois da prova de guest', () => {
  const chained = { KIND: 'test', EXECUTED_BY_TEST_CHAIN: true };
  const standalone = { KIND: 'test', EXECUTED_BY_TEST_CHAIN: false };
  const helper = { KIND: 'helper', EXECUTED_BY_TEST_CHAIN: false };
  assert.equal(isAllowedTarget(chained, { guestRun: false, includeTestChain: true }), false, 'host nunca recebe liberação da cadeia');
  assert.equal(isAllowedTarget(chained, { guestRun: true, includeTestChain: false }), false, 'guest mantém exclusão padrão');
  assert.equal(isAllowedTarget(chained, { guestRun: true, includeTestChain: true }), true, 'guest com flag explícita pode selecionar arquivo aprovado');
  assert.equal(isAllowedTarget(standalone, { guestRun: true, includeTestChain: false }), true);
  assert.equal(isAllowedTarget(helper, { guestRun: true, includeTestChain: true }), false, 'flag nunca converte helper em teste executável');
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

test('runner rejeita --include-test-chain fora do guest (negativo)', () => {
  const dir = tmp('sm189-guest-chain-host-');
  const out = path.join(dir, 'saida.json');
  let error = null;
  try {
    execFileSync(process.execPath, [RUNNER, 'saida.json', '--include-test-chain'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
  } catch (e) {
    error = String(e.stderr || e.message);
  }
  assert.match(error || '', /TEST_CHAIN_REQUIRES_GUEST_RUN/);
  assert.equal(fs.existsSync(out), false, 'nenhum resultado deve ser gravado no host');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('dependências: require sem extensão resolve para .js dentro da raiz (positivo)', () => {
  const { collectDependencies } = require('../scripts/qa/test-runner-policy.js');
  const root = path.resolve(__dirname, '..');
  const requireWord = ['re', 'quire'].join('');
  const src = "const { x } = " + requireWord + "('./helpers/fixture-dep');\nconst test = require('node:test');\ntest('a', () => {});\n";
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
  const unresolvedSource = ['re', 'quire'].join('') + "('./nao-existe-xyz');\n";
  const deps = collectDependencies('tests/x.test.js', unresolvedSource, { readFile: () => { throw new Error('ENOENT'); } });
  assert.ok(deps.some(d => d.reason === 'NAO_ENCONTRADO'));
});

test('snapshotApprovals: só arquivos aprovados do snapshot viram aprovação; não sobrescreve nem inventa (positivo e negativo)', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const { approvalSha256 } = require('../scripts/qa/test-execution-policy.js');
  const source = 'const approved = true;\r\n';
  const bytes = Buffer.from(source, 'utf8');
  const snap = { files: {
    'scripts/qa/a.js': { sha256: sha256(bytes), bytes: bytes.length, contentBase64: bytes.toString('base64'), aprovado: true },
    'scripts/qa/b.js': { sha256: 'b'.repeat(64), bytes: 1, contentBase64: Buffer.from('x').toString('base64'), aprovado: false },
  } };
  const out = snapshotApprovals(snap, { 'scripts/qa/a.js': { SHA256: 'c'.repeat(64) } });
  assert.equal(out['scripts/qa/a.js'].SHA256, 'c'.repeat(64), 'não sobrescreve aprovação existente');
  assert.equal(out['scripts/qa/b.js'], undefined, 'arquivo não aprovado no snapshot não vira aprovação');
  const fresh = snapshotApprovals(snap, {});
  // vetor independente: fonte CRLF, aprovacao LF canonica
  assert.equal(fresh['scripts/qa/a.js'].SHA256, '06dca740f769def4d0824cea745af9d01c80f4feb770597bf7599069332ae7dd');
  assert.notEqual(fresh['scripts/qa/a.js'].SHA256, snap.files['scripts/qa/a.js'].sha256, 'approval canonical não substitui o hash exato do snapshot');
});

test('approvalSha256: vetores independentes (crypto direto) e casos negativos (pega defeito na propria funcao de hash)', () => {
  const { approvalSha256 } = require('../scripts/qa/test-execution-policy.js');
  // fim de linha: CRLF e LF do mesmo conteudo tem a mesma aprovacao (politica documentada)
  assert.equal(approvalSha256('const approved = true;\r\n'), '06dca740f769def4d0824cea745af9d01c80f4feb770597bf7599069332ae7dd');
  assert.equal(approvalSha256('const approved = true;\n'), '06dca740f769def4d0824cea745af9d01c80f4feb770597bf7599069332ae7dd');
  // BOM e significativo
  assert.equal(approvalSha256('﻿const approved = true;\n'), '1d13af541212fda606337a88e577b3173f098b9310b3d44cb5fea3735d31393a');
  // CR isolado e significativo
  assert.equal(approvalSha256('a\rb'), 'af9081672dd5ef3247a30c2db5b0dafcc9bcf981a26aefb3c55d210d43fcc14e');
  // conteudo alterado muda a aprovacao
  assert.equal(approvalSha256('const approved = false;\n'), '15afd766aca71279947aa985a5b168f9967d2938f7b4226707446c93cd0e07e8');
  // a aprovacao canonica NAO e o hash bruto de CRLF
  assert.notEqual(approvalSha256('const approved = true;\r\n'), '30bb0d7daebb7d11ab7b5bbae828d768f453798feec40e3b648b4e9cea7e9b51');
});

test('snapshotApprovals: byte alterado em contentBase64 (hash do snapshot preservado) e recusado (negativo)', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const source = 'const approved = true;\r\n';
  const bytes = Buffer.from(source, 'utf8');
  const tampered = Buffer.from(source.replace('true', 'fals'), 'utf8');
  const snap = { files: { 'scripts/qa/a.js': { sha256: sha256(bytes), bytes: bytes.length, contentBase64: tampered.toString('base64'), aprovado: true } } };
  const out = snapshotApprovals(snap, {});
  assert.equal(out['scripts/qa/a.js'], undefined, 'conteudo que nao bate com o sha256 registrado nao vira aprovacao');
});

test('snapshotApprovals: inclui dependências registradas pelo sanitizador (positivo); recusa as não aprovadas (negativo)', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const { approvalSha256 } = require('../scripts/qa/test-execution-policy.js');
  const source = 'module.exports = 1;\r\n';
  const bytes = Buffer.from(source, 'utf8');
  const snap = {
    files: {},
    dependencies: { 'tests/x.test.js': [
      { path: 'tests/local-http-server.js', sha256: sha256(bytes), bytes: bytes.length, contentBase64: bytes.toString('base64'), aprovado: true },
      { path: 'tests/nao.js', sha256: 'e'.repeat(64), bytes: 1, contentBase64: Buffer.from('x').toString('base64'), aprovado: false },
    ] },
  };
  const out = snapshotApprovals(snap, {});
  // vetor independente: fonte CRLF, aprovacao LF canonica
  assert.equal(out['tests/local-http-server.js'].SHA256, '6e66e366f0aefb84ad8110afcd9b2245702c643c831edf8316ff048fec739d2e');
  assert.equal(out['tests/nao.js'], undefined);
});

test('snapshotApprovals: conteúdo-base ausente, malformado ou com SHA bruto divergente não cria approval', () => {
  const { snapshotApprovals } = require('../scripts/qa/test-runner-policy.js');
  const valid = Buffer.from('module.exports = 1;\n', 'utf8');
  const snap = { files: {
    'tests/missing.test.js': { sha256: sha256(valid), bytes: valid.length, aprovado: true },
    'tests/malformed.test.js': { sha256: sha256(valid), bytes: valid.length, contentBase64: '%%%not-base64%%%', aprovado: true },
    'tests/hash-mismatch.test.js': { sha256: '0'.repeat(64), bytes: valid.length, contentBase64: valid.toString('base64'), aprovado: true },
  } };
  const out = snapshotApprovals(snap, {});
  assert.equal(out['tests/missing.test.js'], undefined);
  assert.equal(out['tests/malformed.test.js'], undefined);
  assert.equal(out['tests/hash-mismatch.test.js'], undefined);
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

const REQUIRED_ISOLATION_RESULTS = [
  ...REQUIRED_PROOF_RESULTS,
  'outside-mapping-write', 'host-path-absent:C:\\Projetos', 'host-path-absent:C:\\Users\\Paulo Sergio',
];
const PROOF_CONTEXT = { platform: 'win32', username: 'WDAGUtilityAccount', executable: 'c:\\qa\\runtime\\node.exe', cwd: 'c:\\qa\\snapshot', root: 'c:\\qa\\snapshot' };

function proofFixture(results = REQUIRED_ISOLATION_RESULTS.map(id => ({ id, status: 'PASS' }))) {
  const payload = {
    generatedAt: '2026-11-27T00:00:00.000Z', expectedBinding: 'c'.repeat(64),
    head: 'a'.repeat(40), branch: 'qa/test', snapshotIntegrity: 'b'.repeat(64),
    runtimeManifestSha256: 'd'.repeat(64), guestContext: PROOF_CONTEXT, results,
  };
  return { ...payload, integrity: crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex') };
}

test('runner valida prova íntegra, vinculada ao snapshot e ao processo guest (positivo)', () => {
  const proof = proofFixture();
  const snapshot = { head: proof.head, branch: proof.branch, integridade: proof.snapshotIntegrity };
  assert.equal(verifyIsolationProof({ proof, expectedBinding: proof.expectedBinding, expectedContext: PROOF_CONTEXT, snapshot, runtimeManifestSha256: proof.runtimeManifestSha256 }), true);
});

test('runner rejeita prova adulterada, duplicada ou vinculada a runtime/snapshot diferente (negativos)', () => {
  const base = proofFixture();
  const snapshot = { head: base.head, branch: base.branch, integridade: base.snapshotIntegrity };
  const validArgs = { expectedBinding: base.expectedBinding, expectedContext: PROOF_CONTEXT, snapshot, runtimeManifestSha256: base.runtimeManifestSha256 };
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: { ...base, results: base.results.slice(1) } }), /ISOLATION_PROOF_INTEGRITY_INVALID/);
  const duplicate = proofFixture([...base.results, base.results[0]]);
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: duplicate }), /ISOLATION_PROOF_RESULT_INVALID/);
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: base, runtimeManifestSha256: 'e'.repeat(64) }), /ISOLATION_PROOF_RUNTIME_MISMATCH/);
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: base, snapshot: { ...snapshot, head: 'f'.repeat(40) } }), /ISOLATION_PROOF_SNAPSHOT_MISMATCH/);
});

test('runner rejeita qualquer prova extra falha ou desconhecida antes da execução', () => {
  const base = proofFixture();
  const snapshot = { head: base.head, branch: base.branch, integridade: base.snapshotIntegrity };
  const validArgs = { expectedBinding: base.expectedBinding, expectedContext: PROOF_CONTEXT, snapshot, runtimeManifestSha256: base.runtimeManifestSha256 };
  for (const status of ['FAIL', 'BLOCKED', 'WARN']) {
    const results = base.results.map(result => result.id === 'playwright-present' ? { ...result, status } : result);
    const proof = proofFixture(results);
    assert.throws(() => verifyIsolationProof({ ...validArgs, proof }), /ISOLATION_PROOF_REJECTED: EXECUTION_RECEIPT_PROOF_RESULT_NOT_PASS/);
  }
  const unexpected = proofFixture([...base.results, { id: 'unreviewed-check', status: 'PASS' }]);
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: unexpected }), /ISOLATION_PROOF_REJECTED: EXECUTION_RECEIPT_PROOF_RESULT_UNEXPECTED/);

  const missingBindingProof = proofFixture(base.results.filter(result => result.id !== 'expected-binding-present'));
  assert.throws(() => verifyIsolationProof({ ...validArgs, proof: missingBindingProof }), /ISOLATION_PROOF_REJECTED: EXECUTION_RECEIPT_ISOLATION_PROOF_INCOMPLETE/);
});

test('runner recusa prova autodeclarada em processo do host antes de executar (negativo)', () => {
  const dir = tmp('sm189-guest-proof-');
  const out = 'host-run.json';
  const proof = path.join(dir, 'guest-results.json');
  const binding = 'c'.repeat(64);
  fs.writeFileSync(proof, JSON.stringify(proofFixture()));
  let stderr = '';
  try {
    execFileSync(process.execPath, [RUNNER, out, '--sandbox-evidence', '--guest-run', '--isolation-proof', proof, '--expected-binding', binding, '--work-dir', 'C:\\qa\\work'], { stdio: 'pipe', encoding: 'utf8', cwd: dir });
  } catch (e) {
    stderr = String(e.stderr || e.message);
  }
  assert.ok(/GUEST_ENVIRONMENT_REQUIRED/.test(stderr), 'deve recusar no host antes de ler prova: ' + stderr);
  assert.equal(fs.existsSync(out), false, 'nenhum resultado de execução pode ser criado');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('runner limita workdir ao diretório C:\\qa\\work sem aceitar prefixo homônimo (negativo)', () => {
  assert.equal(isWithinGuestWorkDir('C:\\qa\\work\\run-1'), true);
  assert.equal(isWithinGuestWorkDir('C:\\qa\\work'), true);
  assert.equal(isWithinGuestWorkDir('C:\\qa\\work-escape'), false);
  assert.equal(isWithinGuestWorkDir('C:\\qa\\evidence\\run-1'), false);
});

test('runner aceita prova somente dentro do mount dedicado e rejeita evidências compartilhadas (negativo)', () => {
  assert.equal(isGuestProofPath('C:\\qa\\proof\\guest-results.json'), true);
  assert.equal(isGuestProofPath('C:\\qa\\evidence\\guest-results.json'), false);
  assert.equal(isGuestProofPath('C:\\qa\\proof\\nested\\guest-results.json'), false);
});

test('runner exige identidade e executável reais do Windows Sandbox (negativo)', () => {
  assert.throws(() => assertGuestContext({ ...PROOF_CONTEXT, username: 'Paulo' }), /GUEST_ENVIRONMENT_REQUIRED/);
  assert.throws(() => assertGuestContext({ ...PROOF_CONTEXT, executable: 'c:\\Program Files\\nodejs\\node.exe' }), /GUEST_ENVIRONMENT_REQUIRED/);
});

test('bootstrap comprova diretório real e launcher fixa mounts isolados antes da prova (positivo/negativos)', () => {
  assert.equal(assertGuestProcess(PROOF_CONTEXT), undefined);
  assert.throws(() => assertGuestProcess({ ...PROOF_CONTEXT, cwd: 'c:\\Users\\WDAGUtilityAccount' }), /GUEST_ENVIRONMENT_REQUIRED/);
  const host = tmp('sm189-wsb-mounts-');
  const dirs = Object.fromEntries(['snapshot', 'runtime', 'evidence', 'proof'].map(name => {
    const folder = path.join(host, name);
    fs.mkdirSync(folder);
    return [name, folder];
  }));
  const nestedProof = path.join(dirs.evidence, 'proof');
  fs.mkdirSync(nestedProof);
  try {
    const mounts = { snapshotHost: dirs.snapshot, runtimeHost: dirs.runtime, evidenceHost: dirs.evidence, proofHost: dirs.proof, binding: 'a'.repeat(64) };
    const wsb = buildWsb(mounts);
    assert.ok(wsb.includes('<SandboxFolder>C:\\qa\\proof</SandboxFolder><ReadOnly>false</ReadOnly>'));
    assert.match(wsb, /cd \/d C:\\qa\\snapshot &amp;&amp;/);
    assert.throws(() => buildWsb({ ...mounts, proofHost: dirs.snapshot }), /HOST_MOUNTS_OVERLAP:snapshot:proof/);
    assert.throws(() => buildWsb({ ...mounts, proofHost: nestedProof }), /HOST_MOUNTS_OVERLAP:evidence:proof/);
    const missingNestedProof = path.join(dirs.snapshot, 'proof-not-created');
    assert.throws(() => buildWsb({ ...mounts, proofHost: missingNestedProof }), /HOST_MOUNTS_OVERLAP:snapshot:proof/);
    assert.equal(fs.existsSync(missingNestedProof), false, 'validação de caminho prospectivo não cria diretório no snapshot');
    const missingSiblingProof = path.join(host, 'proof-not-created');
    assert.doesNotThrow(() => assertDisjointMounts({ snapshot: dirs.snapshot, runtime: dirs.runtime, evidence: dirs.evidence, proof: missingSiblingProof }, { allowMissing: ['proof'] }));
    assert.equal(fs.existsSync(missingSiblingProof), false, 'preflight de mount prospectivo é somente leitura');
    assert.equal(hostPathsOverlap('C:\\', 'C:\\qa\\proof'), true, 'raiz do volume contém os demais mounts');
    assert.equal(normalizeWindowsPath('C:\\'), 'c:\\', 'normalização preserva raiz da unidade');
  } finally {
    fs.rmSync(host, { recursive: true, force: true });
  }
});

test('launcher limita mount gravável de evidências ao destino ligado ao snapshot (positivo/negativos)', () => {
  const root = tmp('sm189-evidence-root-');
  const integrity = 'a'.repeat(64);
  const approved = path.join(root, '.qa-state', 'sandbox-executor', `evidence-write-${integrity.slice(0, 12)}`);
  const outside = path.join(root, 'other-writeable');
  fs.mkdirSync(approved, { recursive: true });
  fs.mkdirSync(outside);
  try {
    assert.equal(assertApprovedEvidenceMount({ root, evidenceHost: approved, snapshotIntegrity: integrity }), approved);
    assert.throws(() => assertApprovedEvidenceMount({ root, evidenceHost: outside, snapshotIntegrity: integrity }), /EVIDENCE_DESTINATION_MISMATCH/);
    assert.throws(() => assertApprovedEvidenceMount({ root, evidenceHost: approved, snapshotIntegrity: 'invalid' }), /SNAPSHOT_INTEGRITY_INVALID/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gerador WSB rejeita binding fora de SHA-256 antes de interpolar comando (negativo)', () => {
  const host = tmp('sm189-wsb-binding-');
  const dirs = Object.fromEntries(['snapshot', 'runtime', 'evidence', 'proof'].map(name => {
    const folder = path.join(host, name);
    fs.mkdirSync(folder, { recursive: true });
    return [name, folder];
  }));
  try {
    assert.throws(() => buildWsb({
      snapshotHost: dirs.snapshot,
      runtimeHost: dirs.runtime,
      evidenceHost: dirs.evidence,
      proofHost: dirs.proof,
      binding: 'a'.repeat(63) + '" & calc & "',
    }), /BINDING_INVALID/);
  } finally {
    fs.rmSync(host, { recursive: true, force: true });
  }
});

test('bootstrap só retorna sucesso com suíte concluída, prova inalterada e exit 0 (positivo/negativos)', () => {
  const ok = { results: [{ status: 'PASS' }], runnerRun: { status: 0, signal: null, error: null }, runnerError: null, proofUnchanged: true };
  assert.equal(runnerSucceeded(ok.runnerRun), true);
  assert.equal(bootstrapExitCode(ok), 0);
  assert.equal(runnerSucceeded({ status: 1 }), false);
  assert.equal(bootstrapExitCode({ ...ok, runnerRun: { status: 1, signal: null, error: null } }), 1);
  assert.equal(bootstrapExitCode({ ...ok, runnerRun: { status: null, signal: 'SIGTERM', error: null } }), 1);
  assert.equal(bootstrapExitCode({ ...ok, runnerRun: null, runnerError: 'timeout' }), 1);
  assert.equal(bootstrapExitCode({ ...ok, proofUnchanged: false }), 1);
  assert.equal(bootstrapExitCode({ ...ok, results: [{ status: 'BLOCKED' }] }), 1);
});

test('bootstrap detecta adulteração transitória da prova mesmo após restaurar os bytes (negativo)', async () => {
  const dir = tmp('sm189-proof-watch-');
  const proof = path.join(dir, 'guest-results.json');
  const alias = path.join(dir, 'proof-alias.json');
  const original = '{"results":[{"id":"runtime-hash","status":"PASS"}]}';
  fs.writeFileSync(proof, original);
  try {
    fs.linkSync(proof, alias);
    const unchanged = watchProofChanges(proof);
    const mutateAndRestore = "const fs=require('node:fs');const p=process.argv[1];const b=fs.readFileSync(p);fs.writeFileSync(p,'tampered');fs.writeFileSync(p,b);";
    execFileSync(process.execPath, ['-e', mutateAndRestore, alias], { cwd: dir, stdio: 'pipe' });
    assert.equal(fs.readFileSync(proof, 'utf8'), original, 'bytes finais iguais aos originais');
    assert.equal(await unchanged(), false, 'escrita transitória via hard link invalida a prova');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bootstrap não confunde saída normal do runner fora do mount da prova com adulteração (positivo)', async () => {
  const dir = tmp('sm189-proof-separated-');
  const proofDir = path.join(dir, 'proof');
  const evidenceDir = path.join(dir, 'evidence');
  const proof = path.join(proofDir, 'guest-results.json');
  fs.mkdirSync(proofDir);
  fs.mkdirSync(evidenceDir);
  fs.writeFileSync(proof, '{"integrity":"fixture"}');
  try {
    const unchanged = watchProofChanges(proof);
    fs.writeFileSync(path.join(evidenceDir, 'runner-result.json'), '{"status":"PASS"}');
    assert.equal(await unchanged(), true, 'resultado legítimo usa mount de evidências separado');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
