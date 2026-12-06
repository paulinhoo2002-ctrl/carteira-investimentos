const assert = require('node:assert/strict');
const test = require('node:test');
const Core = require('../import-center-core.js');

test('detecta Inter por conteúdo e mantém XP/BTG como fixture-required', () => {
  assert.equal(Core.detectImportFile({ name: 'documento.pdf', text: 'INTER DTVM LTDA. Nota de Corretagem' }).provider, 'INTER');
  assert.equal(Core.detectImportFile({ name: 'nota.pdf', text: 'XP INVESTIMENTOS' }).support, 'FIXTURE_REQUIRED');
  assert.equal(Core.detectImportFile({ name: 'nota.pdf', text: 'BTG PACTUAL' }).support, 'FIXTURE_REQUIRED');
});

test('normaliza trade canônico em centavos e valida campos obrigatórios', () => {
  const row = Core.normalizeRecord({ Data: '15/09/2026', ticker: 'petr4', tipoOperacao: 'Compra', quantidade: '10', preco: 'R$ 35,50', valor: 'R$ 355,00' }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'Inter' });
  assert.deepEqual({ tradeDate: row.tradeDate, ticker: row.ticker, operation: row.operation, quantity: row.quantity, unitPriceCents: row.unitPriceCents, grossValueCents: row.grossValueCents }, { tradeDate: '2026-09-15', ticker: 'PETR4', operation: 'BUY', quantity: '10', unitPriceCents: 3550, grossValueCents: 35500 });
  assert.equal(Core.validateRecord(row).valid, true);
});

test('preview separa novo, duplicado e conflito sem qualquer escrita', () => {
  const source = { name: 'inter.pdf', text: 'INTER DTVM', sourceType: 'BROKERAGE_NOTE_PDF' };
  const rows = [{ date: '2026-09-15', ticker: 'PETR4', operation: 'BUY', quantity: 10, unitPrice: 35.5, grossValue: 355, noteNumber: '10', sourceEventId: 'exec-1' }];
  const existing = [Core.normalizeRecord(rows[0], { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', noteNumber: '10' })];
  const preview = Core.buildPreview({ source, rows, existing });
  assert.equal(preview.counts.POSSIBLE_DUPLICATE, 1);
  assert.equal(preview.writeCount, 0);
  assert.equal(preview.financialWrite, false);
});

test('confirmação é obrigatória e não executa write financeiro', () => {
  const preview = Core.buildPreview({ source: { name: 'movimentos.xlsx', headers: ['Ticker', 'Quantidade'] }, rows: [] });
  const session = Core.createSession(preview, { sessionId: 'test-session' });
  assert.equal(Core.confirmSession(session).status, 'CONFIRMATION_REQUIRED');
  assert.equal(Core.confirmSession(session).writeCount, 0);
  assert.equal(Core.confirmSession(session, { confirmed: true }).financialWrite, false);
});

test('registry aceita parser futuro sem acoplar XP/BTG ao layout', () => {
  const registry = Core.registerParser({}, 'BROKERAGE_NOTE_PDF', () => [], { provider: 'INTER' });
  assert.equal(Core.parserFor(registry, { sourceType: 'BROKERAGE_NOTE_PDF' }).provider, 'INTER');
});

test('capacidades de corretora são factuais e extensíveis', () => {
  assert.equal(Core.capabilities().B3.status, 'FULL');
  assert.equal(Core.capabilities().INTER.status, 'FULL');
  assert.equal(Core.capabilities().XP.status, 'FIXTURE_REQUIRED');
  assert.equal(Core.capabilities().BTG.status, 'FIXTURE_REQUIRED');
  assert.match(Core.detectImportFile({ name: 'nota.pdf', text: 'XP INVESTIMENTOS' }).reason, /XP/);
});

test('normalização preserva provenance e operações conhecidas sem inventar dados', () => {
  const row = Core.normalizeRecord({ Data: '15/09/2026', ticker: 'PETR4', tipoOperacao: 'JCP', quantidade: '1', valor: 'R$ 12,34', sourceRow: 7 }, {
    sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-sanitizada.pdf', sourceDocumentType: 'BROKERAGE_NOTE', sourceRow: 7,
  });
  assert.equal(row.operation, 'JCP');
  assert.equal(row.provenance.broker, 'INTER');
  assert.equal(row.provenance.sourceRow, 7);
  assert.equal(row.provenance.sourceFileName, 'nota-sanitizada.pdf');
  assert.equal(row.provenance.hasProvenance, true);
});

test('pipeline é idempotente para conteúdo renomeado e separa conflito de duplicata', () => {
  const source = { name: 'nota-a.pdf', text: 'INTER DTVM', sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER' };
  const rows = [{ date: '2026-09-15', ticker: 'PETR4', operation: 'BUY', quantity: 10, unitPrice: 35.5, grossValue: 355, noteNumber: '10', sourceEventId: 'exec-1', executionSequence: 1 }];
  const first = Core.buildPreview({ source, rows });
  const renamed = Core.buildPreview({ source: { ...source, name: 'nota-b.pdf' }, rows });
  assert.equal(first.batchFingerprint, renamed.batchFingerprint);
  assert.equal(first.records[0].fingerprint, renamed.records[0].fingerprint);
  const conflicting = Core.normalizeRecord({ ...rows[0], grossValue: 400 }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-a.pdf' });
  assert.equal(Core.buildPreview({ source, rows, existing: [conflicting] }).counts.IDENTITY_CONFLICT, 1);
});

test('rejeita representações divergentes de centavos e reais em eventos e snapshots', () => {
  const base = { Data: '15/09/2026', ticker: 'PETR4', tipoOperacao: 'Compra', quantidade: '10', preco: 'R$ 35,50', valor: 'R$ 355,00', sourceEventId: 'exec-1' };
  const ctx = { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'Inter', sourceFileName: 'nota.pdf' };
  const row = Core.normalizeRecord(base, ctx);
  assert.equal(Core.classifyRecord(row, [row]).state, 'POSSIBLE_DUPLICATE');
  const divergentCents = Core.normalizeRecord({ ...base, valor: '35500' }, ctx);
  assert.equal(Core.classifyRecord(divergentCents, [row]).state, 'POSSIBLE_DUPLICATE');

  const reliableCtx = { ...ctx, noteNumber: 'N-10' };
  const reliable = Core.normalizeRecord({ ...base, executionSequence: 1 }, reliableCtx);
  const reliableDivergent = Core.normalizeRecord({ ...base, executionSequence: 1, valor: '35500' }, reliableCtx);
  assert.equal(Core.classifyRecord(reliable, [reliable]).state, 'EXACT_DUPLICATE');
  assert.equal(Core.classifyRecord(reliableDivergent, [reliable]).state, 'IDENTITY_CONFLICT');
});

test('pipeline classifica entradas vazias, unsupported e mantém todos os write counters em zero', () => {
  const empty = Core.buildPreview({ source: { name: 'vazio.csv', headers: ['ticker'] }, rows: [] });
  const unsupported = Core.buildPreview({ source: { name: 'arquivo.zip', text: 'conteudo desconhecido' }, rows: [{ ticker: 'PETR4' }] });
  assert.equal(empty.status, 'EMPTY');
  assert.equal(unsupported.detection.provider, 'UNKNOWN');
  assert.equal(unsupported.status, 'REVIEW_REQUIRED');
  assert.deepEqual(empty.writeCounters, { detect: 0, parse: 0, normalize: 0, validate: 0, preview: 0, dedupe: 0 });
  assert.equal(empty.records[0], undefined);
  assert.equal(Core.confirmSession(Core.createSession(empty), { confirmed: true }).status, 'CONFIRMATION_BLOCKED');
});

test('nome do arquivo é provenance e nunca identidade de evento', () => {
  const base = { date: '2026-09-15', ticker: 'PETR4', operation: 'BUY', quantity: 10, unitPrice: 35.5, grossValue: 355, sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord(base, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-a.pdf' });
  const renamed = Core.normalizeRecord(base, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-b.pdf' });
  const divergent = Core.normalizeRecord({ ...base, grossValue: 400 }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-a.pdf' });
  assert.equal(Core.classifyRecord(first, [first]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(Core.classifyRecord(renamed, [first]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(Core.classifyRecord(divergent, [first]).state, 'POSSIBLE_DUPLICATE');
});

test('centavos e reais divergentes no mesmo registro são rejeitados sem depender de identidade', () => {
  const row = { date: '2026-10-01', ticker: 'XYZ3', operation: 'BUY', quantity: 1, unitPriceCents: 10000, unitPrice: 5, grossValueCents: 10000 };
  const record = Core.normalizeRecord(row, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
  const validation = Core.validateRecord(record);
  assert.equal(validation.valid, false);
  assert.ok(validation.errors.includes('INVALID_UNIT_PRICE_CENTS'));
  const preview = Core.buildPreview({ source: { name: 'b3.xlsx', sourceType: 'B3_MOVEMENTS_XLSX', detection: { sourceType: 'B3_MOVEMENTS_XLSX', provider: 'B3' } }, rows: [row] });
  assert.equal(preview.counts.REVIEW_REQUIRED, 1);
  assert.equal(preview.writeCount, 0);
  assert.equal(preview.financialWrite, false);
});

test('divergência sem identidade confiável fica em revisão e com document id e event id vira conflito', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const plain = Core.normalizeRecord(base, ctx);
  const divergent = Core.normalizeRecord({ ...base, grossValue: '7000' }, ctx);
  assert.equal(Core.classifyRecord(divergent, [plain]).state, 'POSSIBLE_DUPLICATE');
  const identified = Core.normalizeRecord({ ...base, documentId: 'DOC-1', sourceEventId: 'exec-1' }, ctx);
  const identifiedDivergent = Core.normalizeRecord({ ...base, documentId: 'DOC-1', sourceEventId: 'exec-1', grossValue: '7000' }, ctx);
  assert.equal(Core.classifyRecord(identifiedDivergent, [identified]).state, 'IDENTITY_CONFLICT');
  assert.equal(Core.classifyRecord(identified, [identified]).state, 'EXACT_DUPLICATE');
});

test('pipeline expõe estados de validação, warnings e operações unsupported sem limpar dados', () => {
  const preview = Core.buildPreview({ source: { name: 'inter.pdf', text: 'INTER DTVM' }, rows: [
    { date: '15/09/2026', ticker: 'PETR4', operation: 'TRANSFER', quantity: 1, grossValue: 10 },
    { date: '15/09/2026', ticker: 'PETR4', operation: 'BUY', quantity: 1, unitPrice: 10, grossValue: 10 },
  ] });
  assert.equal(preview.records[0].validation.valid, true);
  assert.equal(preview.records[0].validation.status, 'INFO');
  assert.equal(preview.records[1].validation.status, 'OK');
  assert.equal(preview.writeCount, 0);
  assert.equal(preview.financialWrite, false);
});

test('fonte ou corretora desconhecidas não produzem identidade de evento confiável', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceEventId: 'exec-1' }, { sourceType: 'UNKNOWN', broker: 'UNKNOWN', sourceFileName: 'execucoes.csv' });
  assert.equal(Core.classifyRecord(record, [record]).state, 'POSSIBLE_DUPLICATE');
});

test('divergência entre registros existentes com mesma identidade domina em qualquer ordem', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const same = Core.normalizeRecord(base, ctx);
  const divergent = Core.normalizeRecord({ ...base, grossValue: '80,00' }, ctx);
  assert.equal(Core.classifyRecord(same, [same, divergent]).state, 'IDENTITY_CONFLICT');
  assert.equal(Core.classifyRecord(same, [divergent, same]).state, 'IDENTITY_CONFLICT');
});

test('linha sem identidade confiável permanece possível duplicata em qualquer ordem do lote', () => {
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const plain = { ...base };
  const identified = { ...base, documentId: 'DOC-1', sourceEventId: 'exec-1' };
  for (const rows of [[plain, identified], [identified, plain]]) {
    const preview = Core.buildPreview({ source: { name: 'execucoes.csv', headers: ['Movimentação', 'Ticker', 'Quantidade'] }, rows });
    const unidentified = preview.records.find(record => !record.sourceEventId);
    assert.equal(unidentified.duplicate.state, 'POSSIBLE_DUPLICATE');
  }
});

test('registros existentes crus são canonicalizados antes do dedupe', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const raw = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1', executionId: 'exec-1', date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const identified = Core.normalizeRecord({ ...raw, sourceEventId: 'exec-1' }, ctx);
  assert.equal(Core.classifyRecord(identified, [raw]).state, 'EXACT_DUPLICATE');
  const { documentId, executionId, ...rawSimilar } = raw;
  const plain = Core.normalizeRecord(rawSimilar, ctx);
  assert.equal(Core.classifyRecord(plain, [rawSimilar]).state, 'POSSIBLE_DUPLICATE');
});

test('taxas com centavos e reais divergentes ou texto inválido ficam indisponíveis e em revisão', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const divergent = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', feesCents: 100, fees: '2' }, ctx);
  assert.equal(divergent.feesCents, null);
  assert.ok(Core.validateRecord(divergent).errors.includes('INVALID_FEES_CENTS'));
  const invalid = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', fees: 'abc' }, ctx);
  assert.equal(invalid.feesCents, null);
  assert.ok(Core.validateRecord(invalid).errors.includes('INVALID_FEES_CENTS'));
});

test('documento e nota numéricos zero preservam a identidade explícita da linha', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 0, noteNumber: 0, sourceEventId: 'exec-1' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', noteNumber: '0' });
  assert.equal(record.documentId, '0');
  assert.equal(record.noteNumber, '0');
  assert.equal(Core.classifyRecord(record, [record]).state, 'EXACT_DUPLICATE');
});

test('nome do arquivo permanece somente provenance e não vira sourceId', () => {
  const preview = Core.buildPreview({ source: { name: 'execucoes.csv', headers: ['Movimentação', 'Ticker', 'Quantidade'] }, rows: [{ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' }] });
  assert.equal(preview.records[0].sourceId, '');
  assert.equal(preview.records[0].provenance.sourceFileName, 'execucoes.csv');
});

test('precisão monetária insegura permanece indisponível e nunca vira zero confirmado', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const precise = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPriceCents: 10000, unitPrice: '100.004', grossValue: '200.00' }, ctx);
  assert.equal(precise.unitPriceCents, null);
  assert.ok(Core.validateRecord(precise).errors.includes('INVALID_UNIT_PRICE_CENTS'));
  const tiny = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'DIVIDEND', quantity: 1, grossValue: '0.004' }, ctx);
  assert.equal(tiny.grossValueCents, null);
  assert.ok(Core.validateRecord(tiny).errors.includes('INVALID_GROSS_VALUE_CENTS'));
});

test('representações monetárias inválidas divergentes permanecem em revisão', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 1, grossValueCents: 10000, sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord({ ...base, unitPriceCents: 10000, unitPrice: 5 }, ctx);
  const divergent = Core.normalizeRecord({ ...base, unitPriceCents: 20000, unitPrice: 10 }, ctx);
  assert.equal(Core.classifyRecord(divergent, [first]).state, 'REVIEW_REQUIRED');
});

test('mudança de taxas ou data de liquidação sob a mesma identidade vira conflito', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord({ ...base, feesCents: 100, settlementDate: '2026-09-19' }, ctx);
  const feeChanged = Core.normalizeRecord({ ...base, feesCents: 200, settlementDate: '2026-09-19' }, ctx);
  const settlementChanged = Core.normalizeRecord({ ...base, feesCents: 100, settlementDate: '2026-09-20' }, ctx);
  assert.equal(Core.classifyRecord(feeChanged, [first]).state, 'IDENTITY_CONFLICT');
  assert.equal(Core.classifyRecord(settlementChanged, [first]).state, 'IDENTITY_CONFLICT');
});

test('aliases de identidade conflitantes ficam sem identidade confiável e em revisão', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', documentIdentity: 'DOC-2', sourceEventId: 'exec-1', executionId: 'exec-2' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' });
  assert.ok(record.identityErrors.includes('AMBIGUOUS_DOCUMENT_ID'));
  assert.ok(record.identityErrors.includes('AMBIGUOUS_SOURCE_EVENT_ID'));
  assert.equal(Core.validateRecord(record).valid, false);
  assert.equal(Core.classifyRecord(record, [record]).state, 'REVIEW_REQUIRED');
});

test('nome do arquivo sozinho não establish provider nem identidade de evento', () => {
  const row = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const first = Core.buildPreview({ source: { name: 'movimentacoes.csv' }, rows: [row], existing: [row] });
  const renamed = Core.buildPreview({ source: { name: 'documento.csv' }, rows: [row], existing: [row] });
  assert.equal(first.detection.provider, 'UNKNOWN');
  assert.equal(renamed.detection.provider, 'UNKNOWN');
  assert.equal(first.records[0].duplicate.state, 'POSSIBLE_DUPLICATE');
  assert.equal(renamed.records[0].duplicate.state, 'POSSIBLE_DUPLICATE');
});

test('notas de corretagem distintas permanecem identidades distintas mesmo com documento genérico igual', () => {
  const ctx = { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'GENERIC-1', sourceEventId: 'exec-1' };
  const preview = Core.buildPreview({ source: { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' } }, rows: [{ ...base, noteNumber: 'N-1' }, { ...base, noteNumber: 'N-2' }] });
  assert.equal(preview.counts.UNIQUE, 2);
  assert.equal(preview.counts.EXACT_DUPLICATE, 0);
  assert.equal(preview.counts.IDENTITY_CONFLICT, 0);
  assert.equal(ctx.broker, 'INTER');
});

test('nota sem data e documento genérico sem nota não produzem duplicata exata', () => {
  const noteWithoutDate = Core.normalizeRecord({ date: '', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', noteNumber: 'N-1', sourceEventId: 'exec-1' }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER' });
  const genericWithoutNote = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'GENERIC-1', sourceEventId: 'exec-1' }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER' });
  assert.equal(Core.classifyRecord(noteWithoutDate, [noteWithoutDate]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(genericWithoutNote, [genericWithoutNote]).state, 'POSSIBLE_DUPLICATE');
});

test('nota genérica não substitui documento explícito fora de nota de corretagem', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', noteNumber: 'N-1', sourceEventId: 'exec-1' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' });
  assert.equal(Core.classifyRecord(record, [record]).state, 'POSSIBLE_DUPLICATE');
});

test('corretora ambígua ou divergente da fonte fica sem identidade confiável', () => {
  const conflicting = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', broker: 'XP', documentId: 'DOC-1', sourceEventId: 'exec-1' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' });
  const ambiguous = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', broker: 'B3', institution: 'XP', documentId: 'DOC-1', sourceEventId: 'exec-1' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' });
  assert.ok(conflicting.identityErrors.includes('CONFLICTING_BROKER'));
  assert.ok(ambiguous.identityErrors.includes('AMBIGUOUS_BROKER'));
  assert.equal(Core.validateRecord(conflicting).valid, false);
  assert.equal(Core.classifyRecord(conflicting, [conflicting]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(ambiguous, [ambiguous]).state, 'REVIEW_REQUIRED');
});

test('asset canônico e valor líquido divergentes sob mesma identidade viram conflito', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord({ ...base, assetId: 'ASSET-A', netValue: '70,00' }, ctx);
  const otherAsset = Core.normalizeRecord({ ...base, assetId: 'ASSET-B', netValue: '70,00' }, ctx);
  const otherNet = Core.normalizeRecord({ ...base, assetId: 'ASSET-A', netValue: '80,00' }, ctx);
  assert.equal(Core.classifyRecord(otherAsset, [first]).state, 'IDENTITY_CONFLICT');
  assert.equal(Core.classifyRecord(otherNet, [first]).state, 'IDENTITY_CONFLICT');
});

test('registro existente cru com mesmo asset e valor líquido permanece duplicata exata', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const raw = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1', date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', netValue: '70,00', assetId: 'ASSET-A' };
  const candidate = Core.normalizeRecord(raw, ctx);
  assert.equal(Core.classifyRecord(candidate, [raw]).state, 'EXACT_DUPLICATE');
});

test('valor líquido divergente ou inválido fica indisponível e em revisão', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const divergent = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', netValueCents: 9000, netValue: '70,00' }, ctx);
  const invalid = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', netValue: 'abc' }, ctx);
  assert.equal(divergent.netValueCents, null);
  assert.ok(Core.validateRecord(divergent).errors.includes('INVALID_NET_VALUE_CENTS'));
  assert.equal(invalid.netValueCents, null);
  assert.ok(Core.validateRecord(invalid).errors.includes('INVALID_NET_VALUE_CENTS'));
});

test('linhas distintas com mesmo evento permanecem em revisão independentemente da ordem', () => {
  const first = { sourceRow: 1, date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const second = { sourceRow: 2, date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const forward = Core.buildPreview({ source: { detection: { provider: 'B3', sourceType: 'B3_MOVEMENTS_XLSX' } }, rows: [first, second] });
  const reverse = Core.buildPreview({ source: { detection: { provider: 'B3', sourceType: 'B3_MOVEMENTS_XLSX' } }, rows: [second, first] });
  const stateByRow = preview => Object.fromEntries(preview.records.map(record => [record.provenance.sourceRow, record.duplicate.state]));
  assert.deepEqual(stateByRow(forward), { 1: 'POSSIBLE_DUPLICATE', 2: 'POSSIBLE_DUPLICATE' });
  assert.deepEqual(stateByRow(reverse), { 1: 'POSSIBLE_DUPLICATE', 2: 'POSSIBLE_DUPLICATE' });
  assert.equal(forward.summary.duplicates, 0);
  assert.equal(forward.writeCount, 0);
});

test('texto genérico de nota não atribui INTER e permanece em revisão', () => {
  const detection = Core.detectImportFile({ name: 'documento.pdf', text: 'NOTA DE CORRETAGEM' });
  assert.equal(detection.provider, 'UNKNOWN');
  assert.equal(detection.sourceType, 'UNKNOWN');
  assert.equal(detection.requiresReview, true);
});

test('identidade explícita da linha conflitante com a fonte permanece em revisão', () => {
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceEventId: 'exec-1' };
  const noteConflict = Core.normalizeRecord({ ...base, noteNumber: 'N-ROW' }, { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', noteNumber: 'N-SOURCE' });
  const documentConflict = Core.normalizeRecord({ ...base, documentId: 'DOC-ROW' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-SOURCE' });
  assert.ok(noteConflict.identityErrors.includes('CONFLICTING_NOTE_NUMBER'));
  assert.ok(documentConflict.identityErrors.includes('CONFLICTING_DOCUMENT_ID'));
  assert.equal(Core.validateRecord(noteConflict).valid, false);
  assert.equal(Core.validateRecord(documentConflict).valid, false);
  assert.equal(Core.classifyRecord(noteConflict, [noteConflict]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(documentConflict, [documentConflict]).state, 'REVIEW_REQUIRED');
});

test('representação monetária contraditória permanece revisão e nunca duplicata ou conflito', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 1, grossValueCents: 10000, sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord({ ...base, unitPriceCents: 10000, unitPrice: 5 }, ctx);
  const divergent = Core.normalizeRecord({ ...base, unitPriceCents: 20000, unitPrice: 10 }, ctx);
  assert.equal(Core.classifyRecord(first, [first]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(divergent, [first]).state, 'REVIEW_REQUIRED');
});

test('lote com representação monetária contraditória permanece em revisão sem conflito', () => {
  const base = { sourceRow: 1, date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 1, grossValueCents: 10000, sourceEventId: 'exec-1' };
  const preview = Core.buildPreview({
    source: { detection: { provider: 'B3', sourceType: 'B3_MOVEMENTS_XLSX' }, documentId: 'DOC-1' },
    rows: [
      { ...base, unitPriceCents: 10000, unitPrice: 5 },
      { ...base, sourceRow: 2, unitPriceCents: 20000, unitPrice: 10 },
    ],
  });
  assert.deepEqual(preview.records.map(record => record.duplicate.state), ['REVIEW_REQUIRED', 'REVIEW_REQUIRED']);
  assert.equal(preview.counts.REVIEW_REQUIRED, 2);
  assert.equal(preview.counts.IDENTITY_CONFLICT, 0);
});

test('notas distintas com documento genérico preservam fingerprints e ordem do lote', () => {
  const ctx = { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER' };
  const base = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'GENERIC-1', sourceEventId: 'exec-1' };
  const first = Core.normalizeRecord({ ...base, noteNumber: 'N-1' }, ctx);
  const second = Core.normalizeRecord({ ...base, noteNumber: 'N-2' }, ctx);
  assert.notEqual(first.fingerprint, second.fingerprint);
  const firstPreview = Core.buildPreview({ source: { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' } }, rows: [{ ...base, noteNumber: 'N-1' }] });
  const secondPreview = Core.buildPreview({ source: { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' } }, rows: [{ ...base, noteNumber: 'N-2' }] });
  assert.notEqual(firstPreview.batchFingerprint, secondPreview.batchFingerprint);
  const forward = Core.buildPreview({ source: { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' } }, rows: [{ ...base, noteNumber: 'N-1' }, { ...base, noteNumber: 'N-2' }] });
  const reverse = Core.buildPreview({ source: { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' } }, rows: [{ ...base, noteNumber: 'N-2' }, { ...base, noteNumber: 'N-1' }] });
  assert.equal(forward.batchFingerprint, reverse.batchFingerprint);
});

test('aliases conflitantes de ativo e ticker invalidam a identidade canônica', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const base = { date: '2026-09-18', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const conflictingAsset = Core.normalizeRecord({ ...base, assetId: 'ASSET-A', idAtivo: 'ASSET-B', ticker: 'PETR4' }, ctx);
  const conflictingTicker = Core.normalizeRecord({ ...base, ticker: 'PETR4', symbol: 'VALE3' }, ctx);
  assert.ok(conflictingAsset.identityErrors.includes('AMBIGUOUS_ASSET_ID'));
  assert.equal(conflictingAsset.assetId, '');
  assert.ok(conflictingTicker.identityErrors.includes('AMBIGUOUS_TICKER'));
  assert.equal(conflictingTicker.ticker, '');
  assert.equal(Core.validateRecord(conflictingAsset).valid, false);
  assert.equal(Core.validateRecord(conflictingTicker).valid, false);
  assert.equal(Core.classifyRecord(conflictingAsset, [conflictingAsset]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(conflictingTicker, [conflictingTicker]).state, 'REVIEW_REQUIRED');
});

test('evidência obrigatória inválida domina duplicata exata e conflito', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', documentId: 'DOC-1', sourceEventId: 'exec-1' };
  const valid = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' }, ctx);
  const invalidDate = Core.normalizeRecord({ date: '2026-02-30', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' }, ctx);
  const invalidQuantity = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 0, unitPrice: '35,00', grossValue: '70,00' }, ctx);
  assert.equal(Core.classifyRecord(invalidDate, [invalidDate]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(invalidQuantity, [invalidQuantity]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(valid, [invalidDate]).state, 'REVIEW_REQUIRED');
  assert.equal(Core.classifyRecord(valid, [invalidQuantity]).state, 'REVIEW_REQUIRED');
});

test('nota sem identidade por execução permanece em revisão', () => {
  const ctx = { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', noteNumber: 'N-1' };
  const row = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const first = Core.normalizeRecord(row, ctx);
  const changed = Core.normalizeRecord({ ...row, grossValue: '80,00' }, ctx);
  assert.equal(Core.classifyRecord(first, [first]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(Core.classifyRecord(changed, [first]).state, 'POSSIBLE_DUPLICATE');
});

test('reimportação isolada de nota com eventId compartilhado exige sequência da execução', () => {
  const context = { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', noteNumber: 'N-1' };
  const row = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceEventId: 'note-event' };
  const ambiguous = Core.normalizeRecord(row, context);
  assert.equal(Core.classifyRecord(ambiguous, [ambiguous]).state, 'POSSIBLE_DUPLICATE');
  const first = Core.normalizeRecord({ ...row, executionSequence: 1 }, context);
  const second = Core.normalizeRecord({ ...row, executionSequence: 2 }, context);
  assert.equal(Core.classifyRecord(second, [first]).state, 'UNIQUE');
  assert.equal(Core.classifyRecord(first, [first]).state, 'EXACT_DUPLICATE');
});

test('lote com candidato repetido não ignora evidência existente inválida', () => {
  const ctx = { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' };
  const invalidExisting = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPriceCents: 10000, unitPrice: 5, grossValue: '70,00' }, ctx);
  const candidate = { date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' };
  const preview = Core.buildPreview({ source: { name: 'mov.csv', headers: ['Movimentação', 'Ticker', 'Quantidade'] }, rows: [candidate, { ...candidate }], existing: [invalidExisting] });
  assert.deepEqual(preview.records.map(record => record.duplicate.state), ['REVIEW_REQUIRED', 'REVIEW_REQUIRED']);
  assert.equal(preview.counts.REVIEW_REQUIRED, 2);
});

test('sourceEventId da linha divergente da fonte permanece em revisão', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceEventId: 'exec-row' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceEventId: 'exec-source' });
  assert.ok(record.identityErrors.includes('CONFLICTING_SOURCE_EVENT_ID'));
  assert.equal(Core.validateRecord(record).valid, false);
  assert.equal(Core.classifyRecord(record, [record]).state, 'REVIEW_REQUIRED');
});

test('quantidade negativa em dividendo é evidência inválida', () => {
  const record = Core.normalizeRecord({ date: '2026-09-18', ticker: 'PETR4', operation: 'DIVIDEND', quantity: -5, grossValue: '70,00', documentId: 'DOC-1', sourceEventId: 'exec-1' }, { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' });
  assert.ok(Core.validateRecord(record).errors.includes('INVALID_QUANTITY'));
  assert.equal(Core.classifyRecord(record, [record]).state, 'REVIEW_REQUIRED');
});

test('cabeçalhos genéricos não promovem B3 em posição', () => {
  assert.equal(Core.detectImportFile({ name: 'x.xlsx', headers: ['Data', 'Quantidade'] }).provider, 'UNKNOWN');
  assert.equal(Core.detectImportFile({ name: 'x.xlsx', headers: ['Posição', 'Custódia'] }).provider, 'UNKNOWN');
  assert.equal(Core.detectImportFile({ name: 'x.xlsx', text: 'B3', headers: ['Posição', 'Custódia'] }).provider, 'B3');
});

test('M056 lote de nota com execucoes distintas nao vira conflito de identidade', () => {
  const source = { detection: { provider: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF' }, noteNumber: 'N-1' };
  const rows = [
    { sourceRow: 1, date: '2026-09-18', ticker: 'PETR4', operation: 'BUY', quantity: 2, unitPrice: '35,00', grossValue: '70,00' },
    { sourceRow: 2, date: '2026-09-18', ticker: 'VALE3', operation: 'BUY', quantity: 3, unitPrice: '60,00', grossValue: '180,00' },
  ];
  const preview = Core.buildPreview({ source, rows });
  assert.deepEqual(preview.records.map(record => record.duplicate.state), ['UNIQUE', 'UNIQUE']);
  assert.equal(preview.counts.IDENTITY_CONFLICT, 0);
  assert.equal(preview.counts.REVIEW_REQUIRED, 0);
});
