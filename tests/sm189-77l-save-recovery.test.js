const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PersistenceCore = require('../persistence-core.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// SM189.77L: exercita o save() real de produção (ramo não-harness) com dependências simuladas.
// Nenhum Firebase, rede ou dado real é usado: o storage é um Map em memória.
function snippet(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  assert.notEqual(start, -1, `marcador inicial ausente: ${startMarker}`);
  const end = html.indexOf(endMarker, start);
  assert.notEqual(end, -1, `marcador final ausente: ${endMarker}`);
  return html.slice(start, end);
}

const KEY = 'civ5';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    failWrites: 0,
    corruptWrites: false,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) {
      if (storage.failWrites > 0) { storage.failWrites -= 1; throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); }
      data.set(key, storage.corruptWrites ? `${value}#` : value);
    },
    removeItem(key) { data.delete(key); },
    raw() { return data.get(KEY) ?? null; }
  };
  return storage;
}

function makeContext(storage, overrides = {}) {
  const toasts = [];
  const debugErrors = [];
  const cloudQueued = [];
  const context = {
    PersistenceCore,
    FB: { accountMode: 'REAL' },
    STOR: KEY,
    S: { wallets: [], assets: [{ ticker: 'SUZB3', qty: 36, cost: 1534.8 }], aportes: [], proventos: [], goals: {}, learnMeta: {} },
    localStorage: storage,
    normalizeGoals: g => g || {},
    isLocalTestMode: () => false,
    isLocalTestReadOnlyMode: () => false,
    isLocalTestStorageHarness: () => false,
    localStorageKeyForState: () => KEY,
    canEditFromThisTab: () => true,
    syncWalletFromState() {},
    queueCloudSave: () => { cloudQueued.push(true); },
    toast: (message, color) => { toasts.push({ message, color }); },
    debugError: (...args) => { debugErrors.push(args); },
    console: { log() {}, warn() {}, error() {} },
    ...overrides
  };
  context.__toasts = toasts;
  context.__debugErrors = debugErrors;
  context.__cloudQueued = cloudQueued;
  return context;
}

function loadSave(context) {
  const source = [
    snippet('let persistenceFailure=null;', 'function save(){'),
    snippet('function save(){', 'const EDIT_LOCK_KEY =')
  ].join('\n');
  vm.createContext(context);
  vm.runInContext(`${source}\n;globalThis.__api={ save, get persistenceFailure(){ return persistenceFailure; } };`, context);
  return context.__api;
}

const expectedState = ctx => PersistenceCore.serializeStoredState(ctx.S, ctx.normalizeGoals);

test('falha transitória de armazenamento: retorna false, preserva último estado válido e não bloqueia a sessão', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage);
  const api = loadSave(ctx);
  storage.failWrites = 1;

  assert.equal(api.save(), false);
  assert.equal(storage.raw(), 'ESTADO-ANTERIOR', 'último estado persistido intacto');
  assert.equal(api.persistenceFailure.kind, 'STORAGE_WRITE');
  assert.notEqual(ctx.S._financialWriteQuarantined, true, 'falha recuperável não grava quarentena de sessão');
  assert.ok(ctx.__toasts.some(t => t.message.includes('Erro ao salvar dados localmente') && t.message.includes('NÃO salvas')), 'usuário informado');
});

test('nova tentativa validada após recuperação grava o estado atual, relê e limpa a falha', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage);
  const api = loadSave(ctx);
  storage.failWrites = 1;
  api.save();

  assert.equal(api.save(), true);
  assert.equal(api.persistenceFailure, null, 'falha limpa somente após gravação validada');
  assert.equal(storage.raw(), expectedState(ctx), 'gravado exatamente o estado atual');
  assert.equal(ctx.S._financialWriteQuarantined, undefined);
});

test('falha persistente: repetidas tentativas recusam gravação e nunca regravam estado inconsistente', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage);
  const api = loadSave(ctx);
  storage.failWrites = 99;

  for (let i = 0; i < 3; i += 1) assert.equal(api.save(), false);
  assert.equal(storage.raw(), 'ESTADO-ANTERIOR');
  assert.equal(api.persistenceFailure.kind, 'STORAGE_WRITE');
  assert.notEqual(ctx.S._financialWriteQuarantined, true);
});

test('leitura de volta divergente é falha de gravação, não sucesso falso', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage);
  const api = loadSave(ctx);
  storage.corruptWrites = true;

  assert.equal(api.save(), false);
  assert.equal(api.persistenceFailure.kind, 'STORAGE_WRITE');
  assert.ok(ctx.__debugErrors.length >= 1);
});

test('falha de serialização é classificada e recuperável, sem gravar', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage, {
    PersistenceCore: { ...PersistenceCore, serializeStoredState() { throw new Error('serialização simulada'); } }
  });
  const api = loadSave(ctx);

  assert.equal(api.save(), false);
  assert.equal(api.persistenceFailure.kind, 'SERIALIZATION');
  assert.equal(storage.raw(), 'ESTADO-ANTERIOR');
  assert.notEqual(ctx.S._financialWriteQuarantined, true);
});

test('violação de versão protegida bloqueia a sessão (fail-closed) e não é tratada como falha transitória', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage);
  const api = loadSave(ctx);
  ctx.__expectedAuthorityVersion = 'v-esperada';
  vm.runInContext("globalThis.__EXPECTED_AUTHORITY_RUNTIME_VERSION__='v-esperada';", ctx);

  assert.equal(api.save(), false);
  assert.equal(api.persistenceFailure.kind, 'PROTECTED');
  assert.equal(ctx.S._financialWriteQuarantined, true, 'proteção gera bloqueio explícito de sessão');
  assert.equal(storage.raw(), 'ESTADO-ANTERIOR');

  // Mesmo com armazenamento restabelecido, a proteção não é removida sem recarregar.
  vm.runInContext("globalThis.__EXPECTED_AUTHORITY_RUNTIME_VERSION__='';", ctx);
  assert.equal(api.save(), false);
  assert.equal(storage.raw(), 'ESTADO-ANTERIOR');
});

test('exceção não classificada bloqueia a sessão com mensagem explícita', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage, {
    syncWalletFromState() { throw new Error('falha inesperada'); }
  });
  const api = loadSave(ctx);

  assert.equal(api.save(), false);
  assert.equal(api.persistenceFailure.kind, 'OTHER');
  assert.equal(ctx.S._financialWriteQuarantined, true);
  assert.ok(ctx.__toasts.some(t => t.message.includes('Gravações bloqueadas nesta sessão')));
});

test('falha de fila de nuvem depois de gravação local válida não marca falha de persistência', () => {
  const storage = fakeStorage({ [KEY]: 'ESTADO-ANTERIOR' });
  const ctx = makeContext(storage, {
    queueCloudSave() { throw new Error('nuvem indisponível'); }
  });
  const api = loadSave(ctx);

  assert.equal(api.save(), true);
  assert.equal(storage.raw(), expectedState(ctx));
  assert.equal(api.persistenceFailure, null);
  assert.ok(ctx.__toasts.some(t => t.message.includes('pendente')));
});
