'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const NPM_REF = /\bnpm(?:\.cmd)?\s+(?:run(?:-script)?\s+)?([A-Za-z0-9:_-]+)/g;
function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function expandTestTarget(pattern, root, listFiles = null) {
  if (!pattern.includes('*')) return [pattern];
  if ((pattern.match(/\*/g) || []).length !== 1) throw new Error('NPM_TEST_PLAN_GLOB_UNSUPPORTED:' + pattern);
  const dir = path.dirname(pattern);
  const basename = path.basename(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '.*');
  const matcher = new RegExp('^' + basename + '$');
  const absoluteDir = path.resolve(root, dir);
  if (!absoluteDir.startsWith(path.resolve(root) + path.sep) || (!listFiles && !fs.existsSync(absoluteDir))) {
    throw new Error('NPM_TEST_PLAN_GLOB_DIRECTORY_MISSING:' + pattern);
  }
  const names = listFiles ? listFiles(dir) : fs.readdirSync(absoluteDir, { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => entry.name);
  return names.filter(name => matcher.test(name)).map(name => `${dir}/${name}`);
}

function buildNpmTestPlan({ scripts, root, rootScript = 'test', readFile = null, listFiles = null }) {
  if (!scripts || typeof scripts !== 'object' || typeof scripts[rootScript] !== 'string') {
    throw new Error('NPM_TEST_PLAN_ROOT_SCRIPT_MISSING');
  }
  const invocations = [];
  const testFiles = new Set();
  const active = [];

  function expand(name, parent = null) {
    if (active.includes(name)) throw new Error('NPM_TEST_PLAN_CYCLE:' + [...active, name].join('->'));
    if (typeof scripts[name] !== 'string') throw new Error('NPM_TEST_PLAN_SCRIPT_MISSING:' + name);
    active.push(name);
    const lifecycle = [];
    if (typeof scripts['pre' + name] === 'string') lifecycle.push('pre' + name);
    lifecycle.push(name);
    if (typeof scripts['post' + name] === 'string') lifecycle.push('post' + name);

    for (const scriptName of lifecycle) {
      const command = scripts[scriptName];
      const entry = { name: scriptName, parent, commandSha256: sha256(Buffer.from(command, 'utf8')) };
      invocations.push(entry);
      for (const file of command.matchAll(/[A-Za-z0-9_.\-/*]+\.js/g)) {
        if (file[0].startsWith('tests/')) for (const expanded of expandTestTarget(file[0], root, listFiles)) testFiles.add(expanded);
      }

      NPM_REF.lastIndex = 0;
      const refs = [...command.matchAll(NPM_REF)];
      const npmTokens = [...command.matchAll(/\bnpm(?:\.cmd)?\b/g)];
      if (npmTokens.length !== refs.length) throw new Error('NPM_TEST_PLAN_UNSUPPORTED_NPM_COMMAND:' + scriptName);
      for (const ref of refs) {
        const target = ref[1] === 'test' ? 'test' : ref[1];
        if (target === scriptName && active.includes(target)) throw new Error('NPM_TEST_PLAN_CYCLE:' + [...active, target].join('->'));
        expand(target, scriptName);
      }
    }
    active.pop();
  }

  expand(rootScript);
  const files = [...testFiles].sort().map(file => {
    const absolute = path.resolve(root, file);
    if (!absolute.startsWith(path.resolve(root) + path.sep) || (!readFile && (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()))) {
      throw new Error('NPM_TEST_PLAN_TEST_FILE_MISSING:' + file);
    }
    const bytes = readFile ? readFile(file) : fs.readFileSync(absolute);
    if (!bytes) throw new Error('NPM_TEST_PLAN_TEST_FILE_MISSING:' + file);
    return { path: file, sha256: sha256(bytes) };
  });
  const body = { schema: 'sm189.npm-test-plan.v1', rootScript, invocations, files };
  return { ...body, integrity: sha256(Buffer.from(JSON.stringify(body), 'utf8')) };
}

function verifyNpmTestPlan(plan, expected) {
  if (!plan || plan.schema !== 'sm189.npm-test-plan.v1' || !Array.isArray(plan.invocations) || !Array.isArray(plan.files)) return false;
  const { integrity, ...body } = plan;
  if (sha256(Buffer.from(JSON.stringify(body), 'utf8')) !== integrity) return false;
  return !expected || JSON.stringify(plan) === JSON.stringify(expected);
}

module.exports = { buildNpmTestPlan, verifyNpmTestPlan, sha256 };
