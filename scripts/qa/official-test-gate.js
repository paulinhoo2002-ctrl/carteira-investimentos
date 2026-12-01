'use strict';

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { buildNpmTestPlan, verifyNpmTestPlan } = require('./npm-test-plan.js');

const GUEST_ROOT = 'C:\\qa\\work';
const GUEST_NODE = 'C:\\qa\\runtime\\node.exe';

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
    const plan = buildNpmTestPlan({ scripts: pkg.scripts, root });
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
module.exports = { main, guestBatchAllowed };
