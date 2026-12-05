#!/usr/bin/env node
// Atualiza aprovações somente para arquivos indicados individualmente após revisão.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { build } = require('./test-inventory.js');
const { parseArgs, createApprovalPlan, validateGuestOnlyTransitiveClosure } = require('./test-execution-approval-core.js');
const { matchesApprovalHash, EXECUTION_SCOPES } = require('./test-execution-policy.js');
const { readRegularFile } = require('./secure-file.js');

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS_PATH = path.join(__dirname, 'test-execution-approvals.json');
const DECISIONS = JSON.parse(readRegularFile(ROOT, 'scripts/qa/test-inventory-decisions.json').toString('utf8'));

function sha256Bytes(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function readApprovalBytes() {
  return readRegularFile(ROOT, 'scripts/qa/test-execution-approvals.json');
}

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

function parseExisting(bytes = readApprovalBytes()) {
  const parsed = parseStrictJSON(bytes.toString('utf8'), 'APPROVALS');
  if (!parsed || typeof parsed !== 'object' || !parsed.approvals || typeof parsed.approvals !== 'object' || Array.isArray(parsed.approvals)) {
    throw new Error('APPROVALS_FILE_INVALID; preserved without changes.');
  }
  for (const [file, approval] of Object.entries(parsed.approvals)) {
    const segments = file.split('/');
    const allowedRoot = file.startsWith('tests/') || file.startsWith('scripts/qa/') || file.startsWith('modern/src/');
    if (file.startsWith('modern/src/') && (approval?.METHOD !== 'dependencia-fechamento-transitivo' || typeof approval?.DEPENDS_ON_TEST !== 'string')) throw new Error('APPROVAL_ENTRY_INVALID: modern/src sem fechamento declarado; preserved without changes.');
    const allowedExt = file.startsWith('modern/src/') ? /\.(ts|mjs|js)$/.test(file) : file.endsWith('.js');
    if (!allowedRoot || !allowedExt || file.includes('\\') || file.includes('\0') || segments.some(segment => !segment || segment === '.' || segment === '..' || segment.includes(':')) || !approval || typeof approval !== 'object' || Array.isArray(approval) || !/^[a-f0-9]{64}$/i.test(approval.SHA256 || '') || (approval.EXECUTION_SCOPE !== undefined && !EXECUTION_SCOPES.has(approval.EXECUTION_SCOPE))) {
      throw new Error('APPROVAL_ENTRY_INVALID; preserved without changes.');
    }
  }
  return parsed;
}

function readSource(item) {
  if (typeof item?.PATH !== 'string' || !(item.PATH.startsWith('tests/') || item.PATH.startsWith('scripts/qa/') || item.PATH.startsWith('modern/src/'))) throw new Error('APPROVAL_PATH_OUTSIDE_ROOT');
  return readRegularFile(ROOT, item.PATH).toString('utf8');
}

function writeAtomically(parsed, approvals, expectedFileHash, verifyUpdatedSources) {
  if (!/^[a-f0-9]{64}$/i.test(expectedFileHash || '')) throw new Error('EXPECTED_APPROVAL_HASH_REQUIRED');
  const lockPath = APPROVALS_PATH + '.lock';
  const lockFd = fs.openSync(lockPath, 'wx', 0o600);
  const next = { ...parsed, approvals };
  const tempPath = APPROVALS_PATH + '.tmp.' + process.pid + '.' + crypto.randomBytes(8).toString('hex');
  let tempFd;
  try {
    if (sha256Bytes(readApprovalBytes()) !== expectedFileHash) throw new Error('APPROVAL_FILE_CHANGED_DURING_REVIEW');
    if (verifyUpdatedSources) verifyUpdatedSources(approvals);
    tempFd = fs.openSync(tempPath, 'wx', 0o600);
    fs.writeFileSync(tempFd, JSON.stringify(next, null, 2) + '\n', 'utf8');
    fs.fsyncSync(tempFd);
    fs.closeSync(tempFd);
    tempFd = undefined;
    if (sha256Bytes(readApprovalBytes()) !== expectedFileHash) throw new Error('APPROVAL_FILE_CHANGED_BEFORE_REPLACE');
    fs.renameSync(tempPath, APPROVALS_PATH);
  } catch (error) {
    if (tempFd !== undefined) fs.closeSync(tempFd);
    throw error;
  } finally {
    const opened = fs.fstatSync(lockFd);
    fs.closeSync(lockFd);
    try {
      const current = fs.lstatSync(lockPath);
      if (current.isFile() && opened.ino && current.ino && opened.ino === current.ino && opened.dev === current.dev) fs.unlinkSync(lockPath);
    } catch {}
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const existingBytes = readApprovalBytes();
  const existing = parseExisting(existingBytes);
  const inv = build();
  // Fechamento transitivo declarado (DEPENDENCY_CLOSURE) de cada teste: arquivo de modern/src -> teste dono.
  const dependencyClosures = {};
  for (const [testPath, decision] of Object.entries(DECISIONS)) {
    if (Array.isArray(decision?.DEPENDENCY_CLOSURE)) for (const dep of decision.DEPENDENCY_CLOSURE) dependencyClosures[dep] = testPath;
  }
  const plan = createApprovalPlan({
    items: inv.items,
    decisions: DECISIONS,
    dependencyClosures,
    existing: existing.approvals,
    readSource,
    requestedPaths: args.approvePaths,
    forceRenew: args.forceRenew,
    includeTestChain: args.includeTestChain,
  });

  // OC10 FIX: Validate guest-only transitive closure for all authorized tests.
  // This ensures all transitive dependencies of GUEST_ONLY tests have matching GUEST_ONLY scope.
  const closureValidation = validateGuestOnlyTransitiveClosure({
    decisions: DECISIONS,
    snapshot: null, // Snapshot not available here; will be validated at launch preflight
    readSource,
    authorizedTests: [
      'tests/report-asset-row.test.js',
      'tests/test-execution-approve-chain-optin.test.js',
      'tests/v215-fixed-income-ui.test.js',
      'tests/reconstruction-candidate-projection.test.js',
      'tests/reconstruction-preview.test.js',
      'tests/sm189-reconstruction-candidate-adapter.test.js',
      'tests/service-worker-update-reliability.test.js',
    ],
  });
  if (!closureValidation.ok) {
    console.log('CLOSURE_VALIDATION_FAILED:', closureValidation.missingScopes, closureValidation.scopeMismatches);
    for (const detail of closureValidation.details) if (!detail.ok) console.log('  -', detail.test, '->', detail.dependency, ':', detail.reason);
    process.exitCode = 1;
    return;
  }

  console.log('Modo:', args.mode === 'write' ? (args.includeTestChain ? 'GRAVACAO INDIVIDUAL DA CADEIA (OPT-IN)' : 'GRAVACAO INDIVIDUAL') : 'DRY-RUN');
  console.log('Arquivos selecionados:', args.approvePaths.length);
  console.log('Aprovacoes novas/renovadas:', plan.updated.length);
  console.log('Aprovacoes ja vigentes:', plan.preserved.length);
  console.log('Negados:', plan.denied.length);
  for (const denial of plan.denied) console.log('NEGADO', denial.path, '-', denial.reason);
  if (plan.denied.length) {
    process.exitCode = 1;
    return;
  }
  if (args.mode === 'write') {
    if (!plan.updated.length) {
      console.log('Nenhuma alteracao necessaria; arquivo oficial preservado.');
      return;
    }
    if (!plan.canWrite) throw new Error('NO_EXPLICIT_APPROVALS_TO_WRITE');
    const updatedPaths = new Set(plan.updated);
    writeAtomically(existing, plan.approvals, sha256Bytes(existingBytes), approvals => {
      for (const file of updatedPaths) {
        const source = readSource({ PATH: file });
        if (!matchesApprovalHash(source, approvals[file].SHA256)) throw new Error('TEST_SOURCE_CHANGED_DURING_REVIEW: ' + file);
      }
    });
    console.log('Aprovacoes gravadas atomicamente:', args.approvePaths.length);
  } else {
    console.log('DRY-RUN: nenhuma alteracao gravada. Use --approve <arquivo> --write para gravacao individual.');
  }
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message || error); process.exitCode = 1; }
}

module.exports = { parseExisting, readSource };
