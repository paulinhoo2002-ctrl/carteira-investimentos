const test = require('node:test');
const assert = require('node:assert/strict');
const ImportFoundation = require('../import-foundation.js');

test('exact identity uses explicit assetId, ISIN, ticker and then security identity', () => {
  assert.equal(ImportFoundation.resolveExactIdentity({ assetId: 'a-1', ticker: 'ABCD3' }), 'assetId:A-1');
  assert.equal(ImportFoundation.resolveExactIdentity({ isin: 'brabc1234567', ticker: 'ABCD3' }), 'isin:BRABC1234567');
  assert.equal(ImportFoundation.resolveExactIdentity({ ticker: 'abcd3' }), 'ticker:ABCD3');
  assert.equal(ImportFoundation.resolveExactIdentity({ name: 'Título Oficial' }), 'security:TITULO_OFICIAL');
  assert.equal(ImportFoundation.resolveExactIdentity({ name: 'ABCD' }), 'security:ABCD');
  assert.equal(ImportFoundation.resolveExactIdentity({}), '');
});

test('date, money and quantity normalization are deterministic and reject invalid values', () => {
  assert.equal(ImportFoundation.normalizeDate('31/01/2026'), '2026-01-31');
  assert.equal(ImportFoundation.normalizeDate('2026-02-30'), '');
  assert.equal(ImportFoundation.normalizeMoneyCents('R$ 1.234,56'), 123456);
  assert.equal(ImportFoundation.normalizeMoneyCents('1234.56'), 123456);
  assert.equal(ImportFoundation.normalizeMoneyCents('x'), null);
  assert.equal(ImportFoundation.normalizeQuantity('1.250,50'), '1250.5');
  assert.equal(ImportFoundation.normalizeQuantity('x'), '');
});

test('event and source fingerprints are stable across formatting variations', () => {
  const one = { source: 'B3', eventType: 'Compra', date: '31/01/2026', ticker: 'abcd3', qty: '10,00', price: 'R$ 12,34', noteNumber: 'N-1' };
  const two = { source: ' b3 ', operation: ' compra ', tradeDate: '2026-01-31', ticker: 'ABCD3', quantity: 10, unitPrice: 12.34, documentId: 'N-1' };
  assert.equal(ImportFoundation.eventFingerprint(one), ImportFoundation.eventFingerprint(two));
  const source = { sourceType: 'broker-note', broker: 'Inter', noteNumber: 'N-1', tradeDate: '31/01/2026', fileName: 'nota.pdf', fileSize: 100, rows: [one] };
  assert.equal(ImportFoundation.sourceFingerprint(source), ImportFoundation.sourceFingerprint({ ...source, rows: [two] }));
});

test('economic equality without a source execution ID requires review', () => {
  const row = { source: 'B3', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 10, price: 12.34, value: 123.40 };
  assert.equal(ImportFoundation.classifyDuplicate(row, [row]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ ...row, qty: 10.000 }, [{ ...row, qty: '10' }]).state, 'POSSIBLE_DUPLICATE');
});

test('source execution IDs distinguish identical trades and detect ID conflicts', () => {
  const row = { source: 'B3', broker: 'B3', documentId: 'DOC-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 10, price: 12.34, value: 123.40, sourceEventId: 'row-7' };
  assert.equal(ImportFoundation.classifyDuplicate(row, [{ ...row }]).state, 'EXACT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ ...row, sourceEventId: 'row-8' }, [{ ...row }]).state, 'NOT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ ...row, value: 120 }, [{ ...row }]).state, 'IDENTITY_CONFLICT');
  assert.equal(ImportFoundation.classifyDuplicate({ ...row, sourceEventId: 'ROW-7', qty: '10,00', price: 'R$ 12,34', value: 'R$ 123,40' }, [{ ...row }]).state, 'NOT_DUPLICATE');
});

test('duplicate classification never approximates identity', () => {
  const existing = [{ source: 'B3', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 10, price: 12.34 }];
  assert.equal(ImportFoundation.classifyDuplicate(existing[0], existing).state, 'POSSIBLE_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ source: 'B3', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 11, price: 12.34 }, existing).state, 'NOT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ source: 'B3', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD30', qty: 10, price: 12.34 }, existing).state, 'NOT_DUPLICATE');
});

test('same ticker in a different month is not a duplicate', () => {
  const existing = [{ source: 'B3', eventType: 'Dividendo', date: '2026-06-05', ticker: 'HGLG11', value: 77.10 }];
  assert.equal(ImportFoundation.classifyDuplicate({ source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'HGLG11', value: 112.32 }, existing).state, 'NOT_DUPLICATE');
});

test('same ticker, date, value and type without source ID is only a possible duplicate', () => {
  const row = { source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'HGLG11', value: 112.32 };
  assert.equal(ImportFoundation.classifyDuplicate(row, [row]).state, 'POSSIBLE_DUPLICATE');
});

test('same ticker and date with materially different value is a conflict', () => {
  const existing = [{ source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'HGLG11', value: 112.32 }];
  assert.equal(ImportFoundation.classifyDuplicate({ source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'HGLG11', value: 99.99 }, existing).state, 'POSSIBLE_DUPLICATE');
});

test('same value with a different ticker is not a duplicate', () => {
  const existing = [{ source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'HGLG11', value: 112.32 }];
  assert.equal(ImportFoundation.classifyDuplicate({ source: 'B3', eventType: 'Dividendo', date: '2026-08-14', ticker: 'VISC11', value: 112.32 }, existing).state, 'NOT_DUPLICATE');
});

test('position reconciliation is read-only and reports explicit differences', () => {
  const summary = ImportFoundation.reconcilePositions(
    [{ assetId: 'a1', ticker: 'ABCD3', qty: 10 }, { ticker: 'EFGH4', qty: 2 }],
    [{ assetId: 'a1', ticker: 'ABCD3', qty: 12 }, { ticker: 'IJKL5', qty: 1 }]
  );
  assert.equal(summary.status, 'QUANTITY_DIFFERENCE');
  assert.deepEqual(summary.differences.map(row => row.identity), ['assetId:A1', 'ticker:EFGH4', 'ticker:IJKL5']);
  assert.equal(summary.beforeCount, 2);
  assert.equal(summary.importedCount, 2);
});

test('source event identity rejects unknown source, unknown broker and file/source id fallback', () => {
  assert.equal(ImportFoundation.sourceEventIdentity({ source: 'UNKNOWN', broker: 'UNKNOWN', documentId: 'DOC-1', sourceEventId: 'exec-1' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'UNKNOWN', documentId: 'DOC-1', sourceEventId: 'exec-1' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', sourceId: 'nota.pdf', sourceEventId: 'exec-1' }), '');
});

test('opaque document and event ids preserve punctuation distinctions', () => {
  const slash = ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', documentId: 'DOC/1', sourceEventId: 'exec/1' });
  const underscore = ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', documentId: 'DOC_1', sourceEventId: 'exec_1' });
  assert.notEqual(slash, underscore);
  assert.notEqual(ImportFoundation.eventFingerprint({ source: 'B3', documentId: 'DOC/1', sourceEventId: 'exec/1' }), ImportFoundation.eventFingerprint({ source: 'B3', documentId: 'DOC_1', sourceEventId: 'exec_1' }));
});

test('any divergent existing row under one reliable identity produces conflict', () => {
  const row = { source: 'B3', broker: 'B3', documentId: 'DOC-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 10, price: 12.34, value: 123.40, sourceEventId: 'row-7' };
  const divergent = { ...row, value: 120 };
  assert.equal(ImportFoundation.classifyDuplicate(row, [row, divergent]).state, 'IDENTITY_CONFLICT');
  assert.equal(ImportFoundation.classifyDuplicate(row, [divergent, row]).state, 'IDENTITY_CONFLICT');
});

test('strict money normalization rejects sub-cent precision', () => {
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict('100.004'), null);
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict('0.004'), null);
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict('35,50'), 3550);
});

test('source event identity rejects sentinels, unknown providers and conflicting aliases', () => {
  const reliable = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, source: 'N/A' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, broker: 'NONE' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, source: 'ACME' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, source: 'B3_FAKE' }), '');
  assert.notEqual(ImportFoundation.sourceEventIdentity({ ...reliable, source: 'B3_MOVEMENTS_XLSX' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, broker: 'ACME' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, documentId: 'UNKNOWN' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, sourceEventId: 'N/A' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, documentIdentity: 'DOC-2' }), '');
  assert.equal(ImportFoundation.sourceEventIdentity({ ...reliable, executionId: 'exec-2' }), '');
});

test('opaque event ids preserve case distinctions', () => {
  const upper = ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', documentId: 'Doc-A', sourceEventId: 'Evt-A' });
  const lower = ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', documentId: 'Doc-a', sourceEventId: 'Evt-a' });
  assert.notEqual(upper, lower);
  assert.notEqual(
    ImportFoundation.eventFingerprint({ source: 'B3', documentId: 'Doc-A', sourceEventId: 'Evt-A' }),
    ImportFoundation.eventFingerprint({ source: 'B3', documentId: 'Doc-a', sourceEventId: 'Evt-a' }),
  );
});

test('duplicate classification ignores a stale supplied fingerprint when financial content diverges', () => {
  const candidate = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 10, price: 7, value: 70, fingerprint: 'stale-same' };
  const existing = { ...candidate, value: 80 };
  assert.equal(ImportFoundation.classifyDuplicate(candidate, [existing]).state, 'IDENTITY_CONFLICT');
});

test('source fingerprint preserves numeric document id zero', () => {
  const withZero = ImportFoundation.sourceFingerprint({ sourceType: 'B3', broker: 'B3', documentId: 0, rows: [] });
  const withoutDocument = ImportFoundation.sourceFingerprint({ sourceType: 'B3', broker: 'B3', rows: [] });
  assert.notEqual(withZero, withoutDocument);
});

test('classificação de duplicata mantém valor monetário contraditório em revisão', () => {
  const candidate = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 1, unitPriceCents: 100, unitPrice: '2' };
  assert.equal(ImportFoundation.classifyDuplicate(candidate, [candidate]).state, 'REVIEW_REQUIRED');
});

test('fingerprint mantém nota distinta mesmo com documento genérico igual', () => {
  const base = { source: 'BROKERAGE_NOTE', broker: 'INTER', documentId: 'GENERIC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 1 };
  assert.notEqual(ImportFoundation.eventFingerprint({ ...base, noteNumber: 'N-1' }), ImportFoundation.eventFingerprint({ ...base, noteNumber: 'N-2' }));
});

test('evento numérico zero preserva a identidade de execução', () => {
  const identity = ImportFoundation.sourceEventIdentity({ source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 0 });
  assert.notEqual(identity, '');
});

test('nota de corretagem só tem identidade exata com sequência de execução da fonte', () => {
  const note = { source: 'BROKERAGE_NOTE', broker: 'INTER', noteNumber: 'N-1', tradeDate: '2026-09-18', eventType: 'Compra', date: '2026-09-18', ticker: 'ABCD3', qty: 1, price: 35, value: 35 };
  const changed = { ...note, value: 40 };
  assert.equal(ImportFoundation.sourceEventIdentity(note), '');
  assert.equal(ImportFoundation.classifyDuplicate(note, [note]).state, 'POSSIBLE_DUPLICATE');
  const identified = { ...note, executionSequence: 1 };
  const changedIdentified = { ...identified, value: 40 };
  assert.notEqual(ImportFoundation.sourceEventIdentity(identified), '');
  assert.notEqual(ImportFoundation.sourceEventIdentity({ ...identified, executionSequence: 2 }), ImportFoundation.sourceEventIdentity(identified));
  assert.equal(ImportFoundation.classifyDuplicate(identified, [identified]).state, 'EXACT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate(changedIdentified, [identified]).state, 'IDENTITY_CONFLICT');
  assert.equal(ImportFoundation.classifyDuplicate(changed, [note]).state, 'POSSIBLE_DUPLICATE');
});

test('eventId compartilhado na nota não substitui identidade por execução', () => {
  const note = { source: 'BROKERAGE_NOTE', broker: 'INTER', noteNumber: 'N-1', tradeDate: '2026-09-18', eventType: 'Compra', date: '2026-09-18', ticker: 'PETR4', qty: 2, price: 35, value: 70, sourceEventId: 'note-event' };
  assert.equal(ImportFoundation.sourceEventIdentity(note), '');
  assert.equal(ImportFoundation.classifyDuplicate(note, [note]).state, 'POSSIBLE_DUPLICATE');
  const first = { ...note, executionSequence: 1 };
  const second = { ...note, executionSequence: 2 };
  assert.notEqual(ImportFoundation.sourceEventIdentity(first), ImportFoundation.sourceEventIdentity(second));
  assert.equal(ImportFoundation.classifyDuplicate(second, [first]).state, 'NOT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate(first, [first]).state, 'EXACT_DUPLICATE');
});

test('identity de evento inclui conta e preserva execuções iguais entre contas', () => {
  const event = { source: 'B3', broker: 'INTER', documentId: 'DOC-1', sourceEventId: 'exec-1', accountId: 'Conta/A', eventType: 'Compra', date: '2026-01-31', ticker: 'PETR4', qty: 10, price: 12.34, value: 123.40 };
  const otherAccount = { ...event, accountId: 'Conta_B' };
  assert.notEqual(ImportFoundation.sourceEventIdentity(event), ImportFoundation.sourceEventIdentity(otherAccount));
  assert.equal(ImportFoundation.classifyDuplicate(event, [otherAccount]).state, 'NOT_DUPLICATE');
  assert.notEqual(ImportFoundation.eventFingerprint(event), ImportFoundation.eventFingerprint(otherAccount));
  assert.equal(ImportFoundation.classifyDuplicate({ ...event, accountId: undefined, account_id: 'Conta_B' }, [{ ...event, accountId: undefined, account_id: 'Conta/A' }]).state, 'NOT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ ...event, account_id: 'Conta/A', accountId: 'Conta/A' }, [event]).state, 'EXACT_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate({ ...event, account_id: 'Conta_B', accountId: 'Conta/A' }, [event]).state, 'REVIEW_REQUIRED');
});

test('precisão monetária insegura permanece indisponível no normalizador público', () => {
  assert.equal(ImportFoundation.normalizeMoneyCents('0.004'), null);
  assert.equal(ImportFoundation.normalizeMoneyCents('100.004'), null);
});

test('evidência financeira obrigatória ausente nunca vira duplicata exata', () => {
  const complete = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 1, price: 10, value: 10 };
  const missingAll = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', ticker: 'ABCD3' };
  const missingQuantity = { ...complete, qty: undefined };
  assert.equal(ImportFoundation.classifyDuplicate(missingAll, [missingAll]).state, 'REVIEW_REQUIRED');
  assert.equal(ImportFoundation.classifyDuplicate(missingQuantity, [missingQuantity]).state, 'REVIEW_REQUIRED');
  assert.equal(ImportFoundation.classifyDuplicate(complete, [missingQuantity]).state, 'REVIEW_REQUIRED');
});

test('valor monetário numérico sub-centavo nunca colapsa para zero', () => {
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict(1e-11), null);
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict(1e-9), null);
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict(0), 0);
  assert.equal(ImportFoundation.normalizeMoneyCentsStrict(12.34), 1234);
});

test('aliases de ativo e ticker conflitantes suprimem a identidade e ficam em revisão', () => {
  const base = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 1, price: 10, value: 10 };
  const conflictingAsset = { ...base, assetId: 'ASSET-A', idAtivo: 'ASSET-B' };
  const conflictingTicker = { ...base, ticker: 'PETR4', symbol: 'VALE3' };
  assert.equal(ImportFoundation.resolveExactIdentity({ assetId: 'ASSET-A', idAtivo: 'ASSET-B' }), '');
  assert.equal(ImportFoundation.resolveExactIdentity({ ticker: 'PETR4', symbol: 'VALE3' }), '');
  assert.equal(ImportFoundation.classifyDuplicate(conflictingAsset, [conflictingAsset]).state, 'REVIEW_REQUIRED');
  assert.equal(ImportFoundation.classifyDuplicate(conflictingTicker, [conflictingTicker]).state, 'REVIEW_REQUIRED');
});

test('data com sufixo inválido não é normalizada', () => {
  assert.equal(ImportFoundation.normalizeDate('2026-09-18-not-a-date'), '');
  assert.equal(ImportFoundation.normalizeDate('18/09/2026xyz'), '');
  assert.equal(ImportFoundation.normalizeDate('2026-09-18T00:00:00.000Z'), '2026-09-18');
});

test('M056 nota de corretagem deixa execucao sem id estavel em possivel duplicidade', () => {
  const base = { source: 'BROKERAGE_NOTE', broker: 'INTER', noteNumber: 'N-1', tradeDate: '2026-09-18', eventType: 'Compra', date: '2026-09-18', price: 35, value: 70 };
  const first = { ...base, ticker: 'PETR4', qty: 2 };
  const second = { ...base, ticker: 'VALE3', qty: 3 };
  assert.equal(ImportFoundation.sourceEventIdentity(first), '');
  assert.equal(ImportFoundation.sourceEventIdentity(second), '');
  assert.equal(ImportFoundation.classifyDuplicate(first, [first]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(ImportFoundation.classifyDuplicate(second, [first]).state, 'NOT_DUPLICATE');
  const sequenced = { ...first, executionSequence: 1 };
  assert.equal(ImportFoundation.classifyDuplicate(sequenced, [sequenced]).state, 'EXACT_DUPLICATE');
  const changed = { ...first, value: 80 };
  assert.equal(ImportFoundation.classifyDuplicate(changed, [first]).state, 'POSSIBLE_DUPLICATE');
});

test('M056 compra com quantidade e preco unitario dispensa valor bruto', () => {
  const buy = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'Compra', date: '2026-01-31', ticker: 'ABCD3', qty: 2, price: 35 };
  assert.equal(ImportFoundation.classifyDuplicate(buy, [buy]).state, 'EXACT_DUPLICATE');
  const noPrice = { ...buy, price: undefined };
  assert.equal(ImportFoundation.classifyDuplicate(noPrice, [noPrice]).state, 'REVIEW_REQUIRED');
});

test('M056 taxa com identidade confiavel exige apenas a propria taxa', () => {
  const fee = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', eventType: 'FEE', date: '2026-01-31', fees: 1.5 };
  assert.equal(ImportFoundation.classifyDuplicate(fee, [fee]).state, 'EXACT_DUPLICATE');
  const empty = { source: 'B3', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-2', eventType: 'FEE', date: '2026-01-31' };
  assert.equal(ImportFoundation.classifyDuplicate(empty, [empty]).state, 'REVIEW_REQUIRED');
});

test('M056 codigo de corretora e nome civil nao conflitam com ticker nem security', () => {
  assert.equal(ImportFoundation.resolveExactIdentity({ ticker: 'PETR4', code: 'XPTO' }), 'ticker:PETR4');
  assert.equal(ImportFoundation.resolveExactIdentity({ security: 'PETROLEO BRASILEIRO', securityName: 'PETROLEO BRASILEIRO S.A.' }), 'security:PETROLEO_BRASILEIRO');
  assert.equal(ImportFoundation.resolveExactIdentity({ ticker: 'PETR4', symbol: 'VALE3' }), '');
});
