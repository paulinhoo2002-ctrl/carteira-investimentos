'use strict';

// Read-only host-side verification for an isolated runner result.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { computeBinding, DEFAULT_PIN_PATH, sha256 } = require('./sandbox-pin.js');
const { snapshotIntegrity } = require('./snapshot-sanitizer.js');
const { verifySnapshotOnDisk } = require('./test-inventory-run.js');
const { verifyExecutionReceipt } = require('./execution-receipt.js');
const { PROTECTED_TEST_PATHS } = require('./sandbox-targets.js');
const { verifyNpmTestBatchEvidence } = require('./npm-test-dispatch.js');

const ROOT = path.resolve(__dirname, '..', '..');

function parseArgs(args) {
  const values = Object.create(null);
  const allowed = new Set(['--snapshot-json', '--snapshot-dir', '--runtime-manifest', '--proof', '--result', '--manifest', '--pin', '--evidence-dir']);
  for (let i = 0; i < args.length; i++) {
    const name = args[i];
    if (!name.startsWith('--')) throw new Error('ARGUMENT_INVALID:' + name);
    if (!allowed.has(name)) throw new Error('ARGUMENT_UNKNOWN:' + name);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error('ARGUMENT_VALUE_REQUIRED:' + name);
    if (values[name]) throw new Error('ARGUMENT_DUPLICATE:' + name);
    else values[name] = value;
  }
  for (const name of ['--snapshot-json', '--snapshot-dir', '--runtime-manifest', '--proof', '--result', '--manifest']) {
    if (!values[name]) throw new Error('ARGUMENT_REQUIRED:' + name);
  }
  return values;
}

function readRegularFile(filePath, label) {
  const abs = path.resolve(filePath);
  const stat = fs.lstatSync(abs);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('INPUT_FILE_INVALID:' + label);
  const real = fs.realpathSync(abs);
  if (path.win32.resolve(real).toLowerCase() !== path.win32.resolve(abs).toLowerCase()) throw new Error('INPUT_PATH_REPARSE_DENIED:' + label);
  return fs.readFileSync(abs);
}

function verifyFromPaths(args) {
  const values = parseArgs(args);
  const snapshotBytes = readRegularFile(values['--snapshot-json'], 'snapshot');
  const runtimeBytes = readRegularFile(values['--runtime-manifest'], 'runtime');
  const proofBytes = readRegularFile(values['--proof'], 'proof');
  const resultBytes = readRegularFile(values['--result'], 'result');
  if (!values['--evidence-dir']) throw new Error('NPM_BATCH_EVIDENCE_DIRECTORY_REQUIRED');
  const manifestPath = path.resolve(values['--manifest']);
  const manifestBytes = readRegularFile(manifestPath, 'manifest');
  const snapshotDir = path.resolve(values['--snapshot-dir']);
  const snapshotDirStat = fs.lstatSync(snapshotDir);
  if (!snapshotDirStat.isDirectory() || snapshotDirStat.isSymbolicLink()
    || path.win32.resolve(fs.realpathSync(snapshotDir)).toLowerCase() !== path.win32.resolve(snapshotDir).toLowerCase()) {
    throw new Error('SNAPSHOT_DIRECTORY_REPARSE_DENIED');
  }
  const snapshot = JSON.parse(snapshotBytes.toString('utf8'));
  const result = JSON.parse(resultBytes.toString('utf8'));
  const materializedSnapshot = readRegularFile(path.join(snapshotDir, 'snapshot.json'), 'materialized-snapshot');
  if (sha256(materializedSnapshot) !== sha256(snapshotBytes)) throw new Error('MATERIALIZED_SNAPSHOT_MISMATCH');
  if (snapshot.integridade !== snapshotIntegrity(snapshot)) throw new Error('SNAPSHOT_INTEGRITY_INVALID');
  verifySnapshotOnDisk(snapshot, snapshotDir);
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const branch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (snapshot.head !== head || snapshot.branch !== branch) throw new Error('SNAPSHOT_IDENTITY_MISMATCH');
  const runtimeManifestPath = path.resolve(values['--runtime-manifest']);
  const currentBinding = computeBinding({ root: ROOT, manifestPath, head, branch, snapshotIntegrity: snapshot.integridade, runtimeManifestPath });
  if (sha256(manifestBytes) !== currentBinding.manifestSha256 || sha256(runtimeBytes) !== currentBinding.runtimeManifestSha256) throw new Error('BINDING_INPUT_CHANGED_DURING_READ');
  const pinPath = values['--pin'] ? path.resolve(values['--pin']) : DEFAULT_PIN_PATH;
  const pinBytes = readRegularFile(pinPath, 'pin');
  const verification = verifyExecutionReceipt(result, {
    expectedBinding: currentBinding.binding,
    pin: JSON.parse(pinBytes.toString('utf8')),
    currentBinding,
    snapshot,
    runtimeManifestBytes: runtimeBytes,
    isolationProofBytes: proofBytes,
    expectedTestPaths: PROTECTED_TEST_PATHS,
    npmBatchResult: verifyNpmTestBatchEvidence({ snapshot, evidenceDir: values['--evidence-dir'], runtimeManifest: JSON.parse(runtimeBytes.toString('utf8')) }),
  });
  const statusCounts = {};
  for (const outcome of Object.values(result.byFile || {})) statusCounts[outcome.status] = (statusCounts[outcome.status] || 0) + 1;
  return { ok: verification.ok, reasons: verification.reasons, head, branch, binding: currentBinding.binding, testCount: PROTECTED_TEST_PATHS.length, statusCounts };
}

function findUniqueRunFile(directory, pattern, reason) {
  const absoluteDirectory = path.resolve(directory);
  const stat = fs.lstatSync(absoluteDirectory);
  if (!stat.isDirectory() || stat.isSymbolicLink()
    || path.win32.resolve(fs.realpathSync(absoluteDirectory)).toLowerCase() !== path.win32.resolve(absoluteDirectory).toLowerCase()) {
    throw new Error('RUN_EVIDENCE_DIRECTORY_INVALID:' + reason);
  }
  const matches = fs.readdirSync(absoluteDirectory, { withFileTypes: true }).filter(entry => pattern.test(entry.name));
  if (matches.length !== 1 || !matches[0].isFile() || matches[0].isSymbolicLink()) throw new Error('RUN_EVIDENCE_FILE_MISSING_OR_AMBIGUOUS:' + reason);
  const filePath = path.join(absoluteDirectory, matches[0].name);
  readRegularFile(filePath, reason);
  return filePath;
}

// This is the host-side acceptance gate used by sandbox-launch.js after the guest exits.
function verifyGuestRunEvidence({ snapshotDir, runtimeManifestPath, snapshotJson, manifestPath, evidenceDir, proofDir, pinPath, bootstrapExit } = {}) {
  try {
    if (bootstrapExit !== 'zero') throw new Error('GUEST_BOOTSTRAP_DID_NOT_EXIT_ZERO');
    const resultPath = findUniqueRunFile(evidenceDir, /^runner-\d+\.json$/, 'runner-result');
    const proofPath = findUniqueRunFile(proofDir, /^guest-results-\d+\.json$/, 'isolation-proof');
    const args = [
      '--snapshot-json', snapshotJson,
      '--snapshot-dir', snapshotDir,
      '--runtime-manifest', runtimeManifestPath,
      '--proof', proofPath,
      '--result', resultPath,
      '--manifest', manifestPath,
      '--evidence-dir', evidenceDir,
      '--pin', pinPath,
    ];
    const verification = verifyFromPaths(args);
    if (!verification.ok) return { ...verification, resultPath, proofPath, passed: 0 };
    const passed = verification.statusCounts?.PASS || 0;
    if (passed !== PROTECTED_TEST_PATHS.length
      || Object.keys(verification.statusCounts || {}).some(status => status !== 'PASS')) {
      return { ...verification, ok: false, reasons: ['PROTECTED_GUEST_TESTS_NOT_ALL_PASS'], resultPath, proofPath, passed };
    }
    return { ...verification, ok: true, reasons: [], resultPath, proofPath, passed };
  } catch (error) {
    return { ok: false, reasons: [String(error.message || error)], passed: 0 };
  }
}

if (require.main === module) {
  try {
    const result = verifyFromPaths(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(JSON.stringify({ ok: false, reasons: [String(error.message || error)] }, null, 2));
    process.exitCode = 1;
  }
}

module.exports = { parseArgs, verifyFromPaths, verifyGuestRunEvidence, readRegularFile, findUniqueRunFile };
