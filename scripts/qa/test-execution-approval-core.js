'use strict';

const path = require('node:path');
const { scanSource, sha256, approvalSha256 } = require('./test-execution-policy.js');

const ROOT = path.resolve(__dirname, '..', '..');

function parseArgs(args) {
  let mode = 'check';
  let forceRenew = false;
  let includeTestChain = false;
  const approvePaths = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--check') {
      if (mode === 'write') throw new Error('MODE_CONFLICT');
      mode = 'check';
    } else if (arg === '--write') {
      if (mode === 'check-explicit') throw new Error('MODE_CONFLICT');
      mode = 'write';
    } else if (arg === '--force-renew') {
      forceRenew = true;
    } else if (arg === '--include-test-chain') {
      includeTestChain = true;
    } else if (arg === '--approve') {
      const file = args[++i];
      if (!file) throw new Error('APPROVE_PATH_REQUIRED');
      const segments = file.split('/');
      const allowedRoot = file.startsWith('tests/') || file.startsWith('scripts/qa/') || file.startsWith('modern/src/');
      const allowedExt = file.startsWith('modern/src/') ? /\.(ts|mjs|js)$/.test(file) : file.endsWith('.js');
      if (!allowedRoot || !allowedExt || file.includes('\\') || file.includes('\0') || segments.some(segment => !segment || segment === '.' || segment === '..' || segment.includes(':'))) {
        throw new Error('APPROVE_PATH_INVALID');
      }
      approvePaths.push(file);
    } else {
      throw new Error('ARGUMENT_UNKNOWN: ' + arg);
    }
  }
  if (args.includes('--check') && args.includes('--write')) throw new Error('MODE_CONFLICT');
  if (forceRenew && mode !== 'write') throw new Error('FORCE_RENEW_REQUIRES_WRITE');
  if (new Set(approvePaths).size !== approvePaths.length) throw new Error('APPROVE_PATH_DUPLICATE');
  if (includeTestChain && mode !== 'write') throw new Error('CHAIN_APPROVAL_REQUIRES_WRITE');
  if (includeTestChain && approvePaths.length !== 1) throw new Error('CHAIN_APPROVAL_SINGLE_FILE_REQUIRED');
  if (mode === 'write' && approvePaths.length === 0) throw new Error('EXPLICIT_APPROVAL_REQUIRED');
  return { mode, forceRenew, includeTestChain, approvePaths };
}

function parseStrictJSON(text, label = 'JSON') {
  if (typeof text !== 'string') throw new TypeError('JSON_SOURCE_STRING_REQUIRED');
  let offset = 0;
  const invalid = () => { throw new Error('INVALID_' + label.toUpperCase() + '_JSON'); };
  const whitespace = () => { while (/[\t\n\r ]/.test(text[offset] || '')) offset += 1; };
  const string = () => {
    const start = offset++;
    while (offset < text.length) {
      const ch = text[offset++];
      if (ch === '\\') { offset += 1; continue; }
      if (ch === '"') return JSON.parse(text.slice(start, offset));
    }
    return invalid();
  };
  const value = (depth = 0) => {
    if (depth > 256) throw new Error('JSON_NESTING_LIMIT_EXCEEDED');
    whitespace();
    const ch = text[offset];
    if (ch === '"') { string(); return; }
    if (ch === '{') {
      offset += 1;
      whitespace();
      if (text[offset] === '}') { offset += 1; return; }
      const keys = new Set();
      while (offset < text.length) {
        whitespace();
        if (text[offset] !== '"') return invalid();
        const key = string();
        if (keys.has(key)) throw new Error('DUPLICATE_KEYS_IN_' + label.toUpperCase() + ': ' + key);
        keys.add(key);
        whitespace();
        if (text[offset++] !== ':') return invalid();
        value(depth + 1);
        whitespace();
        const delimiter = text[offset++];
        if (delimiter === '}') return;
        if (delimiter !== ',') return invalid();
      }
      return invalid();
    }
    if (ch === '[') {
      offset += 1;
      whitespace();
      if (text[offset] === ']') { offset += 1; return; }
      while (offset < text.length) {
        value(depth + 1);
        whitespace();
        const delimiter = text[offset++];
        if (delimiter === ']') return;
        if (delimiter !== ',') return invalid();
      }
      return invalid();
    }
    const start = offset;
    while (offset < text.length && !/[\t\n\r ,\]}]/.test(text[offset])) offset += 1;
    if (offset === start) return invalid();
  };
  value();
  whitespace();
  if (offset !== text.length) return invalid();
  return JSON.parse(text);
}

function createApprovalPlan({ items, decisions, existing, readSource, requestedPaths, forceRenew = false, includeTestChain = false, dependencyClosures = {} }) {
  const approvals = { ...existing };
  const updated = [];
  const preserved = [];
  const denied = [];
  if (includeTestChain && requestedPaths.length !== 1) {
    return { approvals, updated, preserved, denied: [{ path: '<approval>', reason: 'CHAIN_APPROVAL_SINGLE_FILE_REQUIRED' }], canWrite: false };
  }
  const eligible = new Map(items.filter(item => (item.KIND === 'test' || item.KIND === 'helper') && (!item.EXECUTED_BY_TEST_CHAIN || includeTestChain)).map(item => [item.PATH, item]));
  // QA modules are explicit helpers only when selected and backed by a written decision.
  for (const file of requestedPaths) {
    if (file.startsWith('scripts/qa/') && file.endsWith('.js') && decisions[file]) {
      eligible.set(file, { PATH: file, KIND: 'helper', EXECUTED_BY_TEST_CHAIN: false });
    }
  }

  for (const file of requestedPaths) {
    // Fechamento transitivo de modern/src: somente arquivo declarado em DEPENDENCY_CLOSURE de um teste dono.
    // O dono precisa estar aprovado ANTES desta execução (sem autoaprovação) e com o hash vigente.
    if (file.startsWith('modern/src/')) {
      const owner = dependencyClosures[file];
      const declared = owner && owner.startsWith('tests/') && Array.isArray(decisions[owner]?.DEPENDENCY_CLOSURE) && decisions[owner].DEPENDENCY_CLOSURE.includes(file);
      if (!declared) { denied.push({ path: file, reason: 'DEPENDENCIA_NAO_DECLARADA_NO_FECHAMENTO' }); continue; }
      const ownerApproval = existing[owner];
      if (!ownerApproval || typeof ownerApproval.SHA256 !== 'string') { denied.push({ path: file, reason: 'TESTE_DONO_SEM_APROVACAO_PREVIA' }); continue; }
      let ownerSource;
      try { ownerSource = readSource({ PATH: owner }); } catch { ownerSource = null; }
      if (typeof ownerSource !== 'string' || approvalSha256(ownerSource) !== ownerApproval.SHA256) { denied.push({ path: file, reason: 'TESTE_DONO_HASH_DIVERGENTE' }); continue; }
      let depSource;
      try { depSource = readSource({ PATH: file }); } catch { depSource = null; }
      if (typeof depSource !== 'string') { denied.push({ path: file, reason: 'FONTE_NAO_LEGIVEL' }); continue; }
      const depScan = scanSource(depSource);
      if (depScan.blocking.length) { denied.push({ path: file, reason: 'SINAL_BLOQUEANTE_' + depScan.blocking.join(',') }); continue; }
      const depHash = approvalSha256(depSource);
      const depOld = existing[file];
      if (depOld?.SHA256 === depHash) { preserved.push(file); continue; }
      if (depOld && depOld.SHA256 !== depHash && !forceRenew) { denied.push({ path: file, reason: 'HASH_DIVERGENTE_REQUER_REVISAO_EXPLICITA' }); continue; }
      approvals[file] = { SHA256: depHash, REVIEW_SIGNALS: depScan.review, EXTERNAL_HOSTS: depScan.externalHosts, METHOD: 'dependencia-fechamento-transitivo', DEPENDS_ON_TEST: owner };
      updated.push(file);
      continue;
    }
    const item = eligible.get(file);
    if (!item) {
      denied.push({ path: file, reason: 'TESTE_NAO_ELEGIVEL' });
      continue;
    }
    const decision = decisions[file] || {};
    if (decision.RUN_POLICY !== 'run' || typeof decision.JUSTIFICATION !== 'string' || !decision.JUSTIFICATION.trim()) {
      denied.push({ path: file, reason: 'RUN_POLICY_E_JUSTIFICATIVA_EXPLICITAS_OBRIGATORIAS' });
      continue;
    }
    if (decision.ALLOW_SIGNALS !== undefined && (!Array.isArray(decision.ALLOW_SIGNALS) || decision.ALLOW_SIGNALS.some(signal => typeof signal !== 'string'))) {
      denied.push({ path: file, reason: 'ALLOW_SIGNALS_INVALIDOS' });
      continue;
    }
    let source;
    try { source = readSource(item); } catch { source = null; }
    if (typeof source !== 'string') {
      denied.push({ path: file, reason: 'FONTE_NAO_LEGIVEL' });
      continue;
    }
    const scan = scanSource(source);
    const allowed = new Set(decision.ALLOW_SIGNALS || []);
    const blocking = scan.blocking.filter(signal => !allowed.has(signal));
    if (blocking.length) {
      denied.push({ path: file, reason: 'SINAL_BLOQUEANTE_' + blocking.join(',') });
      continue;
    }
    const currentHash = approvalSha256(source);
    const old = existing[file];
    // Mesmo hash, mas exceção declarada na decisão ainda não gravada: atualiza só os campos de exceção (hash inalterado).
    const exceptionsDiffer = old?.EXECUTION_SCOPE !== decision.EXECUTION_SCOPE
      || (Array.isArray(decision.DYNAMIC_REASONS_APPROVED) && JSON.stringify(old?.DYNAMIC_REASONS_APPROVED) !== JSON.stringify(decision.DYNAMIC_REASONS_APPROVED))
      || (decision.PINNED_DEPENDENCIES && JSON.stringify(old?.PINNED_DEPENDENCIES) !== JSON.stringify(decision.PINNED_DEPENDENCIES));
    if (old?.SHA256 === currentHash && !exceptionsDiffer) {
      preserved.push(file);
      continue;
    }
    if (old && old.SHA256 !== currentHash && !forceRenew) {
      denied.push({ path: file, reason: 'HASH_DIVERGENTE_REQUER_REVISAO_EXPLICITA' });
      continue;
    }
    approvals[file] = {
      SHA256: currentHash,
      REVIEW_SIGNALS: scan.review,
      EXTERNAL_HOSTS: scan.externalHosts,
      METHOD: 'revisao-com-aprovacao-individual',
    };
    // Exceções declaradas na decisão de inventário (revisada por humano) são vinculadas ao mesmo hash.
    if (decision.EXECUTION_SCOPE) approvals[file].EXECUTION_SCOPE = decision.EXECUTION_SCOPE;
    if (Array.isArray(decision.DYNAMIC_REASONS_APPROVED)) approvals[file].DYNAMIC_REASONS_APPROVED = decision.DYNAMIC_REASONS_APPROVED;
    if (decision.PINNED_DEPENDENCIES && typeof decision.PINNED_DEPENDENCIES === 'object') approvals[file].PINNED_DEPENDENCIES = decision.PINNED_DEPENDENCIES;
    updated.push(file);
  }

  return { approvals, updated, preserved, denied, canWrite: requestedPaths.length > 0 && denied.length === 0 && updated.length > 0 };
  }

  // OC10 FIX: Enumerate dependencies of every owner-authorized guest-only test.
  // Returns { ok: boolean, missingScopes: string[], scopeMismatches: string[], details: object[] }
  function validateGuestOnlyTransitiveClosure({ decisions, snapshot, readSource, authorizedTests } = {}) {
    const tests = authorizedTests || [
      'tests/report-asset-row.test.js',
      'tests/test-execution-approve-chain-optin.test.js',
      'tests/v215-fixed-income-ui.test.js',
      'tests/reconstruction-candidate-projection.test.js',
      'tests/reconstruction-preview.test.js',
      'tests/sm189-reconstruction-candidate-adapter.test.js',
      'tests/service-worker-update-reliability.test.js',
    ];
    const { collectDependencies } = require('./test-runner-policy.js');
    const results = [];
    const missingScopes = [];
    const scopeMismatches = [];

    for (const testPath of tests) {
      const decision = decisions[testPath];
      if (!decision || decision.RUN_POLICY !== 'run' || decision.EXECUTION_SCOPE !== 'GUEST_ONLY') {
        results.push({ test: testPath, ok: false, reason: 'Test not authorized for GUEST_ONLY' });
        continue;
      }
      let source;
      try { source = readSource({ PATH: testPath }); } catch { source = null; }
      if (typeof source !== 'string') {
        results.push({ test: testPath, ok: false, reason: 'Source not readable' });
        continue;
      }
      const deps = collectDependencies(testPath, source, { readFile: (abs) => {
        const rel = path.relative(ROOT, abs).split(path.sep).join('/');
        const record = snapshot?.files?.[rel] || (snapshot?.dependencies || {})[rel]?.[0];
        if (record) {
          if (record.aprovado !== true || typeof record.contentBase64 !== 'string' || !/^[a-f0-9]{64}$/i.test(record.sha256 || '')) {
            throw new Error('DEPENDENCY_SNAPSHOT_RECORD_INVALID: ' + rel);
          }
          const bytes = Buffer.from(record.contentBase64, 'base64');
          if (bytes.toString('base64') !== record.contentBase64
            || (record.bytes !== undefined && bytes.length !== record.bytes)
            || sha256(bytes) !== record.sha256.toLowerCase()) throw new Error('DEPENDENCY_SNAPSHOT_HASH_INVALID: ' + rel);
          const source = bytes.toString('utf8');
          if (!Buffer.from(source, 'utf8').equals(bytes)) throw new Error('DEPENDENCY_SNAPSHOT_UTF8_INVALID: ' + rel);
          return source;
        }
        if (snapshot) throw new Error('DEPENDENCY_NOT_IN_SNAPSHOT: ' + rel);
        if (!rel || rel === '..' || rel.startsWith('../') || path.posix.isAbsolute(rel)) throw new Error('DEPENDENCY_OUTSIDE_ROOT: ' + rel);
        return readSource({ PATH: rel });
      }});

      for (const dep of deps) {
        if (dep.reason) {
          results.push({ test: testPath, dependency: dep.path, ok: false, reason: 'UNRESOLVED: ' + dep.reason });
          continue;
        }
        const depDecision = decisions[dep.path];
        if (!depDecision) {
          missingScopes.push(dep.path);
          results.push({ test: testPath, dependency: dep.path, ok: false, reason: 'MISSING_DECISION' });
          continue;
        }
        if (depDecision.EXECUTION_SCOPE !== 'GUEST_ONLY') {
          scopeMismatches.push(dep.path);
          results.push({ test: testPath, dependency: dep.path, ok: false, reason: 'SCOPE_MISMATCH: expected GUEST_ONLY, got ' + (depDecision.EXECUTION_SCOPE || 'none') });
          continue;
        }
        results.push({ test: testPath, dependency: dep.path, ok: true });
      }
    }

    return {
      ok: missingScopes.length === 0 && scopeMismatches.length === 0,
      missingScopes: [...new Set(missingScopes)],
      scopeMismatches: [...new Set(scopeMismatches)],
      details: results,
    };
  }

module.exports = { parseArgs, parseStrictJSON, createApprovalPlan, validateGuestOnlyTransitiveClosure };
