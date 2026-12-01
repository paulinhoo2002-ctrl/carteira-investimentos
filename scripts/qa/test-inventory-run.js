#!/usr/bin/env node
// Executa, um a um e sequencialmente, os testes fora da cadeia npm test, somente quando a política fail-closed
// (scripts/qa/test-execution-policy.js) autoriza: aprovação com SHA-256 atual e sem sinal bloqueante.
// Uso: node scripts/qa/test-inventory-run.js <saida.json> [--sandbox-evidence] [--only <caminho>] [--timeout-ms 240000]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { build } = require('./test-inventory.js');
const { decide, sha256 } = require('./test-execution-policy.js');
const { resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildExecutionPlan, runOne, runInGuest, snapshotApprovals, atomicWriteJson } = require('./test-runner-policy.js');
const { createExecutionReceipt, resultIntegrity, validateProofResults } = require('./execution-receipt.js');
const { verifyNpmTestBatchEvidence } = require('./npm-test-dispatch.js');

const GUEST_RUN = process.argv.includes('--guest-run');
const INCLUDE_TEST_CHAIN = process.argv.includes('--include-test-chain');

const GUEST_CHROME = 'C:\\qa\\runtime\\chromium\\chrome.exe';
const GUEST_PATHS = Object.freeze({
  root: 'C:\\qa\\snapshot',
  runtime: 'C:\\qa\\runtime',
  evidence: 'C:\\qa\\evidence',
  proof: 'C:\\qa\\proof',
  work: 'C:\\qa\\work',
  node: 'C:\\qa\\runtime\\node.exe',
});

function normalizedWindowsPath(value) {
  return path.win32.resolve(String(value || '')).replace(/\\+$/, '').toLowerCase();
}

function currentGuestContext(root = ROOT) {
  return {
    platform: process.platform,
    username: os.userInfo().username,
    executable: normalizedWindowsPath(process.execPath),
    cwd: normalizedWindowsPath(process.cwd()),
    root: normalizedWindowsPath(root),
  };
}

function assertGuestContext(context) {
  if (context.platform !== 'win32'
    || String(context.username).toLowerCase() !== 'wdagutilityaccount'
    || context.executable !== normalizedWindowsPath(GUEST_PATHS.node)
    || context.cwd !== normalizedWindowsPath(GUEST_PATHS.root)
    || context.root !== normalizedWindowsPath(GUEST_PATHS.root)) {
    throw new Error('GUEST_ENVIRONMENT_REQUIRED.');
  }
}

function isWithinGuestWorkDir(value) {
  const dir = normalizedWindowsPath(value);
  const root = normalizedWindowsPath(GUEST_PATHS.work);
  return dir === root || dir.startsWith(root + '\\');
}

function isGuestProofPath(value) {
  return normalizedWindowsPath(path.win32.dirname(path.win32.resolve(String(value || '')))) === normalizedWindowsPath(GUEST_PATHS.proof);
}

function verifyIsolationProof({ proof, expectedBinding, expectedContext, snapshot, runtimeManifestSha256 }) {
  if (!proof || typeof proof !== 'object' || Array.isArray(proof)) throw new Error('ISOLATION_PROOF_INVALID.');
  if (!/^[a-f0-9]{64}$/.test(expectedBinding || '') || proof.expectedBinding !== expectedBinding) throw new Error('ISOLATION_PROOF_BINDING_MISMATCH.');
  if (proof.head !== snapshot.head || proof.branch !== snapshot.branch || proof.snapshotIntegrity !== snapshot.integridade) throw new Error('ISOLATION_PROOF_SNAPSHOT_MISMATCH.');
  if (proof.runtimeManifestSha256 !== runtimeManifestSha256) throw new Error('ISOLATION_PROOF_RUNTIME_MISMATCH.');
  if (JSON.stringify(proof.guestContext) !== JSON.stringify(expectedContext)) throw new Error('ISOLATION_PROOF_CONTEXT_MISMATCH.');
  const { integrity, ...payload } = proof;
  const actualIntegrity = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  if (!/^[a-f0-9]{64}$/.test(integrity || '') || integrity !== actualIntegrity) throw new Error('ISOLATION_PROOF_INTEGRITY_INVALID.');
  if (!Array.isArray(proof.results) || !proof.results.length) throw new Error('ISOLATION_PROOF_RESULTS_INVALID.');
  const results = new Map();
  for (const result of proof.results) {
    if (!result || typeof result.id !== 'string' || !result.id || !['PASS', 'FAIL', 'BLOCKED', 'WARN'].includes(result.status) || results.has(result.id)) {
      throw new Error('ISOLATION_PROOF_RESULT_INVALID.');
    }
    results.set(result.id, result.status);
  }
  const required = ['guest-environment', 'runtime-hash', 'snapshot-bytes', 'snapshot-readonly', 'evidence-writable', 'external-network-blocked', 'loopback-functional', 'subprocess-confinement', 'guest-tamper-rejection', 'node-runs', 'chromium-runs', 'java-runs', 'firebase-cli-runs', 'firestore-emulator-hash'];
  const missing = required.filter(id => results.get(id) !== 'PASS');
  if (missing.length) throw new Error('ISOLATION_PROOF_INCOMPLETE: ' + missing.join(','));
  try { validateProofResults(proof.results); }
  catch (error) { throw new Error('ISOLATION_PROOF_REJECTED: ' + String(error.message || error)); }
  return true;
}

function verifySnapshotOnDisk(snapshot, root = ROOT) {
  const { snapshotIntegrity } = require('./snapshot-sanitizer.js');
  if (!snapshot || snapshot.executavel !== true || snapshot.integridade !== snapshotIntegrity(snapshot)) throw new Error('SNAPSHOT_INTEGRITY_INVALID.');
  const records = new Map(Object.entries(snapshot.files || {}));
  for (const dependencies of Object.values(snapshot.dependencies || {})) {
    if (!Array.isArray(dependencies)) throw new Error('SNAPSHOT_DEPENDENCIES_INVALID.');
    for (const record of dependencies) {
      if (!record || typeof record.path !== 'string' || typeof record.contentBase64 !== 'string') throw new Error('SNAPSHOT_DEPENDENCY_INVALID.');
      const previous = records.get(record.path);
      if (previous && (previous.sha256 !== record.sha256 || previous.contentBase64 !== record.contentBase64)) throw new Error('SNAPSHOT_DEPENDENCY_CONFLICT:' + record.path);
      records.set(record.path, record);
    }
  }
  for (const [rel, record] of records) {
    if (!record || typeof record.contentBase64 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sha256 || '')) throw new Error('SNAPSHOT_RECORD_INVALID:' + rel);
    const expectedBytes = Buffer.from(record.contentBase64, 'base64');
    const actualPath = path.resolve(root, ...rel.split('/'));
    if (!isPathWithinRoot(root, actualPath) || !fs.existsSync(actualPath) || fs.lstatSync(actualPath).isSymbolicLink()) throw new Error('SNAPSHOT_FILE_INVALID:' + rel);
    const expectedHash = crypto.createHash('sha256').update(expectedBytes).digest('hex');
    const actualHash = crypto.createHash('sha256').update(fs.readFileSync(actualPath)).digest('hex');
    if (record.sha256 !== expectedHash || record.sha256 !== actualHash) throw new Error('SNAPSHOT_FILE_HASH_MISMATCH:' + rel);
  }
}

// Modo --guest-run: HEAD vem do snapshot.json (sem Git), que o bootstrap já verificou byte a byte.
function guestSnapshotHead() {
  const snap = JSON.parse(fs.readFileSync(path.join(ROOT, 'snapshot.json'), 'utf8'));
  if (snap.executavel !== true || (snap.erros || []).length) throw new Error('SNAPSHOT_NAO_EXECUTAVEL.');
  if (!/^[a-f0-9]{40}$/.test(snap.head || '')) throw new Error('SNAPSHOT_HEAD_INVALIDO.');
  return snap.head;
}

// Prova de isolamento: arquivo gerado pelo bootstrap do guest, vinculado ao binding recebido do host.
function requireIsolationProof(expectedBinding) {
  const context = currentGuestContext();
  assertGuestContext(context);
  const idx = process.argv.indexOf('--isolation-proof');
  if (idx < 0 || !process.argv[idx + 1]) throw new Error('ISOLATION_PROOF_REQUIRED.');
  if (!expectedBinding || !/^[a-f0-9]{64}$/.test(expectedBinding)) throw new Error('EXPECTED_BINDING_REQUIRED.');
  const proofPath = path.win32.resolve(process.argv[idx + 1]);
  if (!isGuestProofPath(proofPath)) throw new Error('ISOLATION_PROOF_OUTSIDE_PROOF_MOUNT.');
  const proofStat = fs.lstatSync(proofPath);
  if (!proofStat.isFile() || proofStat.isSymbolicLink()) throw new Error('ISOLATION_PROOF_FILE_INVALID.');
  const proofBytes = fs.readFileSync(proofPath);
  const proof = JSON.parse(proofBytes.toString('utf8'));
  const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'snapshot.json'), 'utf8'));
  verifySnapshotOnDisk(snapshot);
  const runtimeManifest = fs.readFileSync(path.join(GUEST_PATHS.runtime, 'runtime-manifest.json'));
  verifyIsolationProof({ proof, expectedBinding, expectedContext: context, snapshot, runtimeManifestSha256: crypto.createHash('sha256').update(runtimeManifest).digest('hex') });
  return { proof, proofPath, proofBytes, snapshot, runtimeManifestSha256: crypto.createHash('sha256').update(runtimeManifest).digest('hex') };
}

// Diretório de trabalho exclusivo do guest (fora de evidências, snapshot e runtime).
function guestWorkDir() {
  const idx = process.argv.indexOf('--work-dir');
  if (idx < 0 || !process.argv[idx + 1]) throw new Error('WORK_DIR_REQUIRED.');
  const dir = path.win32.resolve(process.argv[idx + 1]);
  const normalizedDir = normalizedWindowsPath(dir);
  if (!isWithinGuestWorkDir(normalizedDir)) throw new Error('WORK_DIR_OUTSIDE_GUEST_AREA.');
  return dir;
}

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS_FILE = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-execution-approvals.json'), 'utf8')).approvals || {};
// No guest, dependências são aprovadas pelo próprio snapshot já verificado (snapshot.json); fora dele nada é aprovado.
let APPROVALS = APPROVALS_FILE; // no modo --guest-run é substituído dentro de main(), após as provas de isolamento.
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));

function isAllowedTarget(item, { guestRun = false, includeTestChain = false } = {}) {
  return item?.KIND === 'test' && (!item.EXECUTED_BY_TEST_CHAIN || (guestRun && includeTestChain));
}

function main() {
  rejectUnverifiedReuse(process.argv.slice(2));
  if (INCLUDE_TEST_CHAIN && !GUEST_RUN) throw new Error('TEST_CHAIN_REQUIRES_GUEST_RUN.');
  const outName = process.argv[2];
  if (!outName) throw new Error('RESULT_PATH_REQUIRED: informe um nome .json, sem diretórios.');
  const sandboxEvidence = process.argv.includes('--sandbox-evidence');
  let isolation = null;
  if (process.argv.includes('--guest-run')) {
    if (!sandboxEvidence) throw new Error('GUEST_RUN_REQUIRES_SANDBOX_EVIDENCE.');
    isolation = requireIsolationProof(process.argv[process.argv.indexOf('--expected-binding') + 1]);
  }
  const npmBatchResult = guestRun && INCLUDE_TEST_CHAIN
    ? verifyNpmTestBatchEvidence({ snapshot: isolation.snapshot })
    : null;
  if (GUEST_RUN) APPROVALS = snapshotApprovals(JSON.parse(fs.readFileSync(path.join(ROOT, 'snapshot.json'), 'utf8')), APPROVALS_FILE);
  const out = resolveResultPath(outName, ROOT, { sandboxEvidence });
  const onlyIdx = process.argv.indexOf('--only');
  if (onlyIdx > -1 && !process.argv[onlyIdx + 1]) throw new Error('ONLY_TARGET_REQUIRED.');
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;
  // No modo --guest-run aceita vários --only (lista explícita de suítes do conjunto aprovado).
  const onlyList = GUEST_RUN ? process.argv.flatMap((arg, i, all) => (arg === '--only' && all[i + 1] ? [all[i + 1]] : [])) : (only ? [only] : []);
  if (INCLUDE_TEST_CHAIN && onlyList.length === 0) throw new Error('TEST_CHAIN_REQUIRES_EXPLICIT_ONLY.');
  const tIdx = process.argv.indexOf('--timeout-ms');
  const timeout = tIdx > -1 ? Number(process.argv[tIdx + 1]) : 240000;
  if (!Number.isFinite(timeout) || timeout < 1 || timeout > 600000) throw new Error('TIMEOUT_INVALID: use 1..600000 ms.');
  const patternIdx = process.argv.indexOf('--test-name-pattern');
  if (patternIdx > -1 && !process.argv[patternIdx + 1]) throw new Error('PATTERN_REQUIRED.');
  const pattern = patternIdx > -1 ? process.argv[patternIdx + 1] : null;
  if (patternIdx > -1 && (!pattern || pattern.includes('\0'))) throw new Error('PATTERN_INVALID.');
  const guestRun = process.argv.includes('--guest-run');
  const head = guestRun ? guestSnapshotHead() : execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const inv = build();
  for (const target of onlyList) if (!inv.items.some(item => item.PATH === target && isAllowedTarget(item, { guestRun, includeTestChain: INCLUDE_TEST_CHAIN }))) throw new Error('ONLY_TARGET_INVALID.');
  const selected = inv.items.filter(i => isAllowedTarget(i, { guestRun, includeTestChain: INCLUDE_TEST_CHAIN }) && (onlyList.length === 0 || onlyList.includes(i.PATH)));
  if (!selected.length) throw new Error('NO_TEST_TARGETS_SELECTED.');
  const res = {
    generatedAt: new Date().toISOString(),
    HEAD: head,
    policy: 'fail-closed',
    manifest: {
      head,
      runtime: 'node',
      node: process.version,
      command: 'test-inventory-run',
      policy: 'fail-closed',
      generatedAt: new Date().toISOString(),
    },
    byFile: {},
  };
  const realRoot = fs.realpathSync(ROOT);
  const plan = buildExecutionPlan(selected, {
    readSource: item => {
    const sourcePath = path.resolve(ROOT, item.PATH);
    if (!isPathWithinRoot(ROOT, sourcePath) || !fs.existsSync(sourcePath) || fs.lstatSync(sourcePath).isSymbolicLink()) return null;
    const realSource = fs.realpathSync(sourcePath);
    if (!isPathWithinRoot(realRoot, realSource)) return null;
    return fs.readFileSync(realSource, 'utf8');
    },
    authorize: (item, source) => decide(item.PATH, source, { approvals: APPROVALS, decisions: DECISIONS }),
    approvals: APPROVALS, // dependências são conferidas contra as mesmas aprovações (antes faltava e todas eram recusadas)
  });
  if (guestRun && plan.canRun) {
    const expectedBindingIndex = process.argv.indexOf('--expected-binding');
    const binding = expectedBindingIndex >= 0 ? process.argv[expectedBindingIndex + 1] : '';
    if (!isolation || isolation.snapshot.head !== head) throw new Error('EXECUTION_RECEIPT_CONTEXT_MISSING.');
    res.schema = 'sm189.79a3.execution-receipt.v1';
    res.execution = createExecutionReceipt({
      binding,
      snapshot: isolation.snapshot,
      runtimeManifestSha256: isolation.runtimeManifestSha256,
      isolationProofBytes: isolation.proofBytes,
      targets: plan.targets,
      byFile: res.byFile,
      npmBatchResult,
    }).execution;
  }
  const stateDir = path.dirname(out);
  if (sandboxEvidence) {
    const expectedEvidenceDir = path.win32.resolve('C:\\qa\\evidence');
    if (path.resolve(stateDir) !== path.resolve(expectedEvidenceDir) || !fs.existsSync(stateDir)) throw new Error('SANDBOX_EVIDENCE_MOUNT_REQUIRED.');
    const evidenceStat = fs.lstatSync(stateDir);
    if (evidenceStat.isSymbolicLink() || !evidenceStat.isDirectory()) throw new Error('SANDBOX_EVIDENCE_DIRECTORY_INVALID.');
    if (path.resolve(fs.realpathSync(stateDir)) !== path.resolve(expectedEvidenceDir)) throw new Error('SANDBOX_EVIDENCE_REALPATH_MISMATCH.');
  } else {
    const qaStateDir = path.dirname(stateDir);
    for (const dir of [qaStateDir, stateDir]) {
      if (fs.existsSync(dir)) {
        if (fs.lstatSync(dir).isSymbolicLink()) throw new Error('RESULT_DIRECTORY_SYMLINK_DENIED.');
      } else fs.mkdirSync(dir);
    }
  }
  if (!sandboxEvidence) {
    const realStateDir = fs.realpathSync(stateDir);
    const relative = path.relative(realRoot, realStateDir);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('RESULT_DIRECTORY_OUTSIDE_REPOSITORY.');
  }
  try {
    const outputStat = fs.lstatSync(out);
    if (outputStat.isSymbolicLink()) throw new Error('RESULT_FILE_SYMLINK_DENIED.');
    throw new Error('RESULT_FILE_EXISTS_PRESERVED.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let resultHash = null;
  const persist = () => { resultHash = atomicWriteJson(out, res, resultHash); };
  try {
    if (!plan.canRun) {
      for (const { item, reason } of plan.denied) res.byFile[item.PATH] = { status: 'DENIED', reason };
      for (const item of selected) {
        if (!res.byFile[item.PATH]) res.byFile[item.PATH] = { status: 'NOT_RUN_PREFLIGHT_DENIED', reason: 'WHOLE_BATCH_PREFLIGHT_DENIED.' };
      }
      persist();
      console.error('WHOLE_BATCH_PREFLIGHT_DENIED; no tests executed.');
      process.exitCode = 1;
    } else for (const { item, SHA256 } of plan.targets) {
      let result;
      if (npmBatchResult) {
        const batchTarget = npmBatchResult.tests.find(target => target.path === item.PATH);
        if (!batchTarget || batchTarget.sha256 !== SHA256 || batchTarget.status !== 'PASS') throw new Error('NPM_BATCH_PROTECTED_TARGET_MISSING:' + item.PATH);
        result = { status: 'PASS', exit: 0, seconds: null, tests: null, pass: null, fail: 0, cancelled: 0, skipped: 0, todo: 0, source: 'npm-test-batch' };
      } else {
        result = guestRun ? runInGuest(item.PATH, timeout, pattern, ROOT, SHA256, { workDir: guestWorkDir(), extraEnv: { CHROME_PATH: GUEST_CHROME, QA_FILTER_EVIDENCE_DIR: 'C:/qa/evidence' }, executionScope: 'GUEST_ONLY', executionProof: isolation.proofBytes, binding }) : runOne(item.PATH, timeout, pattern, ROOT, SHA256);
      }
      res.byFile[item.PATH] = { ...result, SHA256 };
      console.log(`${res.byFile[item.PATH].status} ${item.PATH}`);
      persist();
    }
    if (plan.canRun && !plan.targets.length) persist();
  } finally {
    res.integrity = resultIntegrity(res);
    persist();
  }
  const tally = {};
  const outcomes = Object.values(res.byFile);
  for (const r of outcomes) tally[r.status] = (tally[r.status] || 0) + 1;
  console.log(JSON.stringify(tally));
  if (outcomes.some(result => result.status !== 'PASS')) {
    const isolationBlocked = outcomes.some(result => result.status === 'BLOCKED_ISOLATION')
      && outcomes.every(result => result.status === 'PASS' || result.status === 'BLOCKED_ISOLATION');
    if (isolationBlocked) {
      console.error('TESTS_BLOCKED: OS-enforced test isolation is unavailable; no test source was executed.');
      process.exitCode = 2;
    } else process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { decide, runOne, isAllowedTarget, normalizedWindowsPath, currentGuestContext, assertGuestContext, verifyIsolationProof, isWithinGuestWorkDir, isGuestProofPath, verifySnapshotOnDisk };
