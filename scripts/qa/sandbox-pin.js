'use strict';
// Pin externo de revisão do executor isolado (SM189.79A.3 — Supermissão 19).
// O manifesto não é autoridade de confiança: o vínculo é calculado sobre os BYTES do manifesto, o HEAD,
// a política de execução, o sanitizador, o bootstrap do guest e o manifesto do runtime. O pin fica FORA do
// snapshot e do repositório, e só é gravado por ato explícito (--confirm com o vínculo exato calculado).
// Nunca é regenerado automaticamente: divergência é FAIL e exige nova revisão humana.
// O vínculo (binding) é hash SHA-256 de consistência de bytes — NÃO prova isolamento nem autenticidade do guest.
// Autenticidade requer atestação externa (launcher/OS/TPM) fora do escopo deste módulo. Fail-closed mantido.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_PIN_PATH = 'C:/Projetos/_mission-logs/sm189-79a3/reports/SANDBOX-PIN.json';
const BINDING_FILES = [
  'scripts/qa/sandbox-launch.js',
  'scripts/qa/sandbox-launch-core.js',
  'scripts/qa/sandbox-pin.js',
  'package.json',
  'package-lock.json',
  'scripts/qa/sandbox-runtime.js',
  'scripts/qa/snapshot-sanitizer.js',
  'scripts/qa/secure-file.js',
  'scripts/qa/test-inventory.js',
  'scripts/qa/npm-test-plan.js',
  'scripts/qa/npm-test-dispatch.js',
  'scripts/qa/official-test-gate.js',
  'scripts/qa/test-inventory-decisions.json',
  'scripts/qa/test-inventory-run.js',
  'scripts/qa/complementary-chain.json',
  'scripts/qa/test-execution-policy.js',
  'scripts/qa/test-runner-policy.js',
  'scripts/qa/test-execution-approve.js',
  'scripts/qa/test-execution-approval-core.js',
  'scripts/qa/test-execution-approvals.json',
  'scripts/qa/sandbox-guest-bootstrap.js',
  'scripts/qa/sandbox-targets.js',
  'scripts/qa/execution-receipt.js',
  'scripts/qa/verify-execution-receipt.js',
];

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

// Lê bytes exatos de um arquivo relativo à raiz, recusando links simbólicos e junções.
function readExact(root, rel) {
  const abs = path.resolve(root, rel);
  const stat = fs.lstatSync(abs);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`ARQUIVO_INVALIDO_PARA_PIN: ${rel}`);
  return fs.readFileSync(abs);
}

// Vínculo: hash dos bytes do manifesto + HEAD + branch + hashes de cada arquivo de política + runtime + snapshot.
function computeBinding({ root = ROOT, manifestPath, head, branch, snapshotIntegrity = null, runtimeManifestPath = null }) {
  if (!/^[a-f0-9]{40}$/.test(head || '')) throw new Error('HEAD_INVALIDO_PARA_PIN');
  if (typeof branch !== 'string' || !branch.trim()) throw new Error('BRANCH_INVALIDA_PARA_PIN');
  const manifestBytes = fs.readFileSync(manifestPath);
  const files = {};
  for (const rel of BINDING_FILES) files[rel] = sha256(readExact(root, rel));
  const runtime = runtimeManifestPath ? sha256(fs.readFileSync(runtimeManifestPath)) : null;
  const material = { manifestSha256: sha256(manifestBytes), head, branch, files, runtimeManifestSha256: runtime, snapshotIntegrity };
  return { ...material, binding: recomputeBinding(material) };
}

// O vínculo é sempre recalculado a partir do conteúdo, nunca confiado a um campo recebido.
function recomputeBinding(obj) {
  const material = { manifestSha256: obj.manifestSha256, head: obj.head, branch: obj.branch, files: obj.files, runtimeManifestSha256: obj.runtimeManifestSha256 ?? null, snapshotIntegrity: obj.snapshotIntegrity ?? null };
  return sha256(Buffer.from(canonical(material), 'utf8'));
}

// Verifica um pin existente contra o vínculo recalculado. Retorna lista de motivos (vazia = PASS).
function verifyPin(pin, current) {
  const reasons = [];
  if (!pin || typeof pin !== 'object') return ['PIN_AUSENTE_OU_INVALIDO'];
  if (recomputeBinding(current) !== current.binding) reasons.push('VINCULO_INCONSISTENTE_COM_CONTEUDO');
  if (recomputeBinding(pin) !== pin.binding) reasons.push('PIN_INCONSISTENTE_COM_CONTEUDO');
  if (pin.binding !== current.binding || reasons.length) {
    if (pin.manifestSha256 !== current.manifestSha256) reasons.push('MANIFESTO_DIVERGE_DO_PIN');
    if (pin.head !== current.head) reasons.push('HEAD_DIVERGE_DO_PIN');
    if (pin.branch !== current.branch) reasons.push('BRANCH_DIVERGE_DO_PIN');
    for (const rel of BINDING_FILES) {
      if ((pin.files || {})[rel] !== current.files[rel]) reasons.push(`ARQUIVO_DIVERGE_DO_PIN:${rel}`);
    }
    if (pin.runtimeManifestSha256 !== current.runtimeManifestSha256) reasons.push('RUNTIME_DIVERGE_DO_PIN');
    if (pin.snapshotIntegrity !== current.snapshotIntegrity) reasons.push('SNAPSHOT_DIVERGE_DO_PIN');
    if (!reasons.length) reasons.push('VINCULO_DIVERGE_DO_PIN');
  }
  return reasons;
}

function readPin(pinPath = DEFAULT_PIN_PATH) {
  if (!fs.existsSync(pinPath)) return null;
  return JSON.parse(fs.readFileSync(pinPath, 'utf8'));
}

// Grava o pin somente com confirmação explícita do vínculo exato, e nunca sobrescreve um pin existente.
function writePin({ pinPath = DEFAULT_PIN_PATH, current, confirm, reviewer, justification }) {
  if (confirm !== current.binding) throw new Error('CONFIRMACAO_DE_VINCULO_NAO_CONFERE');
  if (!reviewer || !justification) throw new Error('REVISOR_E_JUSTIFICATIVA_OBRIGATORIOS');
  if (fs.existsSync(pinPath)) throw new Error('PIN_EXISTENTE_PRESERVADO');
  fs.mkdirSync(path.dirname(pinPath), { recursive: true });
  const body = JSON.stringify({ ...current, reviewer, justification, pinnedAt: new Date().toISOString() }, null, 2) + '\n';
  const fd = fs.openSync(pinPath, 'wx', 0o600);
  try { fs.writeSync(fd, body); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  return pinPath;
}

module.exports = { BINDING_FILES, DEFAULT_PIN_PATH, computeBinding, recomputeBinding, verifyPin, readPin, writePin, canonical, sha256 };
