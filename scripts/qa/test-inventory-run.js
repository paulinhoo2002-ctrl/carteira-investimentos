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
const { resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildExecutionPlan, runOne, atomicWriteJson } = require('./test-runner-policy.js');

const ROOT = path.resolve(__dirname, '..', '..');
const APPROVALS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-execution-approvals.json'), 'utf8')).approvals || {};
const DECISIONS = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-inventory-decisions.json'), 'utf8'));

function main() {
  rejectUnverifiedReuse(process.argv.slice(2));
  const outName = process.argv[2];
  if (!outName) throw new Error('RESULT_PATH_REQUIRED: informe um nome .json, sem diretórios.');
  const sandboxEvidence = process.argv.includes('--sandbox-evidence');
  const out = resolveResultPath(outName, ROOT, { sandboxEvidence });
  const onlyIdx = process.argv.indexOf('--only');
  if (onlyIdx > -1 && !process.argv[onlyIdx + 1]) throw new Error('ONLY_TARGET_REQUIRED.');
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;
  const tIdx = process.argv.indexOf('--timeout-ms');
  const timeout = tIdx > -1 ? Number(process.argv[tIdx + 1]) : 240000;
  if (!Number.isFinite(timeout) || timeout < 1 || timeout > 600000) throw new Error('TIMEOUT_INVALID: use 1..600000 ms.');
  const patternIdx = process.argv.indexOf('--test-name-pattern');
  if (patternIdx > -1 && !process.argv[patternIdx + 1]) throw new Error('PATTERN_REQUIRED.');
  const pattern = patternIdx > -1 ? process.argv[patternIdx + 1] : null;
  if (patternIdx > -1 && (!pattern || pattern.includes('\0'))) throw new Error('PATTERN_INVALID.');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const inv = build();
  if (only && !inv.items.some(item => item.KIND === 'test' && item.PATH === only && !item.EXECUTED_BY_TEST_CHAIN)) throw new Error('ONLY_TARGET_INVALID.');
  const selected = inv.items.filter(i => i.KIND === 'test' && !i.EXECUTED_BY_TEST_CHAIN && (!only || i.PATH === only));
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
      const result = runOne(item.PATH, timeout, pattern, ROOT, SHA256);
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
