'use strict';

// Exact files reachable through npm test, including nested scripts and lifecycle hooks.
const path = require('node:path');
const { buildNpmTestPlan } = require('./npm-test-plan.js');
const ROOT = path.resolve(__dirname, '..', '..');
const pkg = JSON.parse(require('node:fs').readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const NPM_TEST_PLAN = buildNpmTestPlan({ scripts: pkg.scripts, root: ROOT });
const PROTECTED_TEST_PATHS = Object.freeze(NPM_TEST_PLAN.files.map(file => file.path));

module.exports = { PROTECTED_TEST_PATHS, NPM_TEST_PLAN };
