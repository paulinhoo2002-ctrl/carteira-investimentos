'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createExecutionReceipt, verifyExecutionReceipt, resultIntegrity, REQUIRED_PROOF_RESULTS } = require('../scripts/qa/execution-receipt.js');
const { recomputeBinding } = require('../scripts/qa/sandbox-pin.js');
const { snapshotIntegrity } = require('../scripts/qa/snapshot-sanitizer.js');

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const HEAD = 'a'.repeat(40);
const RUNTIME = Buffer.from('{"files":{}}');

function fixture() {
  const testSource = 'const helper = re' + "quire('./helper.js');\nassert.equal(helper.answer(), 42);\n";
  const helperSource = 'exports.answer = () => 42;\n';
  const productSource = '<!doctype html><main data-qa="fixture"></main>\n';
  const testHash = hash(testSource);
  const helperHash = hash(helperSource);
  const productHash = hash(productSource);
  const snapshot = {
    generatedAt: '2026-11-28T00:00:00.000Z', runtime: 'node', node: 'v22.0.0', policy: 'fail-closed',
    isolamento: { redeExterna: 'somente-configuracao-wsb', processoHost: 'nao-executado' },
    toctou: 'hash-dos-bytes-copiados', executavel: true,
    head: HEAD,
    branch: 'test-branch',
    files: {
      'index.html': { path: 'index.html', sha256: productHash, contentBase64: Buffer.from(productSource).toString('base64'), aprovado: true },
      'tests/example.test.js': { path: 'tests/example.test.js', sha256: testHash, contentBase64: Buffer.from(testSource).toString('base64'), aprovado: true },
    },
    dependencies: {
      'tests/example.test.js': [{ path: 'tests/helper.js', sha256: helperHash, contentBase64: Buffer.from(helperSource).toString('base64'), aprovado: true }],
    },
    dependenciasNaoAprovadas: [], aprovacoesDinamicas: [], erros: [],
  };
  snapshot.integridade = snapshotIntegrity(snapshot);
  const target = {
    item: { PATH: 'tests/example.test.js' },
    SHA256: testHash,
    dependencies: [{ path: 'tests/helper.js', SHA256: helperHash }],
  };
  const currentBinding = {
    head: HEAD, branch: 'test-branch',
    manifestSha256: 'd'.repeat(64), runtimeManifestSha256: hash(RUNTIME),
    snapshotIntegrity: snapshot.integridade, files: {},
  };
  currentBinding.binding = recomputeBinding(currentBinding);
  const pin = { ...currentBinding };
  const proofPayload = {
    expectedBinding: currentBinding.binding,
    head: HEAD,
    branch: 'test-branch',
    snapshotIntegrity: snapshot.integridade,
    runtimeManifestSha256: hash(RUNTIME),
    guestContext: {
      platform: 'win32', username: 'WDAGUtilityAccount',
      executable: 'c:\\qa\\runtime\\node.exe', cwd: 'c:\\qa\\snapshot', root: 'c:\\qa\\snapshot',
    },
    results: [
      ...REQUIRED_PROOF_RESULTS.map(id => ({ id, status: 'PASS' })),
      { id: 'outside-mapping-write', status: 'PASS' },
      { id: 'host-path-absent:C:\\Projetos', status: 'PASS' },
      { id: 'host-path-absent:C:\\Users\\Paulo Sergio', status: 'PASS' },
    ],
  };
  const proof = Buffer.from(JSON.stringify({ ...proofPayload, integrity: hash(Buffer.from(JSON.stringify(proofPayload))) }));
  return { snapshot, target, currentBinding, pin, testHash, helperHash, productHash, proof };
}

test('execution receipt binds exact test and transitive local dependency hashes to snapshot and isolation proof', () => {
  const f = fixture();
  const receipt = createExecutionReceipt({
    binding: f.currentBinding.binding, snapshot: f.snapshot, runtimeManifestSha256: hash(RUNTIME),
    isolationProofBytes: f.proof, targets: [f.target], byFile: { 'tests/example.test.js': { status: 'PASS', SHA256: f.testHash } },
    generatedAt: '2026-11-28T00:00:00.000Z',
  });

  assert.equal(verifyExecutionReceipt(receipt, {
    expectedBinding: f.currentBinding.binding, pin: f.pin, currentBinding: f.currentBinding,
    snapshot: f.snapshot, runtimeManifestBytes: RUNTIME, isolationProofBytes: f.proof,
    expectedTestPaths: ['tests/example.test.js'],
  }).ok, true);
  assert.deepEqual(receipt.execution.tests[0].dependencies, [{ path: 'tests/helper.js', sha256: f.helperHash }]);
  assert.ok(receipt.execution.snapshotFiles.some(file => file.path === 'index.html' && file.sha256 === f.productHash));
});

test('execution receipt rejects any unexpected FAIL, BLOCKED, or WARN isolation result', () => {
  const f = fixture();
  for (const status of ['FAIL', 'BLOCKED', 'WARN']) {
    const proof = JSON.parse(f.proof.toString('utf8'));
    const { integrity, ...payload } = proof;
    payload.results.push({ id: 'unexpected-check', status });
    const bytes = Buffer.from(JSON.stringify({ ...payload, integrity: hash(Buffer.from(JSON.stringify(payload))) }));
    assert.throws(() => createExecutionReceipt({
      binding: f.currentBinding.binding, snapshot: f.snapshot, runtimeManifestSha256: hash(RUNTIME),
      isolationProofBytes: bytes, targets: [f.target],
      byFile: { 'tests/example.test.js': { status: 'PASS', SHA256: f.testHash } },
      generatedAt: '2026-11-28T00:00:00.000Z',
    }), /EXECUTION_RECEIPT_PROOF_RESULT_NOT_PASS/);
  }
});

test('execution receipt rejects a changed test outcome or file hash', () => {
  const f = fixture();
  const receipt = createExecutionReceipt({
    binding: f.currentBinding.binding, snapshot: f.snapshot, runtimeManifestSha256: hash(RUNTIME),
    isolationProofBytes: f.proof, targets: [f.target], byFile: { 'tests/example.test.js': { status: 'PASS', SHA256: f.testHash } },
    generatedAt: '2026-11-28T00:00:00.000Z',
  });
  const altered = structuredClone(receipt);
  altered.byFile['tests/example.test.js'].status = 'PASS_WITH_WARNINGS';
  assert.equal(verifyExecutionReceipt(altered, {
    expectedBinding: f.currentBinding.binding, pin: f.pin, currentBinding: f.currentBinding,
    snapshot: f.snapshot, runtimeManifestBytes: RUNTIME, isolationProofBytes: f.proof,
    expectedTestPaths: ['tests/example.test.js'],
  }).ok, false);
});

test('execution receipt rejects a snapshot, runtime, proof, or pin mismatch', () => {
  const f = fixture();
  const receipt = createExecutionReceipt({
    binding: f.currentBinding.binding, snapshot: f.snapshot, runtimeManifestSha256: hash(RUNTIME),
    isolationProofBytes: f.proof, targets: [f.target], byFile: { 'tests/example.test.js': { status: 'PASS', SHA256: f.testHash } },
    generatedAt: '2026-11-28T00:00:00.000Z',
  });
  const verify = overrides => verifyExecutionReceipt(receipt, {
    expectedBinding: f.currentBinding.binding, pin: f.pin, currentBinding: f.currentBinding,
    snapshot: f.snapshot, runtimeManifestBytes: RUNTIME, isolationProofBytes: f.proof, ...overrides,
    expectedTestPaths: ['tests/example.test.js'],
  });
  assert.equal(verify({ runtimeManifestBytes: Buffer.from('altered') }).ok, false);
  assert.equal(verify({ isolationProofBytes: Buffer.from('altered') }).ok, false);
  assert.equal(verify({ pin: { ...f.pin, binding: 'e'.repeat(64) } }).ok, false);
  assert.equal(verify({ expectedBinding: 'f'.repeat(64) }).ok, false);
  assert.equal(verify({ snapshot: { ...f.snapshot, head: 'f'.repeat(40) } }).ok, false);
});

test('execution receipt rejects an omitted or altered transitive dependency', () => {
  const f = fixture();
  const receipt = createExecutionReceipt({
    binding: f.currentBinding.binding, snapshot: f.snapshot, runtimeManifestSha256: hash(RUNTIME),
    isolationProofBytes: f.proof, targets: [f.target], byFile: { 'tests/example.test.js': { status: 'PASS', SHA256: f.testHash } },
    generatedAt: '2026-11-28T00:00:00.000Z',
  });
  const altered = structuredClone(receipt);
  altered.execution.tests[0].dependencies = [];
  altered.integrity = resultIntegrity(altered);
  assert.equal(verifyExecutionReceipt(altered, {
    expectedBinding: f.currentBinding.binding, pin: f.pin, currentBinding: f.currentBinding,
    snapshot: f.snapshot, runtimeManifestBytes: RUNTIME, isolationProofBytes: f.proof,
    expectedTestPaths: ['tests/example.test.js'],
  }).ok, false);
});
