'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { collectDependencies } = require('../scripts/qa/test-runner-policy.js');
const { snapshotIntegrity } = require('../scripts/qa/snapshot-sanitizer.js');
const { BINDING_FILES, computeBinding, verifyPin, sha256 } = require('../scripts/qa/sandbox-pin.js');
const { createExecutionReceipt, resultIntegrity, REQUIRED_PROOF_RESULTS } = require('../scripts/qa/execution-receipt.js');
const { PROTECTED_TEST_PATHS } = require('../scripts/qa/sandbox-targets.js');
const { preflight, verifyCompletedRun } = require('../scripts/qa/sandbox-launch.js');

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const ROOT = path.resolve(__dirname, '..');
const HEAD = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const BRANCH = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();

function makeFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-a02-receipt-'));
  const snapshotDir = path.join(base, 'snapshot');
  const runtimeDir = path.join(base, 'runtime');
  const evidenceDir = path.join(base, 'evidence');
  const proofDir = path.join(base, 'proof');
  for (const dir of [snapshotDir, runtimeDir, evidenceDir, proofDir]) fs.mkdirSync(dir);

  const runtimeManifestBytes = Buffer.from('{"files":{}}\n');
  const runtimeManifestPath = path.join(runtimeDir, 'runtime-manifest.json');
  fs.writeFileSync(runtimeManifestPath, runtimeManifestBytes);
  const manifestPath = path.join(base, 'manifest.json');
  fs.writeFileSync(manifestPath, '{"files":[]}\n');
  const files = {};
  const dependenciesByTest = {};
  const targets = [];
  const byFile = {};
  function addSnapshotFile(relativePath) {
    if (files[relativePath]) return files[relativePath];
    const source = fs.readFileSync(path.join(ROOT, ...relativePath.split('/')));
    const record = {
      path: relativePath, sha256: hash(source), contentBase64: source.toString('base64'), aprovado: true,
    };
    const diskPath = path.join(snapshotDir, ...relativePath.split('/'));
    fs.mkdirSync(path.dirname(diskPath), { recursive: true });
    fs.writeFileSync(diskPath, source);
    files[relativePath] = record;
    return record;
  }
  for (const testPath of PROTECTED_TEST_PATHS) {
    const record = addSnapshotFile(testPath);
    const source = Buffer.from(record.contentBase64, 'base64').toString('utf8');
    const dependencies = collectDependencies(testPath, source);
    const targetDependencies = dependencies.map(dependency => {
      const dependencyRecord = addSnapshotFile(dependency.path);
      return { ...dependency, SHA256: dependencyRecord.sha256 };
    });
    dependenciesByTest[testPath] = targetDependencies.map(({ path: dependencyPath, SHA256 }) => {
      const dependencyRecord = files[dependencyPath];
      return { path: dependencyPath, sha256: SHA256, contentBase64: dependencyRecord.contentBase64, aprovado: true };
    });
    targets.push({ item: { PATH: testPath }, SHA256: record.sha256, dependencies: targetDependencies });
    byFile[testPath] = { status: 'PASS', SHA256: record.sha256 };
  }
  addSnapshotFile('index.html');
  const unusedRecord = addSnapshotFile('package.json');
  const snapshot = {
    generatedAt: '2026-11-28T00:00:00.000Z', runtime: 'node', node: 'v22.0.0', policy: 'fail-closed',
    isolamento: { redeExterna: 'somente-configuracao-wsb', processoHost: 'nao-executado' },
    toctou: 'hash-dos-bytes-copiados', executavel: true, head: HEAD, branch: BRANCH,
    files, dependencies: dependenciesByTest, dependenciasNaoAprovadas: [], aprovacoesDinamicas: [], erros: [],
  };
  snapshot.integridade = snapshotIntegrity(snapshot);
  const snapshotBytes = Buffer.from(JSON.stringify(snapshot));
  const snapshotJson = path.join(base, 'snapshot.json');
  fs.writeFileSync(snapshotJson, snapshotBytes);
  fs.writeFileSync(path.join(snapshotDir, 'snapshot.json'), snapshotBytes);

  const currentBinding = computeBinding({
    root: ROOT, manifestPath, head: HEAD, branch: BRANCH,
    snapshotIntegrity: snapshot.integridade, runtimeManifestPath,
  });
  const proofPayload = {
    expectedBinding: currentBinding.binding, head: HEAD, branch: BRANCH,
    snapshotIntegrity: snapshot.integridade, runtimeManifestSha256: sha256(runtimeManifestBytes),
    guestContext: {
      platform: 'win32', username: 'WDAGUtilityAccount', executable: 'C:\\qa\\runtime\\node.exe',
      cwd: 'C:\\qa\\snapshot', root: 'C:\\qa\\snapshot',
    },
    results: [
      ...REQUIRED_PROOF_RESULTS.map(id => ({ id, status: 'PASS' })),
      { id: 'outside-mapping-write', status: 'PASS' },
      { id: 'host-path-absent:C:\\Projetos', status: 'PASS' },
      { id: 'host-path-absent:C:\\Users\\Paulo Sergio', status: 'PASS' },
    ],
  };
  const proof = Buffer.from(JSON.stringify({
    ...proofPayload, integrity: sha256(Buffer.from(JSON.stringify(proofPayload))),
  }));
  fs.writeFileSync(path.join(proofDir, 'guest-results-1.json'), proof);

  const receipt = createExecutionReceipt({
    binding: currentBinding.binding, snapshot, runtimeManifestSha256: sha256(runtimeManifestBytes),
    isolationProofBytes: proof, targets, byFile, generatedAt: '2026-11-28T00:00:00.000Z',
  });
  receipt.integrity = resultIntegrity(receipt);
  fs.writeFileSync(path.join(evidenceDir, 'runner-1.json'), JSON.stringify(receipt));
  fs.writeFileSync(path.join(evidenceDir, 'bootstrap-exit.txt'), 'zero');

  const pinPath = path.join(base, 'pin.json');
  fs.writeFileSync(pinPath, JSON.stringify({ ...currentBinding, reviewer: 'synthetic-fixture', justification: 'test-only' }));
  return { base, snapshotDir, runtimeManifestPath, snapshotJson, manifestPath, evidenceDir, proofDir, pinPath, unusedRecord };
}

function verify(fixture, overrides = {}) {
  return verifyCompletedRun({
    snapshotDir: fixture.snapshotDir,
    runtimeManifestPath: fixture.runtimeManifestPath,
    snapshotJson: fixture.snapshotJson,
    manifestPath: fixture.manifestPath,
    evidenceDir: fixture.evidenceDir,
    proofDir: fixture.proofDir,
    pinPath: fixture.pinPath,
    ...overrides,
  });
}

test('preflight rejects a snapshot with invalid integrity before opening the Sandbox', t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-a02-preflight-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const snapshotDir = path.join(base, 'snapshot');
  const runtimeDir = path.join(base, 'runtime');
  const evidenceDir = path.join(base, 'evidence');
  fs.mkdirSync(snapshotDir);
  fs.mkdirSync(runtimeDir);
  fs.mkdirSync(evidenceDir);
  const snapshot = {
    executavel: true, head: HEAD, branch: BRANCH, integridade: '0'.repeat(64),
    files: {}, dependencies: {}, erros: [],
  };
  const snapshotJson = path.join(base, 'snapshot.json');
  fs.writeFileSync(snapshotJson, JSON.stringify(snapshot));
  fs.writeFileSync(path.join(runtimeDir, 'runtime-manifest.json'), JSON.stringify({ files: {} }));
  const manifestPath = path.join(base, 'manifest.json');
  fs.writeFileSync(manifestPath, '{}');
  const result = preflight({
    snapshotDir, runtimeDir, snapshotJson, manifest: manifestPath,
    evidenceWriteDir: evidenceDir, pinPath: path.join(base, 'pin.json'),
  });
  assert.equal(result.ok, false);
  assert.ok(result.reasons.includes('SNAPSHOT_INTEGRITY_INVALID'));
});

test('official launcher acceptance path accepts only complete, pinned guest evidence for its fixed target set', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const result = verify(f);
  assert.equal(result.ok, true, result.reasons?.join(', '));
  assert.equal(result.testCount, PROTECTED_TEST_PATHS.length);
  assert.equal(result.passed, PROTECTED_TEST_PATHS.length);
});

test('official launcher acceptance path rejects missing result, proof, or nonzero guest exit', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  fs.unlinkSync(path.join(f.evidenceDir, 'runner-1.json'));
  assert.equal(verify(f).ok, false);
  fs.writeFileSync(path.join(f.evidenceDir, 'runner-1.json'), '{}');
  fs.unlinkSync(path.join(f.proofDir, 'guest-results-1.json'));
  assert.equal(verify(f).ok, false);
  fs.writeFileSync(path.join(f.proofDir, 'guest-results-1.json'), '{}');
  fs.writeFileSync(path.join(f.evidenceDir, 'bootstrap-exit.txt'), 'nonzero');
  assert.equal(verify(f).ok, false);
});

test('official launcher acceptance path rejects altered result integrity and stale snapshot identity', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const resultPath = path.join(f.evidenceDir, 'runner-1.json');
  const receipt = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  receipt.byFile[PROTECTED_TEST_PATHS[0]].status = 'FAIL';
  fs.writeFileSync(resultPath, JSON.stringify(receipt));
  assert.equal(verify(f).ok, false);

  const failed = makeFixture();
  t.after(() => fs.rmSync(failed.base, { recursive: true, force: true }));
  const failedResultPath = path.join(failed.evidenceDir, 'runner-1.json');
  const failedReceipt = JSON.parse(fs.readFileSync(failedResultPath, 'utf8'));
  failedReceipt.byFile[PROTECTED_TEST_PATHS[0]].status = 'FAIL';
  failedReceipt.integrity = resultIntegrity(failedReceipt);
  fs.writeFileSync(failedResultPath, JSON.stringify(failedReceipt));
  const failedGate = verify(failed);
  assert.equal(failedGate.ok, false);
  assert.ok(failedGate.reasons.includes('PROTECTED_GUEST_TESTS_NOT_ALL_PASS'));

  const stale = makeFixture();
  t.after(() => fs.rmSync(stale.base, { recursive: true, force: true }));
  const snapshot = JSON.parse(fs.readFileSync(stale.snapshotJson, 'utf8'));
  snapshot.head = 'f'.repeat(40);
  snapshot.integridade = snapshotIntegrity(snapshot);
  const bytes = Buffer.from(JSON.stringify(snapshot));
  fs.writeFileSync(stale.snapshotJson, bytes);
  fs.writeFileSync(path.join(stale.snapshotDir, 'snapshot.json'), bytes);
  assert.equal(verify(stale).ok, false);
});

test('official launcher acceptance path rejects pin drift and omitted or unexpected protected tests', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const pinPath = f.pinPath;
  const pin = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
  pin.files['scripts/qa/sandbox-launch.js'] = '0'.repeat(64);
  fs.writeFileSync(pinPath, JSON.stringify(pin));
  assert.equal(verify(f).ok, false);

  const clean = makeFixture();
  t.after(() => fs.rmSync(clean.base, { recursive: true, force: true }));
  const resultPath = path.join(clean.evidenceDir, 'runner-1.json');
  const receipt = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  receipt.execution.tests.pop();
  receipt.byFile[PROTECTED_TEST_PATHS[PROTECTED_TEST_PATHS.length - 1]] = undefined;
  receipt.integrity = resultIntegrity(receipt);
  fs.writeFileSync(resultPath, JSON.stringify(receipt));
  assert.equal(verify(clean).ok, false);
});

test('official launcher acceptance path rejects a dependency absent from the approved snapshot closure', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const resultPath = path.join(f.evidenceDir, 'runner-1.json');
  const receipt = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  receipt.execution.tests[0].dependencies = [{ path: 'tests/not-approved.js', sha256: 'a'.repeat(64) }];
  receipt.integrity = resultIntegrity(receipt);
  fs.writeFileSync(resultPath, JSON.stringify(receipt));
  assert.equal(verify(f).ok, false);
});

test('official launcher acceptance path rejects an unexpected but snapshot-present dependency', t => {
  const f = makeFixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const resultPath = path.join(f.evidenceDir, 'runner-1.json');
  const receipt = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  receipt.execution.tests[0].dependencies = [{ path: 'package.json', sha256: f.unusedRecord.sha256 }];
  receipt.integrity = resultIntegrity(receipt);
  fs.writeFileSync(resultPath, JSON.stringify(receipt));
  assert.equal(verify(f).ok, false);
});

test('launch pin rejects code changed after approval and covers both host gate and target manifest', t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-a02-pin-drift-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'root');
  fs.mkdirSync(root);
  for (const relative of BINDING_FILES) {
    const destination = path.join(root, ...relative.split('/'));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(ROOT, ...relative.split('/')), destination);
  }
  const manifestPath = path.join(base, 'manifest.json');
  const runtimeManifestPath = path.join(base, 'runtime-manifest.json');
  fs.writeFileSync(manifestPath, '{"files":[]}');
  fs.writeFileSync(runtimeManifestPath, '{"files":{}}');
  const bindingArgs = { root, manifestPath, head: HEAD, branch: BRANCH, snapshotIntegrity: 'a'.repeat(64), runtimeManifestPath };
  const approved = computeBinding(bindingArgs);
  fs.appendFileSync(path.join(root, 'scripts', 'qa', 'test-inventory-run.js'), '\n// changed after approval\n');
  const current = computeBinding(bindingArgs);
  assert.notEqual(approved.binding, current.binding);
  assert.ok(verifyPin(approved, current).some(reason => reason.startsWith('ARQUIVO_DIVERGE_DO_PIN:scripts/qa/test-inventory-run.js')));
  assert.ok(BINDING_FILES.includes('scripts/qa/sandbox-launch.js'));
  assert.ok(BINDING_FILES.includes('scripts/qa/sandbox-targets.js'));
});

test('manual WSB generation path is disabled so execution cannot skip the host receipt gate', () => {
  assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'scripts/qa/sandbox-launch.js'), '--write'], {
    cwd: ROOT, encoding: 'utf8', stdio: 'pipe',
  }), error => String(error.stderr).includes('MANUAL_WSB_EXECUTION_DISABLED_USE_LAUNCH'));
});
