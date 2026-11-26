'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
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
  const failBeforeRun = status => ({
    status,
    exit: null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    pattern,
    tests: null,
    pass: null,
    fail: null,
    cancelled: null,
    skipped: null,
    todo: null,
    tail: status,
  });
  if (!/^[0-9a-f]{64}$/i.test(expectedHash || '')) return failBeforeRun('EXPECTED_HASH_REQUIRED');
  let sourcePath;
  try {
    const lexicalPath = path.resolve(cwd, file);
    const realRoot = fs.realpathSync(cwd);
    sourcePath = fs.realpathSync(lexicalPath);
    if (!isPathWithinRoot(realRoot, sourcePath) || fs.lstatSync(lexicalPath).isSymbolicLink()) return failBeforeRun('SOURCE_PATH_DENIED');
    if (sha256(fs.readFileSync(sourcePath)) !== expectedHash) return failBeforeRun('SOURCE_HASH_CHANGED_BEFORE_EXECUTION');
  } catch {
    return failBeforeRun('SOURCE_PATH_UNAVAILABLE');
  }
  const args = ['--test', '--test-concurrency=1'];
  if (pattern) args.push(`--test-name-pattern=${pattern}`);
  args.push(file);
  const result = spawnSync(process.execPath, args, { cwd, env: buildTestEnvironment(), encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  const text = `${result.stdout || ''}\n${result.stderr || ''}`;
  const summary = parseSummary(result.stdout || '');
  let status = classifyResult(result, summary, pattern);
  let actualHash = null;
  try {
    const afterPath = fs.realpathSync(path.resolve(cwd, file));
    if (!isPathWithinRoot(fs.realpathSync(cwd), afterPath) || afterPath !== sourcePath) status = 'SOURCE_PATH_CHANGED_DURING_EXECUTION';
    actualHash = sha256(fs.readFileSync(afterPath));
    if (actualHash !== expectedHash) status = 'SOURCE_HASH_CHANGED_DURING_EXECUTION';
  } catch {
    status = 'SOURCE_PATH_UNAVAILABLE_AFTER_EXECUTION';
  }
  return {
    status,
    exit: result.status,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    pattern,
    expectedSHA256: expectedHash,
    actualSHA256: actualHash,
    ...summary,
    tail: text.trim().split(/\r?\n/).slice(-160).join('\n').slice(-18000),
  };
}

module.exports = { RESULT_DIR, parseSummary, classifyResult, resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildTestEnvironment, buildExecutionPlan, runOne };
