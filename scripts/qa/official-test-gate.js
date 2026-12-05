'use strict';

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { buildNpmTestPlan, verifyNpmTestPlan } = require('./npm-test-plan.js');
const { verifyExecutionAuthorization, approvalSha256 } = require('./test-execution-policy.js');

const GUEST_ROOT = 'C:\\qa\\work';
const GUEST_NODE = 'C:\\qa\\runtime\\node.exe';

const CI_FILES = Object.freeze([
  'tests/import-center-core.test.js',
  'tests/v245-import-center-2.test.js',
  'tests/v285-import-center-workflow.test.js',
  'tests/import-center-architecture.test.js',
]);

function hostedCiImportAllowed(kind, name, env = process.env, context = {}) {
  if (kind !== '--script' || name !== 'test:import-center') return false;
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch'
    || env.GITHUB_REPOSITORY !== 'paulinhoo2002-ctrl/carteira-investimentos'
    || !/^\d+$/.test(env.GITHUB_RUN_ID || '')
    || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA || '')
    || !String(env.GITHUB_WORKFLOW_REF || '').includes('/.github/workflows/import-center-synthetic.yml@')
    || env.npm_lifecycle_event !== name) return false;
  try {
    const root = path.resolve(context.cwd || process.cwd());
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 10000 }).trim();
    if (git('rev-parse', 'HEAD') !== env.GITHUB_SHA || git('status', '--porcelain', '--untracked-files=all')) return false;
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const ciScript = 'node scripts/qa/official-test-gate.js --script test:import-center && node --test ' + CI_FILES.join(' ');
    if (pkg.scripts['test:import-center'] !== ciScript || pkg.scripts['pretest:import-center'] || pkg.scripts['posttest:import-center']) return false;
    const plan = buildNpmTestPlan({ scripts: pkg.scripts, root, rootScript: name });
    if (!verifyNpmTestPlan(plan) || JSON.stringify(plan.files.map(file => file.path).sort()) !== JSON.stringify([...CI_FILES].sort())) return false;
    const decisions = JSON.parse(fs.readFileSync(path.join(root, 'scripts/qa/test-inventory-decisions.json'), 'utf8'));
    const approvals = JSON.parse(fs.readFileSync(path.join(root, 'scripts/qa/test-execution-approvals.json'), 'utf8')).approvals;
    for (const file of CI_FILES) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      if (decisions[file]?.RUN_POLICY !== 'run' || decisions[file]?.EXECUTION_SCOPE !== 'CI_HOSTED_SYNTHETIC'
        || approvals[file]?.EXECUTION_SCOPE !== 'CI_HOSTED_SYNTHETIC'
        || verifyExecutionAuthorization(file, source, { decisions, approvals }).action !== 'VERIFIED') return false;
    }
    console.log('CI_IMPORT_PREFLIGHT=' + JSON.stringify({ runId: env.GITHUB_RUN_ID, sha: env.GITHUB_SHA, tests: CI_FILES }));
    return true;
  } catch {
    return false;
  }
}

function guestBatchAllowed(kind, name, env = process.env, context = {}) {
  if (kind !== '--script' || !name || !/^[A-Za-z0-9:_-]+$/.test(name)) return false;
  const cwd = path.win32.resolve(context.cwd || process.cwd()).toLowerCase();
  const execPath = path.win32.resolve(context.execPath || process.execPath).toLowerCase();
  const username = String(context.username || os.userInfo().username).toLowerCase();
  if (process.platform !== 'win32' || username !== 'wdagutilityaccount'
    || cwd !== GUEST_ROOT.toLowerCase() || execPath !== GUEST_NODE.toLowerCase()) return false;
  const lifecycle = String(env.npm_lifecycle_event || '');
  if (!lifecycle || ![name, 'pre' + name, 'post' + name].includes(lifecycle)) return false;
  if (!env.npm_package_json || path.win32.resolve(env.npm_package_json).toLowerCase() !== path.win32.resolve(GUEST_ROOT, 'package.json').toLowerCase()) return false;
  const expectedPlan = env.SM189_NPM_TEST_PLAN_SHA256;
  if (!/^[a-f0-9]{64}$/.test(expectedPlan || '')) return false;
  try {
    const root = path.resolve(process.cwd());
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const plan = buildNpmTestPlan({ scripts: pkg.scripts, root, rootScript: name });
    return verifyNpmTestPlan(plan) && plan.integrity === expectedPlan
      && plan.invocations.some(item => item.name === lifecycle)
      && plan.invocations.some(item => item.name === name || item.name === 'pre' + name || item.name === 'post' + name);
  } catch {
    return false;
  }
}

function main(args = process.argv.slice(2)) {
  const [kind, name, ...rest] = args;
  if (!['--script', '--workflow'].includes(kind) || !/^[A-Za-z0-9:_-]+$/.test(name || '') || rest.length) {
    console.error('OFFICIAL_TEST_GATE_USAGE: use --script <npm-test-script> or --workflow <workflow-job>.');
    process.exitCode = 2;
    return;
  }

  const target = `${kind.slice(2)}:${name}`;
  if (kind === '--script' && guestBatchAllowed(kind, name)) {
    console.log(`OFFICIAL_TEST_GUEST_BATCH: ${target}; snapshot-closed npm lifecycle authorized.`);
    return;
  }
  console.error(`OFFICIAL_TEST_BATCH_BLOCKED: ${target}; verified guest npm batch context unavailable; no test source was executed.`);
  process.exitCode = 2;
}

if (require.main === module) main();
module.exports = { main, guestBatchAllowed, hostedCiImportAllowed };
