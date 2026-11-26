'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sha256 } = require('./test-execution-policy.js');

const RESULT_DIR = path.join('.qa-state', 'test-inventory-results');

function parseSummary(text) {
  const keys = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i].match(/^(?:ℹ\s+|#\s*)tests\s+(\d+)$/);
    if (!start) continue;
    const block = { tests: Number(start[1]) };
    for (let j = i + 1; j < lines.length && !/^(?:ℹ\s+|#\s*)tests\s+\d+$/.test(lines[j]); j++) {
      const match = lines[j].match(/^(?:ℹ\s+|#\s*)(pass|fail|cancelled|skipped|todo)\s+(\d+)$/);
      if (match) block[match[1]] = Number(match[2]);
    }
    if (keys.every(key => Number.isInteger(block[key]))) blocks.push(block);
  }
  return blocks.at(-1) || Object.fromEntries(keys.map(key => [key, null]));
}

function classifyResult(result, summary, pattern = null) {
  if (result.error?.code === 'ETIMEDOUT') return 'TIMEOUT';
  if (summary.tests === null || Object.values(summary).some(value => value === null)) return 'ERROR_NO_TAP';
  if (pattern) return 'PARTIAL';
  const complete = summary.tests > 0
    && summary.pass === summary.tests
    && summary.fail === 0
    && summary.cancelled === 0
    && summary.skipped === 0
    && summary.todo === 0;
  return result.status === 0 && complete ? 'PASS' : 'FAIL';
}

function resolveResultPath(name, root) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/i.test(name) || name.includes('..')) {
    throw new Error('RESULT_PATH_DENIED: use somente nome de arquivo .json, sem diretórios.');
  }
  return path.resolve(root, RESULT_DIR, name);
}

function rejectUnverifiedReuse(args) {
  if (args.includes('--skip-from')) {
    throw new Error('SKIP_REUSE_DISABLED: result JSON is editable and cannot attest prior test execution.');
  }
}

function isPathWithinRoot(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function buildTestEnvironment(source = process.env) {
  const env = {};
  for (const key of ['PATH', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'COMSPEC']) {
    if (typeof source[key] === 'string') env[key] = source[key];
  }
  env.CI = 'true';
  env.TZ = 'UTC';
  return env;
}

function buildExecutionPlan(items, { readSource, authorize }) {
  const targets = [];
  const denied = [];
  for (const item of items) {
    const source = readSource(item);
    if (typeof source !== 'string') {
      denied.push({ item, reason: 'TEST_SOURCE_UNREADABLE.' });
      continue;
    }
    const hash = sha256(source);
    const decision = authorize(item, source);
    if (decision.action !== 'RUN') denied.push({ item, reason: decision.reason || 'EXECUTION_DENIED.' });
    else targets.push({ item, source, SHA256: hash });
  }
  if (denied.length) return { canRun: false, targets: [], denied };
  return { canRun: true, targets, denied };
}

function runOne(file, timeout, pattern = null, cwd = process.cwd(), expectedHash = null) {
  const started = Date.now();
  // No executor with OS-enforced network and filesystem isolation is available here.
  // Do not spawn the approved source under the caller's host identity.
  return {
    status: 'BLOCKED_ISOLATION',
    exit: null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    pattern,
    tests: null,
    pass: null,
    fail: null,
    cancelled: null,
    skipped: null,
    todo: null,
    tail: `OS_ISOLATION_REQUIRED: ${String(file || '')}`,
  };
}

module.exports = { RESULT_DIR, parseSummary, classifyResult, resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildTestEnvironment, buildExecutionPlan, runOne };
