'use strict';

// Receipt for the isolated test runner. It is a consistency record, not a host/TPM attestation.
// Hash integrity (SHA-256) proves byte-for-byte consistency of the proof payload, NOT isolation or authenticity.
// Isolation requires external attestation root of trust (launcher/OS/TPM) which is NOT provided by this module.
// Fail-closed scope is maintained until external attestation is integrated.
const crypto = require('node:crypto');
const path = require('node:path');
const { canonical, sha256, verifyPin } = require('./sandbox-pin.js');
const { snapshotIntegrity } = require('./snapshot-sanitizer.js');
const { collectDependencies } = require('./test-runner-policy.js');
const { approvalSha256 } = require('./test-execution-policy.js');

// Strict JSON parser that rejects duplicate keys (OC08 fix)
function parseStrictJSON(text, label = 'JSON') {
  let hasDuplicate = false;
  const parsed = JSON.parse(text, (key, value) => {
    if (key !== '' && this && Object.prototype.hasOwnProperty.call(this, key)) {
      hasDuplicate = true;
    }
    return value;
  });
  if (hasDuplicate) throw new Error('DUPLICATE_KEYS_IN_' + label.toUpperCase() + ': chaves duplicadas nao sao permitidas');
  return parsed;
}

const ROOT = path.resolve(__dirname, '..', '..');
const REQUIRED_PROOF_RESULTS = [
  'guest-environment', 'runtime-hash', 'snapshot-bytes', 'snapshot-readonly',
  'evidence-writable', 'external-network-blocked', 'loopback-functional',
  'expected-binding-present', 'no-credential-env', 'playwright-present', 'playwright-provisioned',
  'subprocess-confinement', 'guest-tamper-rejection', 'node-runs', 'chromium-runs',
  'java-runs', 'firebase-cli-runs', 'firestore-emulator-hash',
];
const OPTIONAL_WARN_PROOF_RESULT = 'outside-mapping-write';
const HOST_PATH_PROOF_RESULTS = ['C:\\Projetos', 'C:\\Users\\Paulo Sergio'].map(marker => `host-path-absent:${marker}`);
const HASH = /^[a-f0-9]{64}$/;

function validateProofResults(results) {
  if (!Array.isArray(results) || !results.length) throw new Error('EXECUTION_RECEIPT_PROOF_RESULTS_INVALID');
  const statuses = new Map();
  for (const item of results) {
    if (!item || typeof item.id !== 'string' || !item.id || !['PASS', 'FAIL', 'BLOCKED', 'WARN'].includes(item.status) || statuses.has(item.id)) {
      throw new Error('EXECUTION_RECEIPT_PROOF_RESULT_INVALID');
    }
    statuses.set(item.id, item.status);
  }
  const expected = new Set([...REQUIRED_PROOF_RESULTS, OPTIONAL_WARN_PROOF_RESULT, ...HOST_PATH_PROOF_RESULTS]);
  const unexpected = [...statuses.keys()].filter(id => !expected.has(id));
  if (unexpected.length) throw new Error('EXECUTION_RECEIPT_PROOF_RESULT_UNEXPECTED');
  const missing = [...expected].filter(id => !statuses.has(id));
  if (missing.length) throw new Error('EXECUTION_RECEIPT_ISOLATION_PROOF_INCOMPLETE');
  for (const [id, status] of statuses) {
    if (id === OPTIONAL_WARN_PROOF_RESULT && status === 'WARN') continue;
    if (status !== 'PASS') throw new Error('EXECUTION_RECEIPT_PROOF_RESULT_NOT_PASS');
  }
  return statuses;
}

function snapshotRecords(snapshot) {
  const records = new Map();
  for (const [rel, record] of Object.entries(snapshot?.files || {})) {
    if (!record || (record.path && record.path !== rel)) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_FILE_PATH_MISMATCH:' + rel);
    records.set(rel, record);
  }
  for (const list of Object.values(snapshot?.dependencies || {})) {
    if (!Array.isArray(list)) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_DEPENDENCIES_INVALID');
    for (const record of list) {
      if (!record || typeof record.path !== 'string') throw new Error('EXECUTION_RECEIPT_SNAPSHOT_RECORD_INVALID');
      const prior = records.get(record.path);
      if (prior && prior.sha256 !== record.sha256) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_RECORD_CONFLICT:' + record.path);
      records.set(record.path, prior || record);
    }
  }
  return records;
}

function recordBytes(record, rel) {
  if (!record || record.aprovado !== true || !HASH.test(record.sha256 || '') || typeof record.contentBase64 !== 'string') {
    throw new Error('EXECUTION_RECEIPT_FILE_NOT_APPROVED_IN_SNAPSHOT:' + rel);
  }
  const bytes = Buffer.from(record.contentBase64, 'base64');
  if (sha256(bytes) !== record.sha256) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_FILE_HASH_MISMATCH:' + rel);
  return bytes;
}

function normalizeDependencies(dependencies, testPath) {
  if (!Array.isArray(dependencies)) throw new Error('EXECUTION_RECEIPT_DEPENDENCIES_INVALID:' + testPath);
  const result = dependencies.map(dep => {
    if (!dep || typeof dep.path !== 'string' || !HASH.test(dep.SHA256 || dep.sha256 || '')) {
      throw new Error('EXECUTION_RECEIPT_DEPENDENCY_INVALID:' + testPath);
    }
    return { path: dep.path, sha256: String(dep.SHA256 || dep.sha256).toLowerCase() };
  }).sort((a, b) => a.path.localeCompare(b.path));
  if (new Set(result.map(dep => dep.path)).size !== result.length) throw new Error('EXECUTION_RECEIPT_DEPENDENCY_DUPLICATE:' + testPath);
  return result;
}

function deriveDependencies(testPath, snapshot, records = snapshotRecords(snapshot)) {
  const testRecord = records.get(testPath);
  const source = recordBytes(testRecord, testPath).toString('utf8');
  const dependencies = collectDependencies(testPath, source, {
    readFile(abs) {
      const rel = path.relative(ROOT, abs).split(path.sep).join('/');
      const record = records.get(rel);
      if (!record) throw new Error('EXECUTION_RECEIPT_DEPENDENCY_MISSING_FROM_SNAPSHOT:' + rel);
      return recordBytes(record, rel).toString('utf8');
    },
  });
  if (dependencies.some(dep => dep.reason || !HASH.test(dep.SHA256 || ''))) {
    throw new Error('EXECUTION_RECEIPT_DEPENDENCY_CLOSURE_INVALID:' + testPath);
  }
  return normalizeDependencies(dependencies, testPath);
}

function validateProof(proofBytes, { binding, snapshot, runtimeManifestSha256 }) {
  let proof;
  try { proof = JSON.parse(Buffer.from(proofBytes).toString('utf8')); } catch { throw new Error('EXECUTION_RECEIPT_PROOF_JSON_INVALID'); }
  const { integrity, ...payload } = proof || {};
  if (!HASH.test(integrity || '') || sha256(Buffer.from(JSON.stringify(payload), 'utf8')) !== integrity) throw new Error('EXECUTION_RECEIPT_PROOF_INTEGRITY_INVALID');
  if (proof.expectedBinding !== binding || proof.head !== snapshot.head || proof.branch !== snapshot.branch || proof.snapshotIntegrity !== snapshot.integridade || proof.runtimeManifestSha256 !== runtimeManifestSha256) {
    throw new Error('EXECUTION_RECEIPT_PROOF_BINDING_MISMATCH');
  }
  if (!proof.executionId || typeof proof.executionId !== 'string' || !/^[a-f0-9]{32}$/.test(proof.executionId)) {
    throw new Error('EXECUTION_RECEIPT_PROOF_EXECUTION_ID_INVALID');
  }
  const ctx = proof.guestContext || {};
  if (String(ctx.platform).toLowerCase() !== 'win32'
    || String(ctx.username).toLowerCase() !== 'wdagutilityaccount'
    || String(ctx.executable).replaceAll('/', '\\').toLowerCase() !== 'c:\\qa\\runtime\\node.exe'
    || String(ctx.cwd).replaceAll('/', '\\').toLowerCase() !== 'c:\\qa\\snapshot'
    || String(ctx.root).replaceAll('/', '\\').toLowerCase() !== 'c:\\qa\\snapshot') {
    throw new Error('EXECUTION_RECEIPT_GUEST_CONTEXT_INVALID');
  }
  validateProofResults(proof.results);
  return proof;
}

function receiptPayload(receipt) {
  const { integrity, ...payload } = receipt || {};
  return payload;
}

function jsonSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

function npmBatchSummary(batch) {
  if (!batch || batch.schema !== 'sm189.npm-test-result.v1' || batch.status !== 'PASS'
    || batch.complete !== true || batch.exitCode !== 0 || batch.signal !== null
    || !HASH.test(batch.planIntegrity || '') || !HASH.test(batch.planSha256 || '')
    || !HASH.test(batch.stdoutSha256 || '') || !HASH.test(batch.stderrSha256 || '')
    || !HASH.test(batch.integrity || '') || !Array.isArray(batch.scripts) || !batch.scripts.length
    || !Array.isArray(batch.tests) || !batch.tests.length
    || batch.scripts.some(item => item.status !== 'PASS')
    || batch.tests.some(item => item.status !== 'PASS')) {
    throw new Error('EXECUTION_RECEIPT_NPM_BATCH_INCOMPLETE');
  }
  return {
    status: batch.status,
    complete: batch.complete,
    exitCode: batch.exitCode,
    planIntegrity: batch.planIntegrity,
    planSha256: batch.planSha256,
    stdoutSha256: batch.stdoutSha256,
    stderrSha256: batch.stderrSha256,
    integrity: batch.integrity,
    scriptCount: batch.scripts.length,
    testFileCount: batch.tests.length,
  };
}

function createExecutionReceipt({ binding, snapshot, runtimeManifestSha256, isolationProofBytes, targets, byFile, npmBatchResult, generatedAt = new Date().toISOString() }) {
  if (!HASH.test(binding || '') || !HASH.test(runtimeManifestSha256 || '')) throw new Error('EXECUTION_RECEIPT_BINDING_INVALID');
  if (!snapshot || snapshot.executavel !== true || snapshotIntegrity(snapshot) !== snapshot.integridade) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_INVALID');
  const proof = validateProof(isolationProofBytes, { binding, snapshot, runtimeManifestSha256 });
  const executionId = proof.executionId;
  if (!Array.isArray(targets) || !targets.length || !byFile || typeof byFile !== 'object') throw new Error('EXECUTION_RECEIPT_TARGETS_INVALID');
  const records = snapshotRecords(snapshot);
  const snapshotFiles = [...records.entries()].map(([filePath, record]) => {
    recordBytes(record, filePath);
    return { path: filePath, sha256: record.sha256 };
  }).sort((a, b) => a.path.localeCompare(b.path));
  const seen = new Set();
  const tests = targets.map(target => {
    const testPath = target?.item?.PATH;
    if (typeof testPath !== 'string' || seen.has(testPath)) throw new Error('EXECUTION_RECEIPT_TEST_PATH_INVALID');
    seen.add(testPath);
    const testHash = String(target.SHA256 || '').toLowerCase();
    if (!HASH.test(testHash) || records.get(testPath)?.sha256 !== testHash
      || (byFile[testPath] && byFile[testPath].SHA256 !== testHash)) {
      throw new Error('EXECUTION_RECEIPT_TEST_HASH_MISMATCH:' + testPath);
    }
    const dependencies = normalizeDependencies(target.dependencies, testPath);
    const expected = deriveDependencies(testPath, snapshot, records);
    if (canonical(dependencies) !== canonical(expected)) throw new Error('EXECUTION_RECEIPT_DEPENDENCY_CLOSURE_MISMATCH:' + testPath);
    return { path: testPath, sha256: testHash, dependencies, executionScope: target.executionScope ?? 'GUEST_ONLY' };
  }).sort((a, b) => a.path.localeCompare(b.path));
  const receipt = {
    schema: 'sm189.79a3.execution-receipt.v1',
    generatedAt,
    HEAD: snapshot.head,
    manifest: { head: snapshot.head },
    execution: {
      binding,
      head: snapshot.head,
      branch: snapshot.branch,
      snapshotIntegrity: snapshot.integridade,
      runtimeManifestSha256,
      isolationProofSha256: sha256(Buffer.from(isolationProofBytes)),
      executionId,
      executionScope: 'GUEST_ONLY',
      snapshotFiles,
      npmTestBatch: npmBatchSummary(npmBatchResult),
      tests,
    },
    byFile,
  };
  return { ...receipt, integrity: sha256(Buffer.from(canonical(jsonSafe(receipt)), 'utf8')) };
}

function verifyExecutionReceipt(receipt, { expectedBinding, pin, currentBinding, snapshot, runtimeManifestBytes, isolationProofBytes, expectedTestPaths, npmBatchResult } = {}) {
  const reasons = [];
  try {
    if (!receipt || receipt.schema !== 'sm189.79a3.execution-receipt.v1') throw new Error('EXECUTION_RECEIPT_SCHEMA_INVALID');
    const payload = receiptPayload(receipt);
    if (!HASH.test(receipt.integrity || '') || sha256(Buffer.from(canonical(payload), 'utf8')) !== receipt.integrity) throw new Error('EXECUTION_RECEIPT_INTEGRITY_INVALID');
    if (!HASH.test(expectedBinding || '') || receipt.execution?.binding !== expectedBinding || currentBinding?.binding !== expectedBinding) throw new Error('EXECUTION_RECEIPT_BINDING_MISMATCH');
    const pinErrors = verifyPin(pin, currentBinding);
    if (pinErrors.length) throw new Error('EXECUTION_RECEIPT_PIN_INVALID:' + pinErrors.join(','));
    if (!snapshot || snapshotIntegrity(snapshot) !== snapshot.integridade || snapshot.executavel !== true) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_INVALID');
    const runtimeHash = sha256(Buffer.from(runtimeManifestBytes || []));
    if (receipt.HEAD !== snapshot.head || receipt.manifest?.head !== snapshot.head
      || receipt.execution.head !== snapshot.head || receipt.execution.branch !== snapshot.branch
      || receipt.execution.snapshotIntegrity !== snapshot.integridade) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_MISMATCH');
    if (runtimeHash !== receipt.execution.runtimeManifestSha256 || runtimeHash !== currentBinding.runtimeManifestSha256) throw new Error('EXECUTION_RECEIPT_RUNTIME_MISMATCH');
    const proof = validateProof(isolationProofBytes, { binding: expectedBinding, snapshot, runtimeManifestSha256: runtimeHash });
        if (sha256(Buffer.from(isolationProofBytes)) !== receipt.execution.isolationProofSha256) throw new Error('EXECUTION_RECEIPT_PROOF_HASH_MISMATCH');
        if (receipt.execution.executionId !== proof.executionId) throw new Error('EXECUTION_RECEIPT_EXECUTION_ID_MISMATCH');
        if (canonical(receipt.execution.npmTestBatch) !== canonical(npmBatchSummary(npmBatchResult))) throw new Error('EXECUTION_RECEIPT_NPM_BATCH_MISMATCH');
    if (!Array.isArray(expectedTestPaths) || !expectedTestPaths.length || expectedTestPaths.some(item => typeof item !== 'string' || !item)) {
      throw new Error('EXECUTION_RECEIPT_EXPECTED_TESTS_REQUIRED');
    }
    const expectedPaths = [...expectedTestPaths].sort();
    const receiptPaths = (receipt.execution.tests || []).map(item => item.path).sort();
    if (!receipt.execution.tests?.length || new Set(receiptPaths).size !== receiptPaths.length) throw new Error('EXECUTION_RECEIPT_TESTS_INVALID');
    if (new Set(expectedPaths).size !== expectedPaths.length) throw new Error('EXECUTION_RECEIPT_EXPECTED_TESTS_INVALID');
    if (canonical(expectedPaths) !== canonical(receiptPaths)) throw new Error('EXECUTION_RECEIPT_TEST_SET_MISMATCH');
    if (canonical(Object.keys(receipt.byFile || {}).sort()) !== canonical(receiptPaths)) throw new Error('EXECUTION_RECEIPT_RESULT_SET_MISMATCH');
    const records = snapshotRecords(snapshot);
    const expectedSnapshotFiles = [...records.entries()].map(([filePath, record]) => {
      recordBytes(record, filePath);
      return { path: filePath, sha256: record.sha256 };
    }).sort((a, b) => a.path.localeCompare(b.path));
    if (canonical(receipt.execution.snapshotFiles) !== canonical(expectedSnapshotFiles)) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_FILE_SET_MISMATCH');
    const decisionRecord = records.get('scripts/qa/test-inventory-decisions.json');
    const approvalRecord = records.get('scripts/qa/test-execution-approvals.json');
    if (!decisionRecord || !approvalRecord) throw new Error('EXECUTION_RECEIPT_SCOPE_POLICY_MISSING');
    const decisions = parseStrictJSON(recordBytes(decisionRecord, 'scripts/qa/test-inventory-decisions.json').toString('utf8'), 'DECISIONS');
    const approvals = parseStrictJSON(recordBytes(approvalRecord, 'scripts/qa/test-execution-approvals.json').toString('utf8'), 'APPROVALS').approvals || {};
    if (canonical(receipt.execution.snapshotFiles) !== canonical(expectedSnapshotFiles)) throw new Error('EXECUTION_RECEIPT_SNAPSHOT_FILE_SET_MISMATCH');
    for (const item of receipt.execution.tests) {
      if (records.get(item.path)?.sha256 !== item.sha256) throw new Error('EXECUTION_RECEIPT_TEST_SNAPSHOT_HASH_MISMATCH:' + item.path);
      const outcome = receipt.byFile?.[item.path];
      if (!outcome || outcome.SHA256 !== item.sha256 || typeof outcome.status !== 'string') throw new Error('EXECUTION_RECEIPT_TEST_RESULT_HASH_MISMATCH:' + item.path);
      if (!['PASS', 'FAIL', 'TIMEOUT', 'ERROR_NO_TAP', 'PARTIAL', 'BLOCKED_ISOLATION', 'HASH_DIVERGENTE'].includes(outcome.status)) throw new Error('EXECUTION_RECEIPT_TEST_STATUS_INVALID:' + item.path);
      const deps = deriveDependencies(item.path, snapshot, records);
      if (canonical(normalizeDependencies(item.dependencies, item.path)) !== canonical(deps)) throw new Error('EXECUTION_RECEIPT_DEPENDENCY_CLOSURE_MISMATCH:' + item.path);
      const decisionScope = decisions[item.path]?.EXECUTION_SCOPE ?? null;
      for (const dep of item.dependencies) {
        const depApproval = approvals[dep.path];
        const depSource = recordBytes(records.get(dep.path), dep.path).toString('utf8');
        if (!depApproval || depApproval.SHA256?.toLowerCase() !== approvalSha256(depSource) || (depApproval.EXECUTION_SCOPE ?? null) !== decisionScope) throw new Error('EXECUTION_RECEIPT_DEPENDENCY_SCOPE_MISMATCH:' + dep.path);
      }
      if (proof.head !== receipt.execution.head) throw new Error('EXECUTION_RECEIPT_PROOF_HEAD_MISMATCH');
    }
    const scopedTargets = receipt.execution.tests.some(item => item.executionScope === 'GUEST_ONLY');
    if (scopedTargets && receipt.execution.executionScope !== 'GUEST_ONLY') throw new Error('EXECUTION_RECEIPT_GUEST_SCOPE_REQUIRED');
    if (!scopedTargets && receipt.execution.executionScope !== undefined && receipt.execution.executionScope !== 'GUEST_ONLY') throw new Error('EXECUTION_RECEIPT_EXECUTION_SCOPE_INVALID');
    // Consistency check: if top-level is GUEST_ONLY, all test items must be GUEST_ONLY; if any test item is GUEST_ONLY, top-level must be GUEST_ONLY.
    if (receipt.execution.executionScope === 'GUEST_ONLY') {
      for (const item of receipt.execution.tests) {
        if (item.executionScope !== 'GUEST_ONLY') throw new Error('EXECUTION_RECEIPT_TEST_SCOPE_MISMATCH: top-level GUEST_ONLY requires all test items GUEST_ONLY');
      }
    } else if (scopedTargets) {
      throw new Error('EXECUTION_RECEIPT_TEST_SCOPE_MISMATCH: test item GUEST_ONLY requires top-level GUEST_ONLY');
    }
  } catch (error) {
    reasons.push(String(error.message || error));
  }
  return { ok: reasons.length === 0, reasons };
}

function resultIntegrity(result) {
  return sha256(Buffer.from(canonical(jsonSafe(receiptPayload(result))), 'utf8'));
}

module.exports = { createExecutionReceipt, verifyExecutionReceipt, resultIntegrity, deriveDependencies, validateProof, validateProofResults, REQUIRED_PROOF_RESULTS, npmBatchSummary };
