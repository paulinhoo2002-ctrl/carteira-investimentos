'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { buildNpmTestPlan } = require('./npm-test-plan.js');
const { hasNpmBatchRuntime } = require('./sandbox-runtime.js');
const { buildTestEnvironment, buildExecutionPlan, snapshotApprovals } = require('./test-runner-policy.js');
const { decide } = require('./test-execution-policy.js');
const { build: buildInventory } = require('./test-inventory.js');

const GUEST = Object.freeze({ root: 'C:\\qa\\snapshot', runtime: 'C:\\qa\\runtime', work: 'C:\\qa\\work', evidence: 'C:\\qa\\evidence' });
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');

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

function snapshotRecords(snapshot) {
  const records = new Map(Object.entries(snapshot.files || {}));
  for (const list of Object.values(snapshot.dependencies || {})) for (const item of list || []) {
    const prior = records.get(item.path);
    if (prior && prior.sha256 !== item.sha256) throw new Error('NPM_BATCH_SNAPSHOT_CONFLICT:' + item.path);
    records.set(item.path, prior || item);
  }
  return records;
}

function verifyNpmTestBatchEvidence({ snapshot, evidenceDir = GUEST.evidence, runtimeManifest = null } = {}) {
  const directory = fs.lstatSync(evidenceDir);
  if (!directory.isDirectory() || directory.isSymbolicLink()
    || path.win32.resolve(fs.realpathSync(evidenceDir)).toLowerCase() !== path.win32.resolve(evidenceDir).toLowerCase()) {
    throw new Error('NPM_BATCH_EVIDENCE_DIRECTORY_INVALID');
  }
  const read = name => {
    const file = path.join(evidenceDir, name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('NPM_BATCH_EVIDENCE_FILE_INVALID:' + name);
    return fs.readFileSync(file);
  };
  const records = snapshotRecords(snapshot);
  if (runtimeManifest) for (const [rel, expected] of [['package.json', runtimeManifest.npmBatch?.packageJsonSha256], ['package-lock.json', runtimeManifest.npmBatch?.packageLockSha256]]) {
    if (!expected || records.get(rel)?.sha256 !== expected) throw new Error('NPM_BATCH_RUNTIME_PACKAGE_MISMATCH:' + rel);
  }
  const readSnapshot = rel => {
    const record = records.get(rel);
    if (!record?.aprovado || typeof record.contentBase64 !== 'string') throw new Error('NPM_BATCH_SNAPSHOT_FILE_MISSING:' + rel);
    const bytes = Buffer.from(record.contentBase64, 'base64');
    if (sha256(bytes) !== record.sha256) throw new Error('NPM_BATCH_SNAPSHOT_HASH_INVALID:' + rel);
    return bytes;
  };
  const planBytes = read('npm-test-plan.json');
  const plan = JSON.parse(planBytes.toString('utf8'));
  const packageBytes = readSnapshot('package.json');
  const pkg = JSON.parse(packageBytes.toString('utf8'));
  const expected = buildNpmTestPlan({
    scripts: pkg.scripts,
    root: GUEST.root,
    readFile: readSnapshot,
    listFiles: dir => [...records.keys()].filter(file => file.startsWith(dir + '/')).map(file => file.slice(dir.length + 1)).filter(file => !file.includes('/')),
  });
  if (JSON.stringify(plan) !== JSON.stringify(expected)) throw new Error('NPM_BATCH_PLAN_MISMATCH');
  const stdout = read('npm-test-stdout.txt');
  const stderr = read('npm-test-stderr.txt');
  const result = JSON.parse(read('npm-test-result.json').toString('utf8'));
  const { integrity, ...body } = result;
  if (integrity !== sha256(Buffer.from(JSON.stringify(body), 'utf8'))) throw new Error('NPM_BATCH_RESULT_INTEGRITY_INVALID');
  if (result.status !== 'PASS' || result.complete !== true || result.exitCode !== 0 || result.signal !== null
    || result.planIntegrity !== expected.integrity || result.planSha256 !== sha256(planBytes)
    || result.stdoutSha256 !== sha256(stdout) || result.stderrSha256 !== sha256(stderr)) {
    throw new Error('NPM_BATCH_RESULT_INCOMPLETE');
  }
  const expectedScripts = expected.invocations.map(item => ({ ...item, status: 'PASS' }));
  const expectedTests = expected.files.map(item => ({ ...item, status: 'PASS' }));
  if (JSON.stringify(result.scripts) !== JSON.stringify(expectedScripts)
    || JSON.stringify(result.tests) !== JSON.stringify(expectedTests)) throw new Error('NPM_BATCH_RESULT_SET_MISMATCH');
  return result;
}

function copySnapshotToWork(snapshot, workDir) {
  if (path.win32.resolve(workDir).toLowerCase() !== GUEST.work.toLowerCase()) throw new Error('NPM_BATCH_WORKDIR_INVALID');
  if (fs.existsSync(workDir) && fs.readdirSync(workDir).length) throw new Error('NPM_BATCH_WORKDIR_NOT_EMPTY');
  fs.mkdirSync(workDir, { recursive: true });
  const root = path.win32.resolve(workDir).toLowerCase() + '\\';
  const records = snapshotRecords(snapshot);
  for (const [rel, record] of records) {
    if (record.aprovado !== true || typeof record.contentBase64 !== 'string') throw new Error('NPM_BATCH_FILE_NOT_APPROVED:' + rel);
    const bytes = Buffer.from(record.contentBase64, 'base64');
    if (bytes.toString('base64') !== record.contentBase64 || sha256(bytes) !== record.sha256) throw new Error('NPM_BATCH_FILE_HASH_INVALID:' + rel);
    const destination = path.win32.resolve(workDir, ...rel.split('/'));
    if (!destination.toLowerCase().startsWith(root)) throw new Error('NPM_BATCH_FILE_PATH_INVALID:' + rel);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, bytes, { flag: 'wx' });
  }
  const dependencySource = path.join(GUEST.runtime, 'project-node-modules');
  const dependencyTarget = path.join(workDir, 'node_modules');
  if (!fs.statSync(dependencySource).isDirectory()) throw new Error('NPM_BATCH_DEPENDENCIES_MISSING');
  fs.cpSync(dependencySource, dependencyTarget, { recursive: true, errorOnExist: true, force: false, dereference: false });
  return records;
}

function validateNpmBatchTargets({ plan, snapshot, root = GUEST.root } = {}) {
  // OC05 FIX: Read approvals/decisions EXCLUSIVELY from verified snapshot.
  // Never merge mutable work copy as authoritative base.
  const approvals = snapshotApprovals(snapshot, {}); // Empty base - snapshot only
  const decisionsFile = path.join(root, 'scripts', 'qa', 'test-inventory-decisions.json');
  const decisions = JSON.parse(fs.readFileSync(decisionsFile, 'utf8'));
  const inventory = buildInventory();
  const items = new Map(inventory.items.map(item => [item.PATH, item]));
  const selected = plan.files.map(file => items.get(file.path));
  if (selected.some(item => !item || item.KIND !== 'test' || item.EXECUTED_BY_TEST_CHAIN !== true)) {
    throw new Error('NPM_BATCH_TEST_INVENTORY_MISMATCH');
  }
  const execution = buildExecutionPlan(selected, {
    readSource: item => {
      const file = path.resolve(root, item.PATH);
      if (!file.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(file) || fs.lstatSync(file).isSymbolicLink()) return null;
      return fs.readFileSync(file, 'utf8');
    },
    authorize: (item, source) => decide(item.PATH, source, { approvals, decisions }),
    approvals,
  });
  if (!execution.canRun) throw new Error('NPM_BATCH_PREFLIGHT_DENIED:' + execution.denied.map(x => `${x.item.PATH}:${x.reason}`).join(','));
  return execution;
}

function runNpmTestBatch({ snapshot, timeoutMs = 3600000, spawn = spawnSync } = {}) {
  const contextOk = process.platform === 'win32'
    && os.userInfo().username.toLowerCase() === 'wdagutilityaccount'
    && path.win32.resolve(process.execPath).toLowerCase() === path.win32.resolve(GUEST.runtime, 'node.exe').toLowerCase()
    && path.win32.resolve(process.cwd()).toLowerCase() === GUEST.root.toLowerCase();
  if (!contextOk) throw new Error('NPM_BATCH_GUEST_REQUIRED');
  if (!snapshot || snapshot.executavel !== true) throw new Error('NPM_BATCH_SNAPSHOT_INVALID');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000) throw new Error('NPM_BATCH_TIMEOUT_INVALID');
  if (!hasNpmBatchRuntime(GUEST.runtime)) throw new Error('NPM_BATCH_RUNTIME_UNVERIFIED');
  const workDir = GUEST.work;
  const records = copySnapshotToWork(snapshot, workDir);
  const runtimeManifest = JSON.parse(fs.readFileSync(path.join(GUEST.runtime, 'runtime-manifest.json'), 'utf8'));
  for (const [rel, expected] of [['package.json', runtimeManifest.npmBatch.packageJsonSha256], ['package-lock.json', runtimeManifest.npmBatch.packageLockSha256]]) {
    if (records.get(rel)?.sha256 !== expected) throw new Error('NPM_BATCH_RUNTIME_PACKAGE_MISMATCH:' + rel);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(workDir, 'package.json'), 'utf8'));
  const plan = buildNpmTestPlan({ scripts: pkg.scripts, root: workDir });
  for (const target of plan.files) {
    if (records.get(target.path)?.sha256 !== target.sha256) throw new Error('NPM_BATCH_PLAN_TARGET_MISMATCH:' + target.path);
  }
  validateNpmBatchTargets({ plan, snapshot });
  const evidencePlan = path.join(GUEST.evidence, 'npm-test-plan.json');
  fs.writeFileSync(evidencePlan, JSON.stringify(plan, null, 1), { flag: 'wx' });
  const startedAt = new Date().toISOString();
  const npmCli = path.join(GUEST.runtime, 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const env = {
    ...buildTestEnvironment(process.env),
    PATH: [GUEST.runtime, path.join(workDir, 'node_modules', '.bin'), path.join(GUEST.runtime, 'node_modules', 'npm', 'bin'), process.env.PATH || ''].join(';'),
    TEMP: workDir,
    TMP: workDir,
    npm_config_offline: 'true',
    npm_config_audit: 'false',
    npm_config_fund: 'false',
    npm_config_update_notifier: 'false',
    npm_config_cache: path.join(workDir, '.npm-cache'),
    SM189_NPM_TEST_PLAN_SHA256: plan.integrity,
  };
  const run = spawn(process.execPath, [npmCli, 'test'], { cwd: workDir, env, timeout: timeoutMs, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, windowsHide: true, detached: true });
  if (run.error?.code === 'ETIMEDOUT' && Number.isInteger(run.pid)) {
    const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
    spawnSync(taskkill, ['/PID', String(run.pid), '/T', '/F'], { timeout: 10000, windowsHide: true, stdio: 'ignore' });
  }
  const stdout = Buffer.from(String(run.stdout || ''), 'utf8');
  const stderr = Buffer.from(String(run.stderr || ''), 'utf8');
  fs.writeFileSync(path.join(GUEST.evidence, 'npm-test-stdout.txt'), stdout, { flag: 'wx' });
  fs.writeFileSync(path.join(GUEST.evidence, 'npm-test-stderr.txt'), stderr, { flag: 'wx' });
  const status = run.error?.code === 'ETIMEDOUT' ? 'TIMEOUT' : run.status === 0 && !run.signal && !run.error ? 'PASS' : 'FAIL';
  const result = {
    schema: 'sm189.npm-test-result.v1',
    startedAt,
    endedAt: new Date().toISOString(),
    status,
    exitCode: Number.isInteger(run.status) ? run.status : null,
    signal: run.signal || null,
    planSha256: sha256(fs.readFileSync(evidencePlan)),
    planIntegrity: plan.integrity,
    stdoutSha256: sha256(stdout),
    stderrSha256: sha256(stderr),
    scripts: plan.invocations.map(item => ({ ...item, status: status === 'PASS' ? 'PASS' : 'UNKNOWN_INCOMPLETE' })),
    tests: plan.files.map(item => ({ ...item, status: status === 'PASS' ? 'PASS' : 'UNKNOWN_INCOMPLETE' })),
    complete: status === 'PASS',
  };
  result.integrity = sha256(Buffer.from(JSON.stringify(result), 'utf8'));
  fs.writeFileSync(path.join(GUEST.evidence, 'npm-test-result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  return result;
}

module.exports = { snapshotRecords, copySnapshotToWork, validateNpmBatchTargets, runNpmTestBatch, verifyNpmTestBatchEvidence };
