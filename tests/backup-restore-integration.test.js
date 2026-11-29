const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PersistenceCore = require('../persistence-core.js');
const BackupPortability = require('../backup-portability.js');

const stateKey = 'civ5';
const configKey = 'civ5_cfg';

function extractApplyBackupData() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('async function applyBackupData(parsed){');
  const end = html.indexOf('function confirmBackupImport(){', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  return html.slice(start, end);
}

function extractBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `Missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `Missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function extractBackupPayloadFunctions() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  return [
    extractBetween(html, 'function normTypeKey(v){', 'function typeAccentColor(type){'),
    extractBetween(html, 'function normalizeGoals(goals){', 'function typeSelectOptions(selected, types=TYPE_FORM_CHOICES){'),
    extractBetween(html, 'function backupCurrentState(){', 'function backupCurrentConfig(){'),
    extractBetween(html, 'function backupCurrentConfig(){', 'const V76_SNAPSHOT_STORAGE_KEY='),
    extractBetween(html, 'function v76RuntimeAvailable(){', 'function loadV76RuntimeStores(){'),
    extractBetween(html, 'function backupPayload(){', 'async function backupPortabilityPayload(){'),
    '({ backupCurrentState, backupCurrentConfig, backupPayload })'
  ].join('\n');
}

function makeStorage(initial = {}, failures = []) {
  const data = new Map(Object.entries(initial).filter(([, value]) => value !== null));
  const calls = [];
  const counts = {};
  const shouldFail = (op, key) => {
    const countKey = `${op}:${key}`;
    counts[countKey] = (counts[countKey] || 0) + 1;
    const call = counts[countKey];
    return failures.find(f => f.op === op && f.key === key && (f.call === undefined || f.call === call));
  };
  const run = (op, key, fn) => {
    calls.push({ op, key });
    const failure = shouldFail(op, key);
    if (failure) throw failure.error;
    return fn();
  };
  return {
    calls,
    getItem(key) {
      return run('getItem', key, () => data.has(key) ? data.get(key) : null);
    },
    setItem(key, value) {
      return run('setItem', key, () => {
        data.set(key, String(value));
      });
    },
    removeItem(key) {
      return run('removeItem', key, () => {
        data.delete(key);
      });
    },
    snapshot() {
      return Object.fromEntries(data.entries());
    }
  };
}

function makePayload() {
  return {
    meta: { app: 'Carteira de Investimentos' },
    data: {
      wallets: [{ id: 'w1', name: 'Principal' }],
      activeWalletId: 'w1',
      assets: [{ ticker: 'ABC3', qty: 2 }],
      aportes: [{ id: 'a1', value: 100 }],
      proventos: [{ id: 'p1', value: 4 }],
      rfEvents: [{ id: 'rf1', value: 10 }],
      divGoal: 42,
      brapiToken: 'token-data'
    },
    storage: {
      [stateKey]: {
        wallets: [{ id: 'stored', name: 'Stored' }],
        assets: [{ ticker: 'XYZ4', qty: 3 }],
        divGoal: 99
      },
      [configKey]: {
        brapiToken: 'token-config',
        divGoal: 77
      }
    }
  };
}

function makeCurrentStorage(failures = [], { state, config } = {}) {
  return makeStorage({
    [stateKey]: JSON.stringify(state || { wallets: [], activeWalletId: '', assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} }),
    [configKey]: JSON.stringify(config || { divGoal: 0 })
  }, failures);
}

function populatedState(marker) {
  return {
    wallets: [{ id: `wallet-${marker}`, name: `Carteira ${marker}` }],
    activeWalletId: `wallet-${marker}`,
    assets: [{
      id: `asset-${marker}`,
      ticker: 'SYN3',
      type: 'Ação',
      qty: 5,
      target_price: 18.75,
      priceCeiling: 17.5,
    }],
    aportes: [{ id: `movement-${marker}`, ticker: 'SYN3', qty: 5, value: 50 }],
    proventos: [{ id: `income-${marker}`, ticker: 'SYN3', value: 2 }],
    rfEvents: [{ id: `rf-${marker}`, value: 100, manual: true }],
    goals: { patrimonio: { target: 25000, aporte: 500, annualVar: 4 } },
    tab: 'metas',
    divGoal: 125,
    hideValues: true,
    apHistoryOpen: true,
    apSearch: 'SYN3',
    dashPeriod: 6,
    dashType: 'all',
    rentPeriod: '2026',
    rentType: 'Ação',
    rentBench: 'CDI',
    irpfYear: 2026,
    irpfStep: 2,
    learnMeta: { dismissed: [`hint-${marker}`] },
    performance: {
      schemaVersion: 1,
      valuationSnapshots: { snapshots: [] },
      externalCashFlows: { flows: [] },
    },
  };
}

function makeBackupSourceHarness({ state = populatedState('exported'), diagnostics = ['LOADED', 'EMPTY_DEFAULT'] } = {}) {
  const storage = makeStorage();
  const snapshots = { snapshots: [{ localDate: '2026-11-28', totalPortfolioValue: 50250 }] };
  const flows = { flows: [{ date: '2026-11-28', type: 'CONTRIBUTION', amountCents: 50000, source: 'MANUAL' }] };
  const backupSupplement = ({ snapshots: snapshotStore, flows: flowStore } = {}) => ({
    schemaVersion: 1,
    valuationSnapshots: { snapshots: JSON.parse(JSON.stringify(snapshotStore?.snapshots || [])) },
    externalCashFlows: { flows: JSON.parse(JSON.stringify(flowStore?.flows || [])) },
  });
  const context = {
    PersistenceCore,
    S: JSON.parse(JSON.stringify(state)),
    STOR: stateKey,
    APP_NAME: 'Carteira de Investimentos',
    BACKUP_VER: 1,
    TYPE_CHOICES: ['Ação', 'FII', 'ETF', 'BDR', 'Stock', 'Renda Fixa'],
    TYPE_ALIAS_LOOKUP: {},
    localStorage: storage,
    syncWalletFromState() {},
    window: {
      __V76_RUNTIME__: { snapshots, flows, diagnostics },
      PortfolioRuntimeStores: { backupSupplement },
    },
  };
  const functions = vm.runInNewContext(`${extractBackupPayloadFunctions()}\n`, context);
  return { ...functions, context, storage };
}

function makeInMemoryBackupPortabilityOverrides(calls = []) {
  return {
    async createBackup(options) {
      calls.push('createBackup');
      return BackupPortability.createBackup({
        ...options,
        createdAt: '2026-11-28T12:00:00.000Z',
        operationId: 'synthetic-restore-safety-backup',
      });
    },
    async verifyBackup(backup, options) {
      calls.push('verifyBackup');
      return BackupPortability.verifyBackup(backup, options);
    },
    async saveLocalBackup(backup) {
      calls.push('saveLocalBackup');
      return { ok: true, status: 'SYNTHETIC_MEMORY_ONLY', operationId: backup.manifest.operationId };
    },
  };
}

function makeHarness({ storage, backupOverrides = {}, runtimeDiagnostics = ['EMPTY_DEFAULT', 'EMPTY_DEFAULT'] }) {
  const calls = [];
  const toasts = [];
  const debugErrors = [];
  const transactionCalls = [];
  const core = {
    ...PersistenceCore,
    applyStorageTransaction(...args) {
      transactionCalls.push(args);
      return PersistenceCore.applyStorageTransaction(...args);
    }
  };
  const backupCalls = [];
  const safetyBackup = { manifest: { backupVersion: '1.2' }, payload: { state: {} } };
  const backupPortability = {
    async createBackup(options) { backupCalls.push(['create', options]); return safetyBackup; },
    async verifyBackup(backup) { backupCalls.push(['verify', backup]); return { status: 'SUPPORTED', backup }; },
    async saveLocalBackup(backup, options) { backupCalls.push(['archive', backup, options]); return { ok: true }; },
    ...backupOverrides
  };
  const restoreButton = { disabled: false };
  const context = {
    PersistenceCore: core,
    BackupPortability: backupPortability,
    PortfolioRuntimeStores: {
      backupSupplement: () => ({ schemaVersion: 1, derived: true, valuationSnapshots: { snapshots: [] }, externalCashFlows: { flows: [] } }),
      restoreSupplement: () => null
    },
    __V76_RUNTIME__: { snapshots: { snapshots: [] }, flows: { flows: [] }, diagnostics: runtimeDiagnostics },
    v76Clock: () => Date.now(),
    TYPE_CHOICES: ['Ação'],
    FB: { user: { uid: 'synthetic-restore-user' }, access: { allowed: true }, cloudLoaded: true },
    document: { getElementById: id => id === 'backup-import-confirm' ? restoreButton : null },
    STOR: stateKey,
    localStorage: storage,
    S: { backupImportDraft: { parsed: makePayload() }, backupOpen: true, backupRestoreInProgress: false },
    canEditFromThisTab() {
      calls.push('canEditFromThisTab');
      return true;
    },
    load() {
      calls.push('load');
    },
    save() {
      calls.push('save');
    },
    saveConfig() {
      calls.push('saveConfig');
    },
    render() {
      calls.push('render');
    },
    toast(message, color) {
      calls.push('toast');
      toasts.push({ message: String(message), color });
    },
    debugError(...args) {
      debugErrors.push(args);
    }
  };
  const applyBackupData = vm.runInNewContext(`${extractApplyBackupData()}\napplyBackupData;`, context);
  return { applyBackupData, calls, toasts, debugErrors, transactionCalls, context, backupCalls, restoreButton };
}

function assertNoSuccessEffects(harness) {
  assert.equal(harness.calls.includes('load'), false);
  assert.equal(harness.calls.includes('save'), false);
  assert.equal(harness.calls.includes('saveConfig'), false);
  assert.equal(harness.calls.includes('render'), false);
  assert.equal(harness.context.S.backupImportDraft?.parsed !== undefined, true);
  assert.equal(harness.context.S.backupOpen, true);
  assert.equal(harness.toasts.some(t => t.message.includes('Backup importado com sucesso')), false);
}

function assertStorageUnchanged(storage) {
  assert.deepEqual(storage.snapshot(), {
    [stateKey]: JSON.stringify({ wallets: [], activeWalletId: '', assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} }),
    [configKey]: JSON.stringify({ divGoal: 0 })
  });
}

test('applyBackupData stores a validated safety backup before writing through PersistenceCore', async () => {
  const storage = makeCurrentStorage();
  const harness = makeHarness({ storage });
  const payload = makePayload();

  const result = await harness.applyBackupData(payload);

  assert.equal(result, true);
  assert.deepEqual(harness.backupCalls.map(call => call[0]), ['create', 'verify', 'archive']);
  assert.equal(harness.backupCalls[0][1].state.performance.schemaVersion, 1);
  assert.equal(harness.transactionCalls.length, 1);
  assert.deepEqual(harness.transactionCalls[0].slice(0, 3), [storage, stateKey, configKey]);
  assert.deepEqual(JSON.parse(storage.snapshot()[stateKey]), payload.storage[stateKey]);
  assert.deepEqual(JSON.parse(storage.snapshot()[configKey]), payload.storage[configKey]);
  assert.deepEqual(harness.calls, [
    'canEditFromThisTab',
    'load',
    'save',
    'saveConfig',
    'render',
    'toast'
  ]);
  assert.equal(harness.context.S.backupImportDraft, null);
  assert.equal(harness.context.S.backupOpen, false);
  assert.equal(harness.toasts.at(-1).message.includes('Backup importado com sucesso'), true);
  assert.equal(harness.toasts.at(-1).color, '#6ee7b7');
});

test('applyBackupData serializes concurrent restore attempts and disables confirmation while pending', async () => {
  const storage = makeCurrentStorage();
  let releaseCreate;
  const createPending = new Promise(resolve => { releaseCreate = resolve; });
  const safetyBackup = { manifest: { backupVersion: '1.2' }, payload: { state: {} } };
  const harness = makeHarness({ storage, backupOverrides: { async createBackup() { return createPending; } } });

  const first = harness.applyBackupData(makePayload());
  assert.equal(harness.context.S.backupRestoreInProgress, true);
  assert.equal(harness.restoreButton.disabled, true);
  const second = await harness.applyBackupData(makePayload());
  assert.equal(second, false);
  assert.equal(harness.transactionCalls.length, 0);
  releaseCreate(safetyBackup);
  assert.equal(await first, true);
  assert.equal(harness.transactionCalls.length, 1);
  assert.equal(harness.context.S.backupRestoreInProgress, false);
});

test('applyBackupData restores previous values and stops success effects when writing civ5 fails', async () => {
  const writeError = new Error('state write failed');
  const storage = makeCurrentStorage(
    [{ op: 'setItem', key: stateKey, error: writeError, call: 1 }]
  );
  const harness = makeHarness({ storage });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assertStorageUnchanged(storage);
  assertNoSuccessEffects(harness);
  assert.equal(harness.debugErrors[0][1], writeError);
  assert.equal(harness.toasts.at(-1).message.includes('Seus dados anteriores foram restaurados'), true);
  assert.equal(harness.toasts.at(-1).color, '#f87171');
});

test('applyBackupData restores previous values and avoids partial restore when writing civ5_cfg fails', async () => {
  const writeError = new Error('config write failed');
  const storage = makeCurrentStorage(
    [{ op: 'setItem', key: configKey, error: writeError, call: 1 }]
  );
  const harness = makeHarness({ storage });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assertStorageUnchanged(storage);
  assertNoSuccessEffects(harness);
  assert.equal(storage.calls.filter(c => c.op === 'setItem' && c.key === stateKey).length, 2);
  assert.equal(storage.calls.filter(c => c.op === 'setItem' && c.key === configKey).length, 2);
  assert.equal(harness.debugErrors[0][1], writeError);
  assert.equal(harness.toasts.at(-1).message.includes('Seus dados anteriores foram restaurados'), true);
});

test('applyBackupData rolls back populated state and config after a config write failure', async () => {
  const source = makeBackupSourceHarness({ state: populatedState('incoming') });
  const importedPayload = source.backupPayload();
  const previousState = populatedState('before');
  const previousConfig = { divGoal: 210 };
  const writeError = new Error('config write failed for populated fixture');
  const storage = makeCurrentStorage(
    [{ op: 'setItem', key: configKey, error: writeError, call: 1 }],
    { state: previousState, config: previousConfig }
  );
  const before = storage.snapshot();
  const portabilityCalls = [];
  const harness = makeHarness({ storage, backupOverrides: makeInMemoryBackupPortabilityOverrides(portabilityCalls) });

  const result = await harness.applyBackupData(importedPayload);

  assert.equal(result, false);
  assert.deepEqual(storage.snapshot(), before);
  const restoredState = JSON.parse(storage.snapshot()[stateKey]);
  assert.deepEqual(restoredState.goals, previousState.goals);
  assert.equal(restoredState.assets[0].target_price, 18.75);
  assert.equal(restoredState.assets[0].priceCeiling, 17.5);
  assert.deepEqual(JSON.parse(storage.snapshot()[configKey]), previousConfig);
  assertNoSuccessEffects(harness);
  assert.equal(harness.transactionCalls.length, 1);
  assert.deepEqual(portabilityCalls, ['createBackup', 'verifyBackup', 'saveLocalBackup']);
  assert.deepEqual(source.storage.snapshot(), {});
  assert.equal(harness.debugErrors[0][1], writeError);
  assert.equal(harness.toasts.at(-1).message.includes('Seus dados anteriores foram restaurados'), true);
});

test('real backup payload roundtrip preserves populated state through BackupPortability and applyBackupData', async () => {
  const source = makeBackupSourceHarness({ diagnostics: ['LOADED', 'EMPTY_DEFAULT'] });
  const payload = source.backupPayload();
  const expectedState = JSON.parse(JSON.stringify(source.backupCurrentState()));
  const expectedConfig = JSON.parse(JSON.stringify(source.backupCurrentConfig()));
  assert.deepEqual(JSON.parse(JSON.stringify(payload.storage[stateKey])), expectedState);
  assert.deepEqual(JSON.parse(JSON.stringify(payload.storage[configKey])), expectedConfig);
  assert.equal(expectedState.goals.patrimonio.target, source.context.S.goals.patrimonio.target);
  assert.equal(expectedState.tab, source.context.S.tab);
  assert.equal(expectedState.hideValues, source.context.S.hideValues);
  assert.equal(expectedState.dashPeriod, source.context.S.dashPeriod);
  assert.equal(expectedState.rentType, source.context.S.rentType);
  assert.equal(expectedState.irpfYear, source.context.S.irpfYear);
  assert.equal(expectedState.assets[0].target_price, source.context.S.assets[0].target_price);
  assert.equal(expectedState.assets[0].priceCeiling, source.context.S.assets[0].priceCeiling);
  assert.equal(expectedConfig.divGoal, source.context.S.divGoal);
  assert.ok(payload.data.v76Runtime, 'backupPayload should include the in-memory performance supplement');

  const portable = await BackupPortability.createBackup({
    state: expectedState,
    config: expectedConfig,
    supportedAssetTypes: ['Ação'],
    ownerId: 'synthetic-export-owner',
    createdAt: '2026-11-28T12:00:00.000Z',
    operationId: 'synthetic-source-payload-roundtrip',
  });
  const verified = await BackupPortability.verifyBackup(portable, {
    supportedAssetTypes: ['Ação'],
    ownerId: 'synthetic-export-owner',
  });
  assert.equal(verified.status, 'SUPPORTED');
  assert.deepEqual(verified.backup.payload.state, expectedState);
  assert.deepEqual(verified.backup.payload.config, expectedConfig);

  const storage = makeCurrentStorage();
  const portabilityCalls = [];
  const harness = makeHarness({ storage, backupOverrides: makeInMemoryBackupPortabilityOverrides(portabilityCalls) });

  const result = await harness.applyBackupData(payload);

  assert.equal(result, true);
  const restoredState = JSON.parse(storage.snapshot()[stateKey]);
  assert.deepEqual(restoredState, expectedState);
  assert.deepEqual(restoredState.goals, expectedState.goals);
  assert.equal(restoredState.assets[0].target_price, 18.75);
  assert.equal(restoredState.assets[0].priceCeiling, 17.5);
  assert.deepEqual(restoredState.learnMeta, expectedState.learnMeta);
  assert.deepEqual(JSON.parse(storage.snapshot()[configKey]), expectedConfig);
  assert.deepEqual(portabilityCalls, ['createBackup', 'verifyBackup', 'saveLocalBackup']);
  assert.deepEqual(source.storage.snapshot(), {});
});

test('reimporting the same validated backup into populated storage is idempotent', async () => {
  const source = makeBackupSourceHarness({ diagnostics: ['LOADED', 'EMPTY_DEFAULT'] });
  const payload = source.backupPayload();
  const previousState = populatedState('existing');
  const previousConfig = { divGoal: 210 };
  const storage = makeCurrentStorage([], { state: previousState, config: previousConfig });
  const portabilityCalls = [];
  const harness = makeHarness({ storage, backupOverrides: makeInMemoryBackupPortabilityOverrides(portabilityCalls) });

  assert.ok(PersistenceCore.parseBackupRaw(payload), 'the same legacy payload must pass the real import parser on each attempt');
  assert.equal(await harness.applyBackupData(payload), true);
  const afterFirstImport = storage.snapshot();
  const firstState = JSON.parse(afterFirstImport[stateKey]);
  const firstCounts = {
    wallets: firstState.wallets.length,
    assets: firstState.assets.length,
    aportes: firstState.aportes.length,
    proventos: firstState.proventos.length,
    rfEvents: firstState.rfEvents.length,
  };

  assert.ok(PersistenceCore.parseBackupRaw(payload), 'the identical backup remains structurally valid before reimport');
  assert.equal(await harness.applyBackupData(payload), true);
  const afterSecondImport = storage.snapshot();
  const secondState = JSON.parse(afterSecondImport[stateKey]);

  assert.deepEqual(afterSecondImport, afterFirstImport);
  assert.deepEqual(secondState, firstState);
  assert.deepEqual({
    wallets: secondState.wallets.length,
    assets: secondState.assets.length,
    aportes: secondState.aportes.length,
    proventos: secondState.proventos.length,
    rfEvents: secondState.rfEvents.length,
  }, firstCounts);
  assert.deepEqual(secondState.goals, firstState.goals);
  assert.equal(secondState.assets[0].target_price, firstState.assets[0].target_price);
  assert.equal(secondState.assets[0].priceCeiling, firstState.assets[0].priceCeiling);
  assert.deepEqual(JSON.parse(afterSecondImport[configKey]), JSON.parse(afterFirstImport[configKey]));
  assert.deepEqual(portabilityCalls, [
    'createBackup', 'verifyBackup', 'saveLocalBackup',
    'createBackup', 'verifyBackup', 'saveLocalBackup',
  ]);
  assert.deepEqual(source.storage.snapshot(), {});
});

test('real backup payload path rejects LOCAL_SYNTHETIC_QA performance diagnostic', () => {
  const source = makeBackupSourceHarness({ diagnostics: ['LOCAL_SYNTHETIC_QA'] });

  assert.throws(() => source.backupCurrentState(), /BACKUP_PERFORMANCE_DOMAIN_UNAVAILABLE/);
  assert.throws(() => source.backupPayload(), /BACKUP_PERFORMANCE_DOMAIN_UNAVAILABLE/);
  assert.deepEqual(source.storage.snapshot(), {});
});

test('applyBackupData blocks before mutation when pre-restore state cannot be read', async () => {
  const readError = new Error('state read failed');
  const storage = makeCurrentStorage(
    [{ op: 'getItem', key: stateKey, error: readError }]
  );
  const harness = makeHarness({ storage });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assertStorageUnchanged(storage);
  assertNoSuccessEffects(harness);
  assert.equal(storage.calls.some(c => c.op === 'setItem'), false);
  assert.equal(storage.calls.some(c => c.op === 'removeItem'), false);
  assert.equal(harness.debugErrors[0][1], readError);
  assert.equal(harness.toasts.at(-1).message.includes('nenhum dado foi alterado'), true);
});

test('applyBackupData blocks before mutation if safety backup creation, validation, or archive fails', async () => {
  const cases = [
    { createBackup: async () => { throw new Error('safety backup unavailable'); } },
    { verifyBackup: async () => ({ status: 'CORRUPTED' }) },
    { saveLocalBackup: async () => ({ ok: false, status: 'LOCAL_ARCHIVE_UNAVAILABLE' }) }
  ];
  for (const backupOverrides of cases) {
    const storage = makeCurrentStorage();
    const harness = makeHarness({ storage, backupOverrides });

    const result = await harness.applyBackupData(makePayload());

    assert.equal(result, false);
    assert.equal(harness.transactionCalls.length, 0);
    assert.equal(storage.calls.some(call => call.op === 'setItem' || call.op === 'removeItem'), false);
    assertStorageUnchanged(storage);
    assertNoSuccessEffects(harness);
    assert.equal(harness.toasts.at(-1).message.includes('Restauração cancelada'), true);
  }
});

test('applyBackupData blocks before mutation when the current performance snapshot is invalid', async () => {
  const storage = makeCurrentStorage();
  const harness = makeHarness({ storage, runtimeDiagnostics: ['CORRUPT_JSON', 'EMPTY_DEFAULT'] });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assert.equal(harness.transactionCalls.length, 0);
  assert.equal(harness.backupCalls.length, 0);
  assert.equal(storage.calls.some(call => call.op === 'setItem' || call.op === 'removeItem'), false);
  assertStorageUnchanged(storage);
  assertNoSuccessEffects(harness);
});

test('applyBackupData blocks before mutation when pre-restore config cannot be read', async () => {
  const readError = new Error('config read failed');
  const storage = makeCurrentStorage(
    [{ op: 'getItem', key: configKey, error: readError }]
  );
  const harness = makeHarness({ storage });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assertStorageUnchanged(storage);
  assertNoSuccessEffects(harness);
  assert.equal(storage.calls.some(c => c.op === 'setItem'), false);
  assert.equal(storage.calls.some(c => c.op === 'removeItem'), false);
  assert.equal(harness.debugErrors[0][1], readError);
  assert.equal(harness.toasts.at(-1).message.includes('nenhum dado foi alterado'), true);
});

test('applyBackupData shows incomplete recovery toast when rollback fails', async () => {
  const writeError = new Error('config write failed');
  const rollbackError = new Error('state rollback failed');
  const storage = makeCurrentStorage(
    [
      { op: 'setItem', key: configKey, error: writeError, call: 1 },
      { op: 'setItem', key: stateKey, error: rollbackError, call: 2 }
    ]
  );
  const harness = makeHarness({ storage });

  const result = await harness.applyBackupData(makePayload());

  assert.equal(result, false);
  assertNoSuccessEffects(harness);
  assert.equal(harness.debugErrors[0][1], writeError);
  assert.equal(harness.debugErrors[1][1], rollbackError);
  assert.equal(harness.toasts.at(-1).message.includes('Recuperacao automatica incompleta'), true);
  assert.equal(harness.toasts.at(-1).color, '#f87171');
});
