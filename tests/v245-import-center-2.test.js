const assert = require('node:assert/strict');
const test = require('node:test');
const Core = require('../import-center-core.js');
const PreviewRenderer = require('../import-center-preview-renderer.js');
const fs = require('node:fs');

const source = (name = 'movimentos.xlsx', extra = {}) => ({ name, headers: ['Movimentação', 'Ticker', 'Quantidade'], ...extra });
const row = (overrides = {}) => ({ date: '2026-09-15', ticker: 'PETR4', operation: 'BUY', quantity: 10, unitPrice: 35.5, grossValue: 355, ...overrides });

test('detector distingue B3 por evidência e rejeita extensão sozinha', () => {
  assert.equal(Core.detectImportFile(source()).provider, 'B3');
  assert.equal(Core.detectImportFile({ name: 'movimentos.pdf' }).provider, 'UNKNOWN');
  assert.equal(Core.detectImportFile({ name: 'qualquer.xlsx', headers: ['ticker'] }).provider, 'UNKNOWN');
});

test('detector mantém XP e BTG factuais sem promover fixture a parser completo', () => {
  const xp = Core.detectImportFile({ name: 'documento.pdf', text: 'XP INVESTIMENTOS' });
  const btg = Core.detectImportFile({ name: 'documento.pdf', text: 'BTG PACTUAL' });
  assert.equal(xp.capability, 'FIXTURE_REQUIRED');
  assert.equal(btg.capability, 'FIXTURE_REQUIRED');
  assert.equal(xp.requiresReview, true);
});

test('normalização cobre datas, centavos, quantidade, identidade e fingerprint estáveis', () => {
  const a = Core.normalizeRecord(row({ date: '15/09/2026', unitPrice: 'R$ 35,50', grossValue: 'R$ 355,00' }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx', sourceRow: 4 });
  const b = Core.normalizeRecord(row(), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'renamed.xlsx', sourceRow: 4 });
  assert.equal(a.tradeDate, '2026-09-15');
  assert.equal(a.unitPriceCents, 3550);
  assert.equal(a.quantity, '10');
  assert.equal(a.identity, 'ticker:PETR4');
  assert.equal(a.fingerprint, b.fingerprint);
});

test('operações suportadas não são artificialmente reduzidas a compra/venda', () => {
  for (const operation of ['DIVIDEND', 'JCP', 'TRANSFER', 'SUBSCRIPTION', 'SPLIT', 'FEE']) {
    const normalized = Core.normalizeRecord(row({ operation }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
    assert.equal(Core.validateRecord(normalized).errors.includes('UNSUPPORTED_OPERATION'), false, operation);
  }
});

test('validação diferencia erro, warning e informação', () => {
  const invalid = Core.validateRecord(Core.normalizeRecord(row({ date: '31/02/2026' }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3' }));
  const transfer = Core.validateRecord(Core.normalizeRecord(row({ operation: 'TRANSFER' }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' }));
  const missingProvenance = Core.validateRecord(Core.normalizeRecord(row(), { sourceType: 'B3_MOVEMENTS_XLSX' }));
  assert.equal(invalid.status, 'ERROR');
  assert.equal(transfer.status, 'INFO');
  assert.equal(missingProvenance.status, 'WARNING');
});

test('provenance não registra conteúdo do documento nem PII', () => {
  const record = Core.normalizeRecord(row(), { sourceType: 'BROKERAGE_NOTE_PDF', broker: 'INTER', sourceFileName: 'nota-sanitizada.pdf', sourceReference: 'row:8' });
  assert.deepEqual(record.provenance, { broker: 'INTER', sourceType: 'BROKERAGE_NOTE_PDF', sourceDocumentType: 'BROKERAGE_NOTE_PDF', sourceFileName: 'nota-sanitizada.pdf', sourceRow: null, sourceReference: 'row:8', hasProvenance: true });
  assert.equal(JSON.stringify(record).includes('CPF'), false);
});

test('dedupe classifica exact, potential e conflict sem remoção automática', () => {
  const base = Core.normalizeRecord(row(), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
  const potential = Core.normalizeRecord(row({ unitPrice: 36 }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
  assert.equal(Core.classifyRecord(base, [base]).state, 'POSSIBLE_DUPLICATE');
  assert.equal(Core.classifyRecord(potential, [base]).state, 'POSSIBLE_DUPLICATE');
  const identified = Core.normalizeRecord(row({ sourceEventId: 'exec-1', documentId: 'DOC-1' }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
  assert.equal(Core.classifyRecord(identified, [identified]).state, 'EXACT_DUPLICATE');
  const conflict = Core.normalizeRecord(row({ sourceEventId: 'exec-1', documentId: 'DOC-1', grossValue: 400 }), { sourceType: 'B3_MOVEMENTS_XLSX', broker: 'B3', sourceFileName: 'b3.xlsx' });
  assert.equal(Core.classifyRecord(conflict, [identified]).state, 'IDENTITY_CONFLICT');
  assert.equal(Core.classifyRecord({ ...identified, sourceEventId: 'exec-2' }, [identified]).state, 'UNIQUE');
});

test('execuções idênticas sem ID permanecem em revisão no mesmo preview e entre arquivos', () => {
  const source = { name: 'movimentacoes-b3.csv', sourceType: 'CSV' };
  const row = { date: '2026-09-18', operation: 'BUY', ticker: 'PETR4', quantity: 2, unitPrice: '35,00', grossValue: '70,00', sourceRow: 2 };
  const preview = Core.buildPreview({ rows: [row, { ...row, sourceRow: 3 }], source });
  assert.equal(preview.records[0].duplicate.state, 'POSSIBLE_DUPLICATE');
  assert.equal(preview.records[1].duplicate.state, 'POSSIBLE_DUPLICATE');
  assert.equal(preview.counts.POSSIBLE_DUPLICATE, 2);
  const existing = Core.buildPreview({ rows: [row], source }).records;
  const acrossFiles = Core.buildPreview({ rows: [row], source: { ...source, name: 'renamed.csv' }, existing });
  assert.equal(acrossFiles.records[0].duplicate.state, 'POSSIBLE_DUPLICATE');
});

test('IDs de execução distintos preservam duas execuções econômicas idênticas', () => {
  const source = { name: 'execucoes.csv', headers: ['Movimentação', 'Ticker', 'Quantidade'] };
  const row = { date: '2026-09-18', operation: 'BUY', ticker: 'PETR4', quantity: 2, unitPrice: '35,00', grossValue: '70,00', documentId: 'DOC-1' };
  const preview = Core.buildPreview({ rows: [{ ...row, sourceEventId: 'exec-1' }, { ...row, sourceEventId: 'exec-2' }], source });
  assert.deepEqual(preview.records.map(record => record.duplicate.state), ['UNIQUE', 'UNIQUE']);
  assert.equal(preview.counts.UNIQUE, 2);
});

test('mesmo filename com conteúdo diferente não colapsa fingerprint', () => {
  const a = Core.buildPreview({ source: source('same.xlsx'), rows: [row()] });
  const b = Core.buildPreview({ source: source('same.xlsx'), rows: [row({ ticker: 'VALE3' })] });
  assert.notEqual(a.records[0].fingerprint, b.records[0].fingerprint);
  assert.notEqual(a.batchFingerprint, b.batchFingerprint);
});

test('preview é obrigatório, explica unsupported e não oferece atalho de confirmação', () => {
  const preview = Core.buildPreview({ source: { name: 'unknown.zip', text: 'dados' }, rows: [row()] });
  const session = Core.createSession(preview);
  assert.equal(preview.previewOnly, true);
  assert.equal(preview.financialWrite, false);
  assert.equal(Core.confirmSession(session, { confirmed: true }).reason, 'REAL_IMPORT_CONFIRMATION_NOT_AUTHORIZED');
});

test('contadores de escrita permanecem zero em todas as etapas', () => {
  const preview = Core.buildPreview({ source: source(), rows: [row()] });
  assert.deepEqual(preview.writeCounters, { detect: 0, parse: 0, normalize: 0, validate: 0, preview: 0, dedupe: 0 });
  assert.equal(preview.writeCount, 0);
});

test('arquivo vazio, malformado e operação não classificada permanecem revisáveis', () => {
  const empty = Core.buildPreview({ source: source('empty.csv'), rows: [] });
  const malformed = Core.buildPreview({ source: source(), rows: [{ ticker: 'PETR4', operation: '??' }] });
  assert.equal(empty.status, 'EMPTY');
  assert.equal(malformed.status, 'WARNING');
  assert.equal(malformed.summary.errors > 0, true);
});

test('lote grande usa uma passagem determinística e mantém identidade', () => {
  const rows = Array.from({ length: 250 }, (_, index) => row({ date: `2026-09-${String((index % 28) + 1).padStart(2, '0')}`, noteNumber: String(index) }));
  const preview = Core.buildPreview({ source: source(), rows });
  assert.equal(preview.records.length, 250);
  assert.equal(new Set(preview.records.map(item => item.fingerprint)).size, 250);
  assert.equal(preview.writeCount, 0);
});

test('registry permite adapter futuro sem alterar a autoridade do núcleo', () => {
  const registry = Core.registerParser({}, 'XP_BROKERAGE_NOTE_PDF', rows => rows, { provider: 'XP' });
  assert.equal(Core.parserFor(registry, { sourceType: 'XP_BROKERAGE_NOTE_PDF' }).provider, 'XP');
});

test('contratos de ausência continuam explícitos', () => {
  const preview = Core.buildPreview({ source: source(), rows: [{ date: '15/09/2026', operation: 'TRANSFER' }] });
  assert.equal(preview.records[0].validation.errors.includes('UNKNOWN_ASSET'), true);
  assert.equal(preview.financialWrite, false);
});

test('resultado visual não inventa deduplicação, snapshot ou laboratório sem evidência', () => {
  const html = PreviewRenderer.render({
    files: [{ name: 'synthetic-fixture.csv' }],
    result: { status: 'NO_NEW_RECORDS', fileName: 'synthetic-fixture.csv', provider: 'B3', sourceType: 'B3_MOVEMENTS_XLSX', writeCount: 0 },
    escapeText: value => String(value),
  });
  assert.match(html, /Nenhum registro novo/);
  assert.match(html, /synthetic-fixture\.csv/);
  assert.match(html, /Registros gravados<\/b> 0/);
  assert.doesNotMatch(html, /EXACT_DUPLICATE|Historical Reconstruction Lab|Snapshot|rollback/);
});

test('regressão de 768px mantém cabeçalho e navegação dentro da viewport', () => {
  const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(source, /@media\(min-width:621px\) and \(max-width:900px\)/);
  assert.match(source, /\.hdr-right\{min-width:0;max-width:52%/);
});
