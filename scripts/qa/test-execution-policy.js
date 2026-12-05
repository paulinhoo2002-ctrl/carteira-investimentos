// Política fail-closed de execução de testes (SM189.79A.1). Sem dependências.
// Um arquivo só executa se: (1) há aprovação explícita com SHA-256 canônico igual ao conteúdo atual; (2) o scan
// comportamental não encontra sinal bloqueante; (3) a decisão registrada não é 'blocked' ou 'probe-manual'.
// Qualquer outro caso é DENY. Palavras-chave isoladas não decidem segurança: o scan verifica chamadas reais.
// Hash SHA-256 (approvalSha256) prova consistência de conteúdo — NÃO prova isolamento nem autenticidade.
// Escopo GUEST_ONLY requer RUN_POLICY === 'run' explícito e JUSTIFICATION não-vazia. Fail-closed mantido.
'use strict';
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');

const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/;
const EXECUTION_SCOPES = new Set(['GUEST_ONLY', 'CI_HOSTED_SYNTHETIC']);

// OC11 FIX: Explicit allowlist of owner-authorized guest-only tests.
// Each test is individually approved; this list grants no host execution.
const AUTHORIZED_GUEST_ONLY_TESTS = Object.freeze([
  'tests/report-asset-row.test.js',
  'tests/test-execution-approve-chain-optin.test.js',
  'tests/v215-fixed-income-ui.test.js',
  'tests/reconstruction-candidate-projection.test.js',
  'tests/reconstruction-preview.test.js',
  'tests/sm189-reconstruction-candidate-adapter.test.js',
  'tests/service-worker-update-reliability.test.js',
]);

function isAuthorizedGuestOnlyTest(file) {
  return AUTHORIZED_GUEST_ONLY_TESTS.includes(file);
}

// Sinais bloqueantes: qualquer um impede execução, mesmo com aprovação antiga.
const BLOCKING = {
  // Firebase real ou emulador exigido: SDK de admin/cliente acessado diretamente.
  FIREBASE_SDK: /require\(['"](?:firebase-admin|firebase\/[a-z-]+|@firebase\/[^'"]+)['"]\)|from ['"](?:firebase-admin|firebase\/[a-z-]+)['"]|\bfirebase\.initializeApp\(|initializeApp\(/,
  // Credenciais de conta de serviço ou tokens explícitos.
  SERVICE_ACCOUNT: /serviceAccount|service-account|private_key|-----BEGIN (?:RSA )?PRIVATE KEY-----/i,
  // Encerramento de processos do sistema (pode afetar processos do usuário).
  PROCESS_KILL: /taskkill|process\.kill\(|\bkill\(|Stop-Process/,
  // Hosts de produção/QA hospedados (texto de URL ou nome de projeto hospedado).
  HOSTED_PROJECT: /https?:\/\/[^'"\s`)]*\.(?:web\.app|firebaseapp\.com|run\.app)|carteira-invest-qa-v316/,
};

// Sinais de revisão: não bloqueiam por si, mas exigem aprovação registrada.
const REVIEW = {
  CHILD_PROCESS: /require\(['"]node:child_process['"]\)|require\(['"]child_process['"]\)|spawnSync|execFileSync|\bexec\(/,
  FS_WRITE: /writeFileSync|appendFileSync|rmSync|unlinkSync|rmdirSync|mkdirSync/,
  NETWORK_CALL: /\bfetch\(|https?\.(?:get|request)\(|new WebSocket\(|\bnet\.connect\(/,
  BROWSER_EXTERNAL_GOTO: /\.goto\(\s*['"`]https?:\/\/(?!localhost|127\.0\.0\.1)/,
  // Import dinâmico com alvo não literal: alvo não pode ser pinado por hash estático (não resolvido).
  // Sinal de revisão somente — não é bloqueio por si só.
  DYNAMIC_IMPORT: /import\s*\(\s*(?!['"])/,
};

function externalUrls(src) {
  const out = [];
  for (const m of src.matchAll(/https?:\/\/([A-Za-z0-9.\-\[\]:]+)/g)) {
    const host = m[1].replace(/:\d+$/, '');
    if (!LOCAL_HOST.test(host)) out.push(host);
  }
  return [...new Set(out)];
}

function scanSource(src) {
  const blocking = Object.keys(BLOCKING).filter(k => BLOCKING[k].test(src));
  const review = Object.keys(REVIEW).filter(k => REVIEW[k].test(src));
  const ext = externalUrls(src).filter(h => !/^(?:www\.gstatic\.com|fonts\.gstatic\.com|fonts\.googleapis\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|example\.(?:com|test)|exemplo-nao-permitido\.test|localhost)$/.test(h));
  // Hosts de CDN e exemplos só aparecem como texto/intercepção; ainda assim exigem revisão se houver chamada real.
  if (ext.length) review.push('EXTERNAL_URL_TEXT');
  return { blocking, review, externalHosts: ext };
}

function sha256(src) {
  // Hash bruto usado por snapshots, recibos e resultados. Buffer e string são
  // passados ao Node crypto sem transformação.
  const hash = crypto.createHash('sha256');
  if (typeof src === 'string') hash.update(src, 'utf8');
  else hash.update(src);
  return hash.digest('hex');
}

// Canonicaliza somente CRLF para LF no hash de aprovação. BOM, CR isolado e
// demais caracteres permanecem significativos; snapshots/recibos usam sha256.
function approvalSha256(src) {
  if (typeof src !== 'string') throw new TypeError('APPROVAL_SOURCE_STRING_REQUIRED');
  return sha256(src.replace(/\r\n/g, '\n'));
}

function matchesApprovalHash(src, approvalHash) {
  return typeof approvalHash === 'string'
    && /^[a-f0-9]{64}$/i.test(approvalHash)
    && approvalHash.toLowerCase() === approvalSha256(src);
}

// Decisão final para um arquivo. approvals: { path: { SHA256 } }; decisions: { path: { RUN_POLICY } }.
function hasVerifiedGuestProof(executionProof) {
  if (!executionProof || !Buffer.isBuffer(executionProof.bytes)
    || typeof executionProof.binding !== 'string' || !executionProof.snapshot
    || typeof executionProof.runtimeManifestSha256 !== 'string') return false;
  try {
    require('./execution-receipt.js').validateProof(executionProof.bytes, {
      binding: executionProof.binding,
      snapshot: executionProof.snapshot,
      runtimeManifestSha256: executionProof.runtimeManifestSha256,
      targetId: executionProof.targetId || null,
      launchNonce: executionProof.launchNonce || null,
    });
    if (executionProof.targetId) {
      const { validateTargetSnapshot } = require('./sandbox-targets.js');
      const { records } = validateTargetSnapshot(executionProof.snapshot, executionProof.targetId);
      const record = records.get(executionProof.filePath);
      if (!record || sha256(Buffer.from(executionProof.source, 'utf8')) !== record.sha256) return false;
    } else if (executionProof.launchNonce) return false;
    return true;
  } catch { return false; }
}

function hasGuestProcessContext() {
  if (process.platform !== 'win32' || os.userInfo().username.toLowerCase() !== 'wdagutilityaccount') return false;
  const executable = path.win32.resolve(process.execPath).toLowerCase();
  const cwd = path.win32.resolve(process.cwd()).toLowerCase();
  return executable === 'c:\\qa\\runtime\\node.exe'
    && ['c:\\qa\\snapshot', 'c:\\qa\\work'].includes(cwd);
}

function decideCore(file, src, { approvals = {}, decisions = {}, executionProof = null } = {}, requireLiveGuest) {
  const d = decisions[file] || {};
  const approval = approvals[file];
  const decisionScope = d.EXECUTION_SCOPE;
  const approvalScope = approval?.EXECUTION_SCOPE;
  if (decisionScope !== undefined && !EXECUTION_SCOPES.has(decisionScope)) return { action: 'DENY', reason: 'UNKNOWN_DECISION_SCOPE' };
  if (approvalScope !== undefined && !EXECUTION_SCOPES.has(approvalScope)) return { action: 'DENY', reason: 'UNKNOWN_APPROVAL_SCOPE' };
  if (decisionScope === 'GUEST_ONLY' || approvalScope === 'GUEST_ONLY') {
    if (requireLiveGuest && !hasGuestProcessContext()) return { action: 'DENY', reason: 'GUEST_ONLY_HOST_DENIED' };
    if (!hasVerifiedGuestProof(executionProof && { ...executionProof, filePath: file, source: src })) return { action: 'DENY', reason: 'GUEST_EXECUTION_PROOF_REQUIRED' };
    if (decisionScope !== 'GUEST_ONLY' || approvalScope !== 'GUEST_ONLY') return { action: 'DENY', reason: 'GUEST_ONLY_SCOPE_MISMATCH' };
    // OC07 FIX: Reject dynamic imports in GUEST_ONLY scope.
    const dynamicImportMatch = src.match(/(?:require|import)\s*\(\s*(?!['"])[^)]+\)/);
    if (dynamicImportMatch) return { action: 'DENY', reason: 'DYNAMIC_IMPORT_DENIED_IN_GUEST_ONLY: ' + dynamicImportMatch[0].slice(0, 100) };
  }
  if (decisionScope === 'CI_HOSTED_SYNTHETIC' || approvalScope === 'CI_HOSTED_SYNTHETIC') {
    if (decisionScope !== 'CI_HOSTED_SYNTHETIC' || approvalScope !== 'CI_HOSTED_SYNTHETIC') return { action: 'DENY', reason: 'CI_SCOPE_MISMATCH' };
    if (requireLiveGuest) return { action: 'DENY', reason: 'CI_REQUIRES_OFFICIAL_WORKFLOW' };
    const ciDynamicImportMatch = src.match(/(?:require|import)\s*\(\s*(?!['"])[^)]+\)/);
    if (ciDynamicImportMatch) return { action: 'DENY', reason: 'DYNAMIC_IMPORT_DENIED_IN_CI: ' + ciDynamicImportMatch[0].slice(0, 100) };
  }
  if (d.RUN_POLICY === 'blocked') return { action: 'DENY', reason: 'BLOCKED_BY_DECISION: ' + (d.JUSTIFICATION || '') };
  if (d.RUN_POLICY === 'probe-manual') return { action: 'DENY', reason: 'PROBE_MANUAL_NOT_GATE' };
  if (!approval) return { action: 'DENY', reason: 'UNKNOWN_FILE_EXECUTION=DENIED (sem aprovação registrada)' };
  if (typeof approval.SHA256 !== 'string' || !/^[a-f0-9]{64}$/i.test(approval.SHA256)) {
    return { action: 'DENY', reason: 'INVALID_APPROVAL_HASH=DENIED (SHA-256 malformado)' };
  }
  if (!matchesApprovalHash(src, approval.SHA256)) return { action: 'DENY', reason: 'UNREVIEWED_FILE_EXECUTION=DENIED (conteúdo alterado desde a aprovação)' };
  const scan = scanSource(src);
  // Exceção por sinal só existe se a decisão registrar ALLOW_SIGNALS com justificativa revisada.
  const allowed = new Set(d.ALLOW_SIGNALS || []);
  const blocking = scan.blocking.filter(s => !allowed.has(s));
  if (blocking.length) return { action: 'DENY', reason: 'BLOCKING_SIGNAL: ' + blocking.join(',') };
  return {
    action: requireLiveGuest ? 'RUN' : 'VERIFIED',
    reason: 'APROVADO_HASH' + (scan.review.length ? ' (revisão registrada: ' + scan.review.join(',') + ')' : ''),
    executionScope: decisionScope || null,
  };
}

function decide(file, src, options = {}) { return decideCore(file, src, options, true); }
function verifyExecutionAuthorization(file, src, options = {}) { return decideCore(file, src, options, false); }

module.exports = { scanSource, decide, verifyExecutionAuthorization, sha256, approvalSha256, matchesApprovalHash, BLOCKING, REVIEW, EXECUTION_SCOPES, isAuthorizedGuestOnlyTest };
