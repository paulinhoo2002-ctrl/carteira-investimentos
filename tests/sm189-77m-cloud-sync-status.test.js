'use strict';
// SM189.77M: separação entre gravação local e sincronização na nuvem. Executa o save() e saveSyncStatus() reais
// de index.html com dependências simuladas (storage em memória, fila de nuvem falsa). Nenhum Firebase ou rede.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const PersistenceCore = require('../persistence-core.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const KEY = 'civ5';

function snippet(start, end) {
  const a = html.indexOf(start);
  assert.notEqual(a, -1, `marcador ausente: ${start}`);
  const b = html.indexOf(end, a);
  assert.notEqual(b, -1, `marcador final ausente: ${end}`);
  return html.slice(a, b);
}

function storage(initial) {
  const data = new Map([[KEY, initial]]);
  return {
    failWrites: false,
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem(k, v) { if (this.failWrites) throw new Error('quota'); data.set(k, String(v)); },
    raw: () => data.get(KEY)
  };
}

function ctx(store, { queue = () => {}, cloud = {} } = {}) {
  const toasts = [];
  const c = {
    PersistenceCore,
    FB: { accountMode: 'REAL', user: { uid: 'synthetic' }, cloudLoaded: true, pendingCloudSave: false, lastCloudError: null, syncInFlight: false, ...cloud },
    STOR: KEY,
    S: { wallets: [], assets: [{ ticker: 'SYN77M', qty: 3, cost: 30 }], aportes: [], proventos: [], goals: {}, learnMeta: {} },
    localStorage: store,
    normalizeGoals: g => g || {},
    isLocalTestMode: () => false,
    isLocalTestReadOnlyMode: () => false,
    isLocalTestStorageHarness: () => false,
    localStorageKeyForState: () => KEY,
    canEditFromThisTab: () => true,
    syncWalletFromState() {},
    queueCloudSave: queue,
    toast: (message, color) => { toasts.push({ message, color }); },
    debugError() {},
    console: { log() {}, warn() {}, error() {} },
  };
  c.__toasts = toasts;
  return c;
}

function load(c) {
  const src = [snippet('let persistenceFailure=null;', 'function save(){'), snippet('function save(){', 'const EDIT_LOCK_KEY =')].join('\n');
  vm.createContext(c);
  vm.runInContext(src + '\n;globalThis.__api={ save, saveSyncStatus, get persistenceFailure(){ return persistenceFailure; } };', c);
  return c.__api;
}

test('sucesso local e remoto: CLOUD_SYNC_CONFIRMED somente quando nada ficou pendente', () => {
  const store = storage('{}');
  const c = ctx(store);
  const api = load(c);
  assert.equal(api.save(), true);
  assert.equal(api.saveSyncStatus().local, 'LOCAL_SAVE_SUCCESS');
  assert.equal(api.saveSyncStatus().cloud, 'CLOUD_SYNC_CONFIRMED');
  assert.equal(api.saveSyncStatus().message, 'Dados salvos e sincronizados.');
});

test('sucesso local com fila de nuvem marcada como pendente: nunca apresenta sincronização confirmada', () => {
  const store = storage('{}');
  const c = ctx(store, { queue() { c.FB.pendingCloudSave = true; } });
  const api = load(c);
  assert.equal(api.save(), true);
  const status = api.saveSyncStatus();
  assert.equal(status.local, 'LOCAL_SAVE_SUCCESS');
  assert.equal(status.cloud, 'CLOUD_SYNC_PENDING');
  assert.equal(status.message, 'Salvo neste dispositivo. Sincronização na nuvem pendente.');
});

test('sucesso local com falha na fila de nuvem: retorna sucesso local, marca pendência e informa o usuário', () => {
  const store = storage('{}');
  const c = ctx(store, { queue() { throw new Error('fila indisponível'); } });
  const api = load(c);
  assert.equal(api.save(), true, 'gravação local validada não vira falha');
  assert.equal(c.FB.pendingCloudSave, true);
  assert.equal(api.saveSyncStatus().cloud, 'CLOUD_SYNC_PENDING');
  assert.ok(c.__toasts.some(t => t.message === 'Salvo neste dispositivo. Sincronização na nuvem pendente.'));
  assert.equal(api.persistenceFailure, null);
});

test('falha local: LOCAL_SAVE_FAILED, último estado válido preservado, sem sincronização reportada', () => {
  const store = storage('ESTADO-VALIDO');
  const c = ctx(store);
  const api = load(c);
  store.failWrites = true;
  assert.equal(api.save(), false);
  assert.equal(api.saveSyncStatus().local, 'LOCAL_SAVE_FAILED');
  assert.notEqual(api.saveSyncStatus().cloud, 'CLOUD_SYNC_CONFIRMED');
  assert.equal(store.raw(), 'ESTADO-VALIDO');
  assert.ok(c.__toasts.some(t => t.message.includes('Erro ao salvar dados localmente')));
});

test('nova tentativa após falha na nuvem não duplica dados e o estado sobrevive à releitura', () => {
  const store = storage('{}');
  let attempts = 0;
  const c = ctx(store, { queue() { attempts += 1; if (attempts === 1) throw new Error('fila'); } });
  const api = load(c);
  api.save();
  const first = store.raw();
  api.save();
  assert.equal(store.raw(), first, 'mesma gravação, sem duplicidade');
  const reloaded = PersistenceCore.parseStoredState(store.raw());
  assert.equal(reloaded.assets.length, 1);
  assert.equal(reloaded.assets[0].ticker, 'SYN77M');
});

test('sem usuário ou sem nuvem carregada: CLOUD_NOT_AVAILABLE, nunca CLOUD_SYNC_CONFIRMED', () => {
  const store = storage('{}');
  const c = ctx(store, { cloud: { user: null } });
  const api = load(c);
  assert.equal(api.save(), true);
  assert.equal(api.saveSyncStatus().cloud, 'CLOUD_NOT_AVAILABLE');
});
