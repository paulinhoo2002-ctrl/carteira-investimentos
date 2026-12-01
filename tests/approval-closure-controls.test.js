'use strict';
// SM189.79A.3 S36: controles positivos e negativos do fechamento transitivo de modern/src.
// Usa apenas a função pura createApprovalPlan e parseArgs. Não grava aprovações nem lê o arquivo oficial.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApprovalPlan, parseArgs } = require('../scripts/qa/test-execution-approval-core.js');
const { parseExisting } = require('../scripts/qa/test-execution-approve.js');
const { readRegularFile } = require('../scripts/qa/secure-file.js');
// Vetores SHA-256 literais, calculados fora do modulo sobre o conteudo exato acima (independencia do teste).
const OWNER_SHA256 = '4b23e559f6bb302fd2d25d444990513c0724b7a59a07a38888847e8ec8e424df';
const DEP_SHA256 = '5669ffc124b83f9f0586217cf03969407ebb3e31c72273876add362578b08001';
const SHA_VERSAO_ANTIGA = '0c454ee57fb72827ff32f79d42d0f88f86d3572ca28718f85d832ed152910b59';
const SHA_OUTRO_CONTEUDO = 'c1302f29273f8a79315f8f7714783e9e149d8b3eae6eca690e26ea0375ed6aae';
const SHA_X = '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881';

const OWNER = 'tests/v262-legacy-fixed-income-diagnostics.test.js';
const DEP = 'modern/src/domain/fixedIncome/financialAsOf.ts';
const OTHER = 'modern/src/domain/fixedIncome/unlistedHelper.ts';
const OWNER_SRC = "const assert=require('node:assert/strict');\n// teste dono sintetico\n";
const DEP_SRC = 'export const asOf = (value) => value;\n';
// Amostra inerte de dado (fixture .txt, nunca executada) para o controle de sinal bloqueante.
const BLOCKED_SRC = fs.readFileSync(path.join(__dirname, 'fixtures', 'sm189-d1', 'blocked-firebase-sdk.txt'), 'utf8');

function fixture({ ownerApproved = true, ownerHashOk = true, depSource = DEP_SRC, depExisting = null, files = {} } = {}) {
  const sources = { [OWNER]: OWNER_SRC, [DEP]: depSource, [OTHER]: DEP_SRC, ...files };
  const existing = {};
  if (ownerApproved) existing[OWNER] = { SHA256: ownerHashOk ? OWNER_SHA256 : SHA_OUTRO_CONTEUDO };
  if (depExisting) existing[DEP] = depExisting;
  const decisions = {
    [OWNER]: { RUN_POLICY: 'run', JUSTIFICATION: 'teste sintetico de controle', DEPENDENCY_CLOSURE: [DEP] },
  };
  const readSource = item => (Object.prototype.hasOwnProperty.call(sources, item.PATH) ? sources[item.PATH] : null);
  const dependencyClosures = { [DEP]: OWNER };
  return { existing, decisions, readSource, dependencyClosures };
}

function plan(f, requestedPaths, extra = {}) {
  return createApprovalPlan({
    items: [{ PATH: OWNER, KIND: 'test', EXECUTED_BY_TEST_CHAIN: false }],
    decisions: f.decisions,
    existing: f.existing,
    readSource: f.readSource,
    requestedPaths,
    dependencyClosures: f.dependencyClosures,
    ...extra,
  });
}

test('positivo: dependencia declarada, teste dono aprovado com hash vigente, varredura limpa', () => {
  const f = fixture();
  const result = plan(f, [DEP]);
  assert.deepEqual(result.denied, []);
  assert.deepEqual(result.updated, [DEP]);
  assert.equal(result.approvals[DEP].METHOD, 'dependencia-fechamento-transitivo');
  assert.equal(result.approvals[DEP].DEPENDS_ON_TEST, OWNER);
  assert.equal(result.approvals[DEP].SHA256, DEP_SHA256);
});

test('negativo: arquivo modern/src fora do DEPENDENCY_CLOSURE do teste e negado', () => {
  const f = fixture();
  const result = plan(f, [OTHER]);
  assert.deepEqual(result.updated, []);
  assert.equal(result.denied[0].reason, 'DEPENDENCIA_NAO_DECLARADA_NO_FECHAMENTO');
});

test('negativo: autoaprovacao — teste dono nao aprovado antes da execucao e negado', () => {
  const f = fixture({ ownerApproved: false });
  const result = plan(f, [DEP, OWNER]);
  // O teste dono pode receber sua aprovacao normal nesta rodada; a dependencia nao pode se aprovar por ele.
  assert.deepEqual(result.updated, [OWNER]);
  assert.equal(result.denied.find(d => d.path === DEP).reason, 'TESTE_DONO_SEM_APROVACAO_PREVIA');
});

test('negativo: teste dono com hash divergente bloqueia a dependencia', () => {
  const f = fixture({ ownerHashOk: false });
  const result = plan(f, [DEP]);
  assert.deepEqual(result.updated, []);
  assert.equal(result.denied[0].reason, 'TESTE_DONO_HASH_DIVERGENTE');
});

test('negativo: hash divergente da propria dependencia exige renovacao explicita', () => {
  const f = fixture({ depExisting: { SHA256: SHA_VERSAO_ANTIGA } });
  const refused = plan(f, [DEP]);
  assert.equal(refused.denied[0].reason, 'HASH_DIVERGENTE_REQUER_REVISAO_EXPLICITA');
  const renewed = plan(f, [DEP], { forceRenew: true });
  assert.deepEqual(renewed.updated, [DEP]);
});

test('negativo: sinal bloqueante na dependencia (firebase-admin) e negado', () => {
  const f = fixture({ depSource: BLOCKED_SRC });
  const result = plan(f, [DEP]);
  assert.deepEqual(result.updated, []);
  assert.match(result.denied[0].reason, /^SINAL_BLOQUEANTE_/);
});

test('negativo: fonte ilegivel (ausente) e negada', () => {
  const f = fixture({ files: { [DEP]: null } });
  const result = plan(f, [DEP]);
  assert.deepEqual(result.updated, []);
  assert.equal(result.denied[0].reason, 'FONTE_NAO_LEGIVEL');
});

test('negativo: path traversal e caminho fora do escopo sao recusados pelo parser', () => {
  assert.throws(() => parseArgs(['--approve', 'modern/src/../../tests/x.js', '--write']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--approve', 'src/financialAsOf.ts', '--write']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--approve', 'modern/dist/assets/x.js', '--write']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--approve', 'modern/src/domain/a.exe', '--write']), /APPROVE_PATH_INVALID/);
});

test('positivo do parser: dependencia modern/src com extensao permitida e exatamente um arquivo', () => {
  const parsed = parseArgs(['--approve', DEP, '--write']);
  assert.deepEqual(parsed.approvePaths, [DEP]);
});

test('negativo: dependencia nao pode substituir o teste dono em modo cadeia (single-file)', () => {
  const f = fixture();
  const result = createApprovalPlan({
    items: [{ PATH: OWNER, KIND: 'test', EXECUTED_BY_TEST_CHAIN: false }],
    decisions: f.decisions,
    existing: f.existing,
    readSource: f.readSource,
    requestedPaths: [OWNER, DEP],
    dependencyClosures: f.dependencyClosures,
    includeTestChain: true,
  });
  assert.equal(result.denied[0].reason, 'CHAIN_APPROVAL_SINGLE_FILE_REQUIRED');
});

test('negativo: junction em modern/src e recusada pela leitura segura (sem privilegio de administrador)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'closure-junction-'));
  try {
    fs.mkdirSync(path.join(root, 'modern', 'src', 'real'), { recursive: true });
    fs.writeFileSync(path.join(root, 'modern', 'src', 'real', 'x.ts'), 'export const x = 1;\n');
    fs.symlinkSync(path.join(root, 'modern', 'src', 'real'), path.join(root, 'modern', 'src', 'linkdir'), 'junction');
    assert.throws(() => readRegularFile(root, 'modern/src/linkdir/x.ts'), /LINK_NAO_PERMITIDO/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('negativo: variacao de caixa em modern/src e recusada pelo parser', () => {
  assert.throws(() => parseArgs(['--approve', 'Modern/src/domain/fixedIncome/financialAsOf.ts', '--write']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--approve', 'modern/src/domain/fixedIncome/financialAsOf.ts.', '--write']), /APPROVE_PATH_INVALID/);
});

test('negativo: entrada modern/src existente sem fechamento declarado e recusada ao ler o arquivo de aprovacoes', () => {
  const bytes = Buffer.from(JSON.stringify({ approvals: { [DEP]: { SHA256: DEP_SHA256, METHOD: 'revisao-com-aprovacao-individual' } } }));
  assert.throws(() => parseExisting(bytes), /APPROVAL_ENTRY_INVALID/);
  const ok = Buffer.from(JSON.stringify({ approvals: { [DEP]: { SHA256: DEP_SHA256, METHOD: 'dependencia-fechamento-transitivo', DEPENDS_ON_TEST: OWNER } } }));
  assert.equal(parseExisting(ok).approvals[DEP].DEPENDS_ON_TEST, OWNER);
});

test('negativo: dono fora de tests/ nao pode declarar fechamento (sem segundo salto)', () => {
  const f = fixture();
  f.decisions['scripts/qa/outro-auxiliar.js'] = { RUN_POLICY: 'run', JUSTIFICATION: 'x', DEPENDENCY_CLOSURE: [DEP] };
  f.dependencyClosures[DEP] = 'scripts/qa/outro-auxiliar.js';
  f.existing['scripts/qa/outro-auxiliar.js'] = { SHA256: SHA_X };
  const result = createApprovalPlan({
    items: [{ PATH: OWNER, KIND: 'test', EXECUTED_BY_TEST_CHAIN: false }],
    decisions: f.decisions, existing: f.existing, readSource: f.readSource,
    requestedPaths: [DEP], dependencyClosures: f.dependencyClosures,
  });
  assert.equal(result.denied[0].reason, 'DEPENDENCIA_NAO_DECLARADA_NO_FECHAMENTO');
});
