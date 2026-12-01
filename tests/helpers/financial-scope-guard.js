'use strict';
// SM189.77E: guard de escopo financeiro. Função pura + coletor git.
// Protege: (1) arquivos financeiros protegidos (zero diff); (2) escopo de arquivos de produto;
// (3) linhas financeiras novas/removidas em index.html contra uma lista aprovada; (4) motores puros
// fixados por hash; (5) perda de asserções em testes sem justificativa.
// Coleta o working tree inteiro (commits + staged + unstaged + não rastreados) contra origin/main.
// origin/main é baseline apenas de ESCOPO DE ARQUIVOS. Não é baseline financeiro: o conteúdo financeiro
// aceito é o conjunto aprovado em tests/fixtures/financial-scope-approvals.json.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCOPE_BASELINE = 'origin/main';
const PROTECTED_FILES = ['finance-core.js', 'persistence-core.js', 'sw.js', 'manifest.json', 'firestore.rules'];
const PROTECTED_PREFIXES = ['modern/src/'];
const FINANCIAL_LINE = new RegExp("\\b(?:tC|tI|tG|tGP|avg_price|avg_exact|realizedTotal|totalCost|unrealized|realized|reconciliationBaseline|totalPct|rentPct|cx\\(|FinanceCore|qty|marketValue|marketValueKnown|totalCurrent|valuationComplete|valuationStatus|tIEvaluated|unvaluedCount|marketUnknownCount|referenceValue|resultadoAcumulado|allocationActualByType|assetMarketValueKnown)\\b");

// SM189.77M: contratos de persistência (gravação, quarentena, beforeunload, harness, sincronização). Mesmo modelo de pin.
const PERSISTENCE_LINE = new RegExp("\\b(?:localStorage|setItem|getItem|removeItem|beforeunload|persistenceFailure|_financialWriteQuarantined|writeStoredStateChecked|serializeStateChecked|serializeStoredState|parseStoredState|isLocalTestStorageHarness|localStorageKeyForState|localTestHarnessHasSavedState|saveSyncStatus|saveFailureKind|RECOVERABLE_SAVE_FAILURES|pendingCloudSave|queueCloudSave|restoreFinancialImportState|persistFinancialImportState|PROTECTED_[A-Za-z_]+|STORAGE_WRITE|SERIALIZATION|CLOUD_SYNC_[A-Z_]+|LOCAL_SAVE_[A-Z_]+)\\b|\\bsave\\(|function load\\(");

function sha256(text) { return crypto.createHash('sha256').update(text).digest('hex'); }
function normalizeLine(text) { return String(text).trim().replace(/\s+/g, ' '); }
function isProtected(file) {
  return PROTECTED_FILES.includes(file) || PROTECTED_PREFIXES.some(prefix => file.startsWith(prefix));
}
function isOutOfProductScope(file) { return file.startsWith('tests/') || file.startsWith('docs/'); }

// Função pura. Entrada:
// { changed:[{path,status,untracked}], lines:{path:{added[],removed[]}}, fileHashes:{path:sha},
//   assertDelta:{path:netLiquido}, approval:{allowedFiles, approvedFinancialLines[{file,text}],
//   approvedEngineHashes, approvedAssertionLoss} }
function evaluateScope(input) {
  const violations = [];
  const add = (code, file, message) => violations.push({ code, file, message });
  const { approval } = input;
  const allowed = approval.allowedFiles;
  const approvedLines = new Set(approval.approvedFinancialLines.map(item => `${item.file}\u0000${normalizeLine(item.text)}`));
  const approvedAssertionLoss = approval.approvedAssertionLoss || {};
  const approvedRemovals = new Set((approval.approvedFinancialRemovals || []).map(item => `${item.file}\u0000${normalizeLine(item.text)}`));

  for (const entry of input.changed) {
    const file = entry.path;
    if (isProtected(file)) {
      // Exceção estreita: somente diff exato aprovado por hash (conteúdo atual e diff contra a base). Não é liberação genérica.
      const exact = (approval.approvedProtectedChanges || {})[file];
      if (exact && input.fileHashes && input.protectedDiffs
        && input.fileHashes[file] === exact.sha256 && input.protectedDiffs[file] === exact.diffSha256) continue;
      add('PROTECTED_FILE_CHANGED', file, `${file} é arquivo financeiro protegido e não pode mudar nesta trilha (zero diff exigido).`);
      continue;
    }
    if (isOutOfProductScope(file)) continue;
    if (!allowed[file]) {
      add('UNAUTHORIZED_PRODUCT_FILE', file, `${file} está fora do escopo autorizado. Para incluir, documente a finalidade em tests/fixtures/financial-scope-approvals.json com aprovação do owner.`);
      continue;
    }
    if (entry.status === 'D') add('PRODUCT_FILE_DELETED', file, `${file} foi removido; exige aprovação explícita do owner.`);
  }

  for (const [file, scope] of Object.entries(allowed)) {
    if (!scope.engineHash) continue;
    const current = input.fileHashes[file];
    if (current === undefined) continue;
    if (current !== approval.approvedEngineHashes[file]) {
      add('ENGINE_HASH_MISMATCH', file, `${file} (motor financeiro fixado por hash) mudou desde a aprovação. Reaprove o hash somente após revisão financeira do owner.`);
    }
  }

  for (const [file, delta] of Object.entries(input.lines)) {
    const scope = allowed[file];
    if (!scope || scope.engineHash || scope.financialLines === false) continue;
    for (const text of delta.added) {
      if (!FINANCIAL_LINE.test(text) && !PERSISTENCE_LINE.test(text)) continue;
      if (approvedLines.has(`${file}\u0000${normalizeLine(text)}`)) continue;
      add('UNAPPROVED_FINANCIAL_LINE', file, `Linha financeira nova sem aprovação em ${file}: "${normalizeLine(text).slice(0, 140)}"`);
    }
    for (const text of delta.removed) {
      if (!FINANCIAL_LINE.test(text) && !PERSISTENCE_LINE.test(text)) continue;
      if (approvedRemovals.has(`${file}\u0000${normalizeLine(text)}`)) continue;
      add('UNAPPROVED_FINANCIAL_REMOVAL', file, `Linha financeira removida sem aprovação em ${file}: "${normalizeLine(text).slice(0, 140)}"`);
    }
  }

  for (const [file, net] of Object.entries(input.assertDelta || {})) {
    if (net < 0 && approvedAssertionLoss[file] === undefined) {
      add('UNAPPROVED_ASSERTION_LOSS', file, `${file} perdeu ${-net} asserção(ões) líquidas sem justificativa aprovada.`);
    }
  }
  return violations;
}

function git(repo, args) {
  const r = spawnSync('git', ['--no-optional-locks', ...args], { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} falhou: ${r.stderr}`);
  return r.stdout;
}

function changedLinesOf(repo, file) {
  const delta = { added: [], removed: [] };
  for (const line of git(repo, ['diff', '-U0', SCOPE_BASELINE, '--', file]).split(/\r?\n/)) {
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('+')) delta.added.push(line.slice(1));
    else if (line.startsWith('-')) delta.removed.push(line.slice(1));
  }
  return delta;
}

// Coletor real: working tree inteiro contra SCOPE_BASELINE.
function collectScope(repo, approval) {
  const changed = git(repo, ['diff', '--name-status', SCOPE_BASELINE]).split('\n').filter(Boolean).map(line => {
    const parts = line.split('\t');
    return { path: parts[parts.length - 1].replace(/\\/g, '/'), status: parts[0][0], untracked: false };
  });
  for (const file of git(repo, ['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean)) {
    changed.push({ path: file.replace(/\\/g, '/'), status: 'A', untracked: true });
  }
  const lines = {};
  for (const entry of changed) {
    if (isOutOfProductScope(entry.path) || !approval.allowedFiles[entry.path]) continue;
    lines[entry.path] = entry.untracked
      ? { added: fs.readFileSync(path.join(repo, entry.path), 'utf8').split(/\r?\n/), removed: [] }
      : changedLinesOf(repo, entry.path);
  }
  const fileHashes = {};
  for (const file of Object.keys(approval.allowedFiles)) {
    const full = path.join(repo, file);
    if (fs.existsSync(full)) fileHashes[file] = sha256(fs.readFileSync(full));
  }
  const assertDelta = {};
  for (const entry of changed.filter(e => e.path.startsWith('tests/') && e.path.endsWith('.js'))) {
    if (entry.untracked) continue;
    const diff = git(repo, ['diff', '-U0', SCOPE_BASELINE, '--', entry.path]).split(/\r?\n/);
    const added = diff.filter(l => l.startsWith('+') && !l.startsWith('+++') && /assert/.test(l)).length;
    const removed = diff.filter(l => l.startsWith('-') && !l.startsWith('---') && /assert/.test(l)).length;
    if (added !== removed) assertDelta[entry.path] = added - removed;
  }
  const protectedChanged = changed.filter(e => isProtected(e.path)).map(e => e.path);
  // Hashes do conteúdo atual e do diff contra a base, somente para arquivos protegidos alterados.
  const protectedFileHashes = {};
  const protectedDiffs = {};
  for (const file of protectedChanged) {
    const full = path.join(repo, file);
    if (fs.existsSync(full)) protectedFileHashes[file] = sha256(fs.readFileSync(full));
    protectedDiffs[file] = sha256(git(repo, ['diff', '--no-color', SCOPE_BASELINE, '--', file]));
  }
  return { changed, lines, fileHashes: { ...fileHashes, ...protectedFileHashes }, assertDelta, protectedChanged, protectedDiffs };
}

function runGuard(repo, approval) {
  const scope = collectScope(repo, approval);
  const violations = evaluateScope({ changed: scope.changed, lines: scope.lines, fileHashes: scope.fileHashes, protectedDiffs: scope.protectedDiffs, approval, assertDelta: scope.assertDelta });
  return { ...scope, violations };
}

module.exports = { evaluateScope, collectScope, runGuard, normalizeLine, sha256, FINANCIAL_LINE, PERSISTENCE_LINE, PROTECTED_FILES, SCOPE_BASELINE };
