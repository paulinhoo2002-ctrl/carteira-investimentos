#!/usr/bin/env node
// Executa, um a um e sequencialmente, os testes fora da cadeia npm test, somente quando a política fail-closed
// (scripts/qa/test-execution-policy.js) autoriza: aprovação com SHA-256 atual e sem sinal bloqueante.
// Uso: node scripts/qa/test-inventory-run.js <saida.json> [--sandbox-evidence] [--only <caminho>] [--timeout-ms 240000]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('./test-inventory.js');
const { decide, sha256 } = require('./test-execution-policy.js');
const { resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildExecutionPlan, runOne, runInGuest, snapshotApprovals, atomicWriteJson } = require('./test-runner-policy.js');

const GUEST_RUN = process.argv.includes('--guest-run');

const GUEST_CHROME = 'C:\\qa\\runtime\\chromium\\chrome.exe';

// Modo --guest-run: HEAD vem do snapshot.json (sem Git), que o bootstrap já verificou byte a byte.
function guestSnapshotHead() {
  const snap = JSON.parse(fs.readFileSync(path.join(ROOT, 'snapshot.json'), 'utf8'));
  if (snap.executavel !== true || (snap.erros || []).length) throw new Error('SNAPSHOT_NAO_EXECUTAVEL.');
  if (!/^[a-f0-9]{40}$/.test(snap.head || '')) throw new Error('SNAPSHOT_HEAD_INVALIDO.');
  return snap.head;
}

// Prova de isolamento: arquivo gerado pelo bootstrap do guest, vinculado ao binding recebido do host.
function requireIsolationProof(expectedBinding) {
  const idx = process.argv.indexOf('--isolation-proof');
  if (idx < 0 || !process.argv[idx + 1]) throw new Error('ISOLATION_PROOF_REQUIRED.');
  if (!expectedBinding || !/^[a-f0-9]{64}$/.test(expectedBinding)) throw new Error('EXPECTED_BINDING_REQUIRED.');
  const proof = JSON.parse(fs.readFileSync(process.argv[idx + 1], 'utf8'));
  if (proof.expectedBinding !== expectedBinding) throw new Error('ISOLATION_PROOF_BINDING_MISMATCH.');
  const required = ['runtime-hash', 'snapshot-bytes', 'snapshot-readonly', 'evidence-writable', 'external-network-blocked', 'loopback-functional', 'subprocess-confinement', 'guest-tamper-rejection', 'node-runs', 'chromium-runs'];
  const byId = Object.fromEntries((proof.results || []).map(r => [r.id, r.status]));
  const missing = required.filter(id => byId[id] !== 'PASS');
  if (missing.length) throw new Error('ISOLATION_PROOF_INCOMPLETE: ' + missing.join(','));
}

// Diretório de trabalho exclusivo do guest (fora de evidências, snapshot e runtime).
function guestWorkDir() {
  const idx = process.argv.indexOf('--work-dir');
  if (idx < 0 || !process.argv[idx + 1]) throw new Error('WORK_DIR_REQUIRED.');
  const dir = path.win32.resolve(process.argv[idx + 1]);
  if (!dir.toLowerCase().startsWith('c:\\qa\\work')) throw new Error('WORK_DIR_OUTSIDE_GUEST_AREA.');
  return dir;
}

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS_FILE = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-execution-approvals.json'), 'utf8')).approvals || {};
// No guest, dependências são aprovadas pelo próprio snapshot já verificado (snapshot.json); fora dele nada é aprovado.
let APPROVALS = APPROVALS_FILE; // no modo --guest-run é substituído dentro de main(), após as provas de isolamento.
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));

function main() {
  rejectUnverifiedReuse(process.argv.slice(2));
  const outName = process.argv[2];
  if (!outName) throw new Error('RESULT_PATH_REQUIRED: informe um nome .json, sem diretórios.');
  const sandboxEvidence = process.argv.includes('--sandbox-evidence');
  if (process.argv.includes('--guest-run')) {
    if (!sandboxEvidence) throw new Error('GUEST_RUN_REQUIRES_SANDBOX_EVIDENCE.');
    requireIsolationProof(process.argv[process.argv.indexOf('--expected-binding') + 1]);
  }
  if (GUEST_RUN) APPROVALS = snapshotApprovals(JSON.parse(fs.readFileSync(path.join(ROOT, 'snapshot.json'), 'utf8')), APPROVALS_FILE);
  const out = resolveResultPath(outName, ROOT, { sandboxEvidence });
  const onlyIdx = process.argv.indexOf('--only');
  if (onlyIdx > -1 && !process.argv[onlyIdx + 1]) throw new Error('ONLY_TARGET_REQUIRED.');
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;
  // No modo --guest-run aceita vários --only (lista explícita de suítes do conjunto aprovado).
  const onlyList = GUEST_RUN ? process.argv.flatMap((arg, i, all) => (arg === '--only' && all[i + 1] ? [all[i + 1]] : [])) : (only ? [only] : []);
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
  for (const target of onlyList) if (!inv.items.some(item => item.KIND === 'test' && item.PATH === target && !item.EXECUTED_BY_TEST_CHAIN)) throw new Error('ONLY_TARGET_INVALID.');
  const selected = inv.items.filter(i => i.KIND === 'test' && !i.EXECUTED_BY_TEST_CHAIN && (onlyList.length === 0 || onlyList.includes(i.PATH)));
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
      const result = guestRun ? runInGuest(item.PATH, timeout, pattern, ROOT, SHA256, { workDir: guestWorkDir(), extraEnv: { CHROME_PATH: GUEST_CHROME, QA_FILTER_EVIDENCE_DIR: 'C:/qa/evidence' } }) : runOne(item.PATH, timeout, pattern, ROOT, SHA256);
      res.byFile[item.PATH] = { ...result, SHA256 };
      console.log(`${res.byFile[item.PATH].status} ${item.PATH}`);
      persist();
    }
    if (plan.canRun && !plan.targets.length) persist();
  } finally {
    res.integrity = sha256(JSON.stringify(res.byFile));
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
module.exports = { decide, runOne };
