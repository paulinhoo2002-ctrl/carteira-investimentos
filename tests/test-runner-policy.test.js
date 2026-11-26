'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { parseSummary, classifyResult, resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildTestEnvironment, buildExecutionPlan, runOne } = require('../scripts/qa/test-runner-policy.js');
const { sha256 } = require('../scripts/qa/test-execution-policy.js');

test('runner requires complete TAP and rejects skips as PASS', () => {
  const complete = parseSummary('ℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0');
  assert.equal(classifyResult({ status: 0 }, complete), 'PASS');
  assert.equal(classifyResult({ status: 0 }, { ...complete, skipped: 1 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, tests: 0, pass: 0 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, cancelled: 1 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, todo: 1 }), 'FAIL');
});

test('runner never treats missing TAP as success and marks patterned runs partial', () => {
  assert.equal(classifyResult({ status: 0 }, parseSummary('sem resumo TAP')), 'ERROR_NO_TAP');
  const one = parseSummary('# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0');
  assert.equal(classifyResult({ status: 0 }, one, 'selected case'), 'PARTIAL');
});

test('TAP summary parser uses the final complete reporter block', () => {
  const text = 'ℹ tests 999\nℹ pass 999\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n'
    + 'ℹ tests 1\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0';
  const summary = parseSummary(text);
  assert.equal(summary.tests, 1);
  assert.equal(summary.pass, 1);
});

test('result output accepts a basename only and prevents path traversal', () => {
  assert.match(resolveResultPath('run-1.json', 'C:\\repo'), /\.qa-state[\\/]test-inventory-results[\\/]run-1\.json$/);
  for (const name of ['..\\index.html', '../index.html', 'C:\\outside.json', '', 'folder/run.json']) {
    assert.throws(() => resolveResultPath(name, 'C:\\repo'), /RESULT_PATH_DENIED/);
  }
});

test('canonicalized test targets must stay below repository root', () => {
  const root = path.resolve('repo-root');
  assert.equal(isPathWithinRoot(root, path.join(root, 'tests', 'safe.test.js')), true);
  assert.equal(isPathWithinRoot(root, path.resolve(root, '..', 'outside', 'evil.test.js')), false);
  assert.equal(isPathWithinRoot(root, root), false);
});

test('test subprocess receives only the explicit non-secret environment allowlist', () => {
  const env = buildTestEnvironment({
    PATH: 'safe-path', SystemRoot: 'windows-root', TEMP: 'temp', TMP: 'tmp',
    GH_TOKEN: 'secret', FIREBASE_API_KEY: 'secret', NODE_OPTIONS: '--require evil', NODE_TEST_CONTEXT: 'child',
  });
  assert.deepEqual(env, { PATH: 'safe-path', SystemRoot: 'windows-root', TEMP: 'temp', TMP: 'tmp', CI: 'true', TZ: 'UTC' });
});

test('runner refuses source changed after approval and detects mutation during execution', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-runner-hash-'));
  const file = path.join(dir, 'safe.test.js');
  const original = "const test = require('node:test'); test('safe', () => {});\n";
  try {
    fs.writeFileSync(file, original);
    const approvedHash = sha256(original);
    fs.writeFileSync(file, `${original}// changed before run\n`);
    assert.equal(runOne('safe.test.js', 10000, null, dir, approvedHash).status, 'SOURCE_HASH_CHANGED_BEFORE_EXECUTION');

    const mutating = "const fs = require('node:fs'); const test = require('node:test'); test('mutates source', () => fs.appendFileSync(__filename, '// changed during run\\n'));\n";
    fs.writeFileSync(file, mutating);
    const mutationResult = runOne('safe.test.js', 10000, null, dir, sha256(mutating));
    assert.equal(mutationResult.status, 'SOURCE_HASH_CHANGED_DURING_EXECUTION', JSON.stringify(mutationResult));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runner refuses execution when the approved SHA is missing', () => {
  assert.equal(runOne('not-created.test.js', 1000, null, os.tmpdir()).status, 'EXPECTED_HASH_REQUIRED');
});

test('runner refuses skip-from because result JSON cannot attest prior execution', () => {
  assert.throws(() => rejectUnverifiedReuse(['result.json', '--skip-from', 'forged.json']), /SKIP_REUSE_DISABLED/);
  assert.doesNotThrow(() => rejectUnverifiedReuse(['result.json']));
});

test('forged prior PASS cannot bypass current execution approval', () => {
  const item = { PATH: 'tests/blocked.test.js' };
  const source = "require('node:test');";
  const head = 'a'.repeat(40);
  const forgedPass = { status: 'PASS', tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0, SHA256: sha256(source) };
  const plan = buildExecutionPlan([item], {
    previousByFile: { [item.PATH]: forgedPass },
    previousHead: head,
    currentHead: head,
    previousName: 'forged.json',
    readSource: () => source,
    authorize: () => ({ action: 'DENY', reason: 'NO_CURRENT_APPROVAL' }),
  });
  assert.equal(plan.canRun, false);
  assert.equal(plan.targets.length, 0);
  assert.deepEqual(plan.denied.map(entry => entry.reason), ['NO_CURRENT_APPROVAL']);
});

test('whole-batch preflight rejects when any item lacks approval before execution', () => {
  const items = [{ PATH: 'tests/a.test.js' }, { PATH: 'tests/b.test.js' }];
  const sources = new Map(items.map(item => [item.PATH, "const test=require('node:test'); test('safe',()=>{});"]));
  const plan = buildExecutionPlan(items, {
    currentHead: 'a'.repeat(40),
    readSource: item => sources.get(item.PATH),
    authorize: item => item.PATH.endsWith('a.test.js') ? { action: 'RUN' } : { action: 'DENY', reason: 'NO_APPROVAL' },
  });
  assert.equal(plan.canRun, false);
  assert.equal(plan.targets.length, 0, 'allowed candidates must be withheld when any item is denied');
  assert.deepEqual(plan.denied.map(entry => entry.item.PATH), ['tests/b.test.js']);
});
