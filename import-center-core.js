/* Import Center 2.0 read-only pipeline.
 * FILE -> DETECT -> PARSE -> NORMALIZE -> VALIDATE -> PREVIEW -> DEDUPE -> CONFIRM
 * Confirmation is intentionally closed here: no parser or preview writes state.
 */
(function initImportCenterCore(root, factory) {
  const foundation = root?.ImportFoundation || (typeof require === 'function' ? require('./import-foundation.js') : null);
  const api = factory(foundation);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ImportCenterCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createImportCenterCore(Foundation) {
  if (!Foundation) throw new Error('IMPORT_FOUNDATION_REQUIRED');

  const CAPABILITIES = Object.freeze({
    B3: { status: 'FULL', formats: ['XLSX', 'XLS', 'CSV'], evidence: 'B3 position, movement and income contracts in repository' },
    INTER: { status: 'FULL', formats: ['PDF'], evidence: 'Inter brokerage-note parser and deterministic fixtures in repository' },
    XP: { status: 'FIXTURE_REQUIRED', formats: ['PDF'], evidence: 'Provider detector exists; no validated sanitized layout fixture' },
    BTG: { status: 'FIXTURE_REQUIRED', formats: ['PDF'], evidence: 'Provider detector exists; no validated sanitized layout fixture' },
    UNKNOWN: { status: 'UNSUPPORTED', formats: [], evidence: 'No provider evidence' },
  });
  const PROVIDERS = Object.freeze({
    B3: { status: 'SUPPORTED', capability: 'FULL', formats: CAPABILITIES.B3.formats },
    INTER: { status: 'SUPPORTED', capability: 'FULL', formats: CAPABILITIES.INTER.formats },
    XP: { status: 'FIXTURE_REQUIRED', capability: 'FIXTURE_REQUIRED', formats: CAPABILITIES.XP.formats },
    BTG: { status: 'FIXTURE_REQUIRED', capability: 'FIXTURE_REQUIRED', formats: CAPABILITIES.BTG.formats },
    UNKNOWN: { status: 'REVIEW_REQUIRED', capability: 'UNSUPPORTED', formats: [] },
  });
  const OPERATIONS = new Set(['BUY', 'SELL', 'SUBSCRIPTION', 'TRANSFER', 'SPLIT', 'ADJUSTMENT', 'DIVIDEND', 'JCP', 'AMORTIZATION', 'FEE', 'OTHER']);
  const B3_MARKER = /\bB3\b|BOLSA|BALCAO|BRASIL\s+BOLSA/;
  const WRITE_COUNTERS = Object.freeze({ detect: 0, parse: 0, normalize: 0, validate: 0, preview: 0, dedupe: 0 });
  const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const upper = value => clean(value).toUpperCase();
  const valueOf = (row, names) => names.map(name => row?.[name]).find(value => value !== undefined && value !== null && String(value).trim() !== '');
  function moneyField(row, centsNames, decimalNames) {
    const names = [...centsNames, ...decimalNames];
    const present = names.some(name => row?.[name] !== undefined && row?.[name] !== null && String(row[name]).trim() !== '');
    if (!present) return { value: null, invalid: false, fingerprint: '' };
    const value = Foundation.eventAmountCents(row, centsNames, decimalNames);
    return { value, invalid: value === null, fingerprint: Foundation.eventAmountFingerprint(row, centsNames, decimalNames) };
  }
  function identityField(row, names, normalize = value => String(value).trim()) {
    const values = names.map(name => row?.[name])
      .filter(value => value !== undefined && value !== null && String(value).trim() !== '')
      .map(normalize);
    const unique = [...new Set(values)];
    return { value: unique.length === 1 ? unique[0] : '', present: unique.length > 0, ambiguous: unique.length > 1 };
  }
  function identityConflictsContext(field, contextValue, normalize = clean) {
    const context = normalize(contextValue);
    return Boolean(field.present && !field.ambiguous && context && field.value !== context);
  }
  function brokerField(row, contextBroker = '') {
    const values = ['broker', 'corretora', 'institution', 'instituicao'].map(name => row?.[name])
      .filter(value => value !== undefined && value !== null && String(value).trim() !== '')
      .map(value => upper(value));
    const unique = [...new Set(values)];
    const context = upper(contextBroker);
    return {
      value: unique.length === 1 ? unique[0] : context,
      ambiguous: unique.length > 1,
      conflicting: unique.length === 1 && Boolean(context) && unique[0] !== context,
    };
  }
  function canonicalFinancialEvidence(record = {}) {
    return JSON.stringify({
      unit: Number.isSafeInteger(record.unitPriceCents) ? record.unitPriceCents : null,
      gross: Number.isSafeInteger(record.grossValueCents) ? record.grossValueCents : null,
      net: Number.isSafeInteger(record.netValueCents) ? record.netValueCents : null,
      fees: Number.isSafeInteger(record.feesCents) ? record.feesCents : null,
    });
  }
  const cloneCounters = () => ({ ...WRITE_COUNTERS });

  function capabilities() { return JSON.parse(JSON.stringify(CAPABILITIES)); }

  function extension(fileName = '') {
    const match = String(fileName).toLowerCase().match(/\.([a-z0-9]+)$/);
    return match ? match[1].toUpperCase() : '';
  }

  function detectImportFile(file = {}) {
    const fileName = file.name || file.fileName || '';
    const ext = extension(fileName);
    const text = upper(file.text || file.content || '');
    const headers = (Array.isArray(file.headers) ? file.headers : []).map(upper);
    const haystack = [text, ...headers].join(' ');
    const evidence = [];
    let provider = 'UNKNOWN';
    let sourceType = 'UNKNOWN';
    let confidence = 'LOW';
    if (ext === 'PDF' && /BANCO\s+INTER|INTER\s+DTVM/.test(haystack)) {
      provider = 'INTER'; sourceType = 'BROKERAGE_NOTE_PDF'; confidence = text ? 'HIGH' : 'MEDIUM'; evidence.push('INTER');
    } else if (ext === 'PDF' && /XP\s+INVESTIMENTOS|XP\s+CORRETORA/.test(haystack)) {
      provider = 'XP'; sourceType = 'BROKERAGE_NOTE_PDF'; confidence = text ? 'HIGH' : 'MEDIUM'; evidence.push('XP');
    } else if (ext === 'PDF' && /BTG\s+PACTUAL|BTG\s+CORRETORA/.test(haystack)) {
      provider = 'BTG'; sourceType = 'BROKERAGE_NOTE_PDF'; confidence = text ? 'HIGH' : 'MEDIUM'; evidence.push('BTG');
    } else if (['XLSX', 'XLS', 'CSV'].includes(ext) && /PROVENTO|RENDIMENTO|DIVIDENDO|PAGAMENTO/.test(haystack)) {
      sourceType = 'B3_DIVIDENDS_XLSX'; provider = 'B3'; confidence = headers.length || text ? 'HIGH' : 'MEDIUM'; evidence.push('B3 income columns');
    } else if (['XLSX', 'XLS', 'CSV'].includes(ext) && /MOVIMENT|NEGOCI|OPERAC|ENTRADA|SAIDA/.test(haystack)) {
      sourceType = 'B3_MOVEMENTS_XLSX'; provider = 'B3'; confidence = headers.length || text ? 'HIGH' : 'MEDIUM'; evidence.push('B3 movement columns');
    } else if (['XLSX', 'XLS', 'CSV'].includes(ext) && B3_MARKER.test(haystack) && /POSIC|CUSTOD|QUANTIDADE/.test(haystack)) {
      sourceType = 'B3_POSITION_XLSX'; provider = 'B3'; confidence = headers.length || text ? 'HIGH' : 'MEDIUM'; evidence.push('B3 position columns');
    }
    const providerInfo = PROVIDERS[provider] || PROVIDERS.UNKNOWN;
    return {
      provider, sourceType, extension: ext, confidence, evidence,
      reason: provider === 'UNKNOWN' ? 'Nenhuma evidência de corretora ou layout conhecido.' : `${provider}: ${evidence.join(', ')}.`,
      support: providerInfo.status, capability: providerInfo.capability,
      parser: sourceType === 'BROKERAGE_NOTE_PDF' && provider === 'INTER' ? 'BrokerageProfessional.normalizeNote' : sourceType === 'UNKNOWN' ? null : 'ProtectedImportPipeline',
      requiresReview: providerInfo.status !== 'SUPPORTED' || sourceType === 'UNKNOWN',
      contentInspected: Boolean(text || headers.length),
    };
  }

  function registerParser(registry, sourceType, parser, { provider = '' } = {}) {
    if (!registry || typeof registry !== 'object' || !sourceType || typeof parser !== 'function') throw new Error('INVALID_PARSER_REGISTRATION');
    return { ...registry, [sourceType]: { parser, provider: upper(provider), sourceType } };
  }

  function parserFor(registry = {}, detection = {}) {
    const entry = registry[detection.sourceType];
    return entry && typeof entry.parser === 'function' ? entry : null;
  }

  function operationOf(row) {
    const raw = upper(valueOf(row, ['operation', 'eventType', 'classification', 'buySell', 'tipoOperacao', 'tipo']));
    if (/VENDA|SELL/.test(raw)) return 'SELL';
    if (/COMPRA|BUY/.test(raw)) return 'BUY';
    if (/DIVIDENDO|DIVIDEND|PROVENTO/.test(raw)) return 'DIVIDEND';
    if (/JCP|JUROS\s+SOBRE\s+CAPITAL/.test(raw)) return 'JCP';
    if (/SUBSCRI/.test(raw)) return 'SUBSCRIPTION';
    if (/TRANSFER/.test(raw)) return 'TRANSFER';
    if (/SPLIT|DESDOBR/.test(raw)) return 'SPLIT';
    if (/AJUST|BONIFIC/.test(raw)) return 'ADJUSTMENT';
    if (/AMORT/.test(raw)) return 'AMORTIZATION';
    if (/TAXA|FEE|CORRETAGEM/.test(raw)) return 'FEE';
    return raw || 'OTHER';
  }

  function normalizeRecord(row = {}, context = {}) {
    const operation = operationOf(row);
    const tickerField = identityField(row, ['ticker', 'symbol', 'codigo', 'codigoNegociacao'], upper);
    const assetField = identityField(row, ['assetId', 'idAtivo']);
    const ticker = tickerField.ambiguous ? '' : tickerField.value;
    const tradeDate = Foundation.normalizeDate(valueOf(row, ['tradeDate', 'date', 'data', 'Data', 'dataPregao', 'paymentDate']));
    const quantity = Foundation.normalizeQuantity(valueOf(row, ['quantity', 'qty', 'quantidade']));
    const unitMoney = moneyField(row, ['unitPriceCents', 'unit_price_cents'], ['unitPrice', 'price', 'preco', 'precoUnitario']);
    const grossMoney = moneyField(row, ['grossValueCents', 'gross_value_cents'], ['grossValue', 'gross', 'total', 'valor', 'valorOperacao', 'value']);
    const netMoney = moneyField(row, ['netValueCents', 'net_value_cents'], ['netValue', 'net']);
    const feesMoney = moneyField(row, ['feesCents', 'fees_cents'], ['fees', 'feesTotal', 'taxas', 'corretagem']);
    const documentField = identityField(row, ['documentId', 'documentIdentity']);
    const noteField = identityField(row, ['noteNumber', 'numeroNota']);
    const eventField = identityField(row, ['sourceEventId', 'sourceExecutionId', 'executionId', 'tradeId', 'transactionId', 'eventId']);
    const sequenceField = identityField(row, ['executionSequence', 'execution_sequence', 'sequence', 'sequencia']);
    const accountField = identityField(row, ['accountId', 'account_id', 'accountNumber', 'account_number', 'contaId', 'numeroConta']);
    const broker = brokerField(row, context.broker);
    const identityErrors = [
      documentField.ambiguous && 'AMBIGUOUS_DOCUMENT_ID',
      noteField.ambiguous && 'AMBIGUOUS_NOTE_NUMBER',
      assetField.ambiguous && 'AMBIGUOUS_ASSET_ID',
      tickerField.ambiguous && 'AMBIGUOUS_TICKER',
      identityConflictsContext(documentField, context.documentId) && 'CONFLICTING_DOCUMENT_ID',
      identityConflictsContext(noteField, context.noteNumber) && 'CONFLICTING_NOTE_NUMBER',
      eventField.ambiguous && 'AMBIGUOUS_SOURCE_EVENT_ID',
      sequenceField.ambiguous && 'AMBIGUOUS_EXECUTION_SEQUENCE',
      accountField.ambiguous && 'AMBIGUOUS_ACCOUNT_ID',
      identityConflictsContext(eventField, context.sourceEventId) && 'CONFLICTING_SOURCE_EVENT_ID',
      identityConflictsContext(accountField, context.accountId, value => String(value ?? '').trim()) && 'CONFLICTING_ACCOUNT_ID',
      broker.ambiguous && 'AMBIGUOUS_BROKER',
      broker.conflicting && 'CONFLICTING_BROKER',
    ].filter(Boolean);
    const sourceRowRaw = context.sourceRow ?? row.sourceRow;
    const normalized = {
      tradeDate, settlementDate: Foundation.normalizeDate(valueOf(row, ['settlementDate', 'dataLiquidacao'])),
      ticker, operation, quantity, unitPriceCents: unitMoney.value, grossValueCents: grossMoney.value,
      moneyErrors: [unitMoney.invalid && 'INVALID_UNIT_PRICE_CENTS', grossMoney.invalid && 'INVALID_GROSS_VALUE_CENTS', netMoney.invalid && 'INVALID_NET_VALUE_CENTS', feesMoney.invalid && 'INVALID_FEES_CENTS'].filter(Boolean),
      netValueCents: netMoney.value, feesCents: feesMoney.value,
      broker: broker.value,
      assetId: assetField.ambiguous ? '' : assetField.value,
      isin: String(valueOf(row, ['isin']) ?? '').trim(),
      documentId: documentField.ambiguous ? '' : (documentField.present ? documentField.value : clean(context.documentId)),
      noteNumber: noteField.ambiguous ? '' : (noteField.present ? noteField.value : clean(context.noteNumber)),
      sourceEventId: eventField.ambiguous ? '' : (eventField.present ? eventField.value : clean(context.sourceEventId)),
      executionSequence: sequenceField.ambiguous ? '' : (sequenceField.present ? sequenceField.value : ''),
      accountId: accountField.ambiguous ? '' : (accountField.present ? accountField.value : String(context.accountId ?? '').trim()),
      sourceType: context.sourceType || 'UNKNOWN', sourceId: clean(context.sourceId ?? row.sourceId),
      sourceDocumentType: clean(context.sourceDocumentType || row.sourceDocumentType || context.sourceType || 'UNKNOWN'),
      market: clean(valueOf(row, ['market', 'marketType'])),
      sourceRow: Number.isFinite(Number(sourceRowRaw)) ? Number(sourceRowRaw) : null,
      sourceRowExplicit: context.sourceRowExplicit === true || row.sourceRow !== undefined,
      identityErrors,
      financialEvidence: JSON.stringify({ unit: unitMoney.fingerprint, gross: grossMoney.fingerprint, net: netMoney.fingerprint, fees: feesMoney.fingerprint }),
    };
    normalized.identity = Foundation.resolveExactIdentity({ assetId: normalized.assetId, isin: normalized.isin, ticker });
    if (!normalized.moneyErrors.length) normalized.financialEvidence = canonicalFinancialEvidence(normalized);
    normalized.sourceFileName = clean(context.sourceFileName || row.sourceFileName);
    normalized.provenance = {
      broker: normalized.broker || 'UNKNOWN', sourceType: normalized.sourceType, sourceDocumentType: normalized.sourceDocumentType,
      sourceFileName: clean(context.sourceFileName || row.sourceFileName), sourceRow: normalized.sourceRow,
      sourceReference: clean(context.sourceReference || row.sourceReference), hasProvenance: Boolean(normalized.broker && normalized.sourceType && (context.sourceFileName || row.sourceFileName || context.sourceReference || normalized.noteNumber || normalized.documentId)),
    };
    normalized.fingerprint = Foundation.eventFingerprint({
      ...row, source: normalized.sourceType, eventType: normalized.operation, date: normalized.tradeDate, tradeDate: normalized.tradeDate,
      settlementDate: normalized.settlementDate, ticker: normalized.ticker, quantity: normalized.quantity, broker: normalized.broker,
      assetId: normalized.assetId, isin: normalized.isin, unitPriceCents: normalized.unitPriceCents, grossValueCents: normalized.grossValueCents,
      netValueCents: normalized.netValueCents, feesCents: normalized.feesCents, documentId: normalized.documentId, noteNumber: normalized.noteNumber,
      sourceEventId: normalized.sourceEventId, market: normalized.market, financialEvidence: normalized.financialEvidence,
      accountId: normalized.accountId,
    });
    return normalized;
  }

  function validateRecord(record = {}) {
    const errors = [];
    const warnings = [];
    const info = [];
    if (record.moneyErrors?.length) errors.push(...record.moneyErrors);
    if (record.identityErrors?.length) errors.push(...record.identityErrors);
    if (!record.tradeDate) errors.push('INVALID_TRADE_DATE');
    if (!record.identity && !['FEE', 'OTHER'].includes(record.operation)) errors.push('UNKNOWN_ASSET');
    if (!OPERATIONS.has(record.operation)) errors.push('UNSUPPORTED_OPERATION');
    if (['BUY', 'SELL', 'SUBSCRIPTION'].includes(record.operation) && (!record.quantity || Number(record.quantity) <= 0)) errors.push('INVALID_QUANTITY');
    if (['DIVIDEND', 'JCP', 'AMORTIZATION'].includes(record.operation) && record.quantity !== '' && record.quantity !== null && record.quantity !== undefined && Number(record.quantity) < 0) errors.push('INVALID_QUANTITY');
    if (['BUY', 'SELL'].includes(record.operation) && (record.unitPriceCents === null || record.unitPriceCents < 0)) errors.push('INVALID_UNIT_PRICE');
    if (['BUY', 'SELL', 'DIVIDEND', 'JCP', 'FEE', 'AMORTIZATION'].includes(record.operation) && (record.grossValueCents === null || record.grossValueCents < 0)) errors.push('INVALID_GROSS_VALUE');
    if (!record.provenance?.hasProvenance) warnings.push('MISSING_PROVENANCE');
    if (record.operation === 'OTHER') warnings.push('UNCLASSIFIED_OPERATION');
    if (record.operation === 'TRANSFER') info.push('TRANSFER_DOES_NOT_CHANGE_VALUATION');
    if (record.operation === 'DIVIDEND' || record.operation === 'JCP') info.push('REFERENCE_INCOME_REQUIRES_AUTHORITY_REVIEW');
    return { valid: errors.length === 0, status: errors.length ? 'ERROR' : warnings.length ? 'WARNING' : info.length ? 'INFO' : 'OK', errors, warnings, info };
  }

  function tradeIdentity(record = {}) {
    return [record.tradeDate, record.settlementDate, record.operation, record.identity, record.quantity, record.unitPriceCents, record.grossValueCents, record.netValueCents, record.feesCents, upper(record.broker), record.accountId, record.documentId, record.noteNumber].join('|');
  }

  function sourceEventIdentity(record = {}) {
    if (record.identityErrors?.length) return '';
    const source = record.sourceType || record.source;
    const broker = record.broker || record.institution;
    if (/BROKER(?:AGE)?_NOTE/.test(upper(source))) {
      if (!record.noteNumber || !record.tradeDate) return '';
      return Foundation.sourceEventIdentity({
        source, broker, noteNumber: record.noteNumber, tradeDate: record.tradeDate,
        eventType: record.operation, assetId: record.assetId, isin: record.isin, ticker: record.ticker,
        quantity: record.quantity, accountId: record.accountId, sourceEventId: record.sourceEventId, executionSequence: record.executionSequence,
      }, { kind: 'NOTE' });
    }
    return Foundation.sourceEventIdentity({ source, broker, accountId: record.accountId, documentId: record.documentId, sourceEventId: record.sourceEventId });
  }

  function canonicalRecord(record = {}) {
    if (!record || typeof record !== 'object') return {};
    const inheritedIdentityErrors = Array.isArray(record.identityErrors) ? record.identityErrors : [];
    const inheritedMoneyErrors = Array.isArray(record.moneyErrors) ? record.moneyErrors : [];
    const normalized = normalizeRecord(record, {
      sourceType: record.sourceType || record.source,
      broker: record.broker || record.institution,
      accountId: valueOf(record, ['accountId', 'account_id', 'accountNumber', 'account_number', 'contaId', 'numeroConta']),
      noteNumber: record.noteNumber,
      documentId: record.documentId,
      sourceRow: record.sourceRow ?? record.provenance?.sourceRow,
      sourceRowExplicit: record.sourceRowExplicit === true,
    });
    const identityErrors = [...new Set([...inheritedIdentityErrors, ...normalized.identityErrors])];
    const moneyErrors = [...new Set([...inheritedMoneyErrors, ...normalized.moneyErrors])];
    const merged = { ...normalized, identityErrors, moneyErrors };
    if (identityErrors.includes('AMBIGUOUS_DOCUMENT_ID')) merged.documentId = '';
    if (identityErrors.includes('AMBIGUOUS_NOTE_NUMBER')) merged.noteNumber = '';
    if (identityErrors.includes('AMBIGUOUS_ASSET_ID')) merged.assetId = '';
    if (identityErrors.includes('AMBIGUOUS_TICKER')) merged.ticker = '';
    merged.identity = Foundation.resolveExactIdentity({ assetId: merged.assetId, isin: merged.isin, ticker: merged.ticker });
    if (identityErrors.includes('AMBIGUOUS_SOURCE_EVENT_ID')) merged.sourceEventId = '';
    if (identityErrors.includes('AMBIGUOUS_BROKER')) merged.broker = '';
    merged.financialEvidence = moneyErrors.length
      ? (record.financialEvidence || normalized.financialEvidence)
      : canonicalFinancialEvidence(merged);
    merged.fingerprint = Foundation.eventFingerprint({
      ...merged, date: merged.tradeDate, settlementDate: merged.settlementDate,
      documentId: merged.documentId, noteNumber: merged.noteNumber, sourceEventId: merged.sourceEventId,
      market: merged.market, financialEvidence: merged.financialEvidence,
    });
    if (record.id !== undefined) merged.id = record.id;
    if (record.importRecordId !== undefined) merged.importRecordId = record.importRecordId;
    return merged;
  }

  function similarKey(record = {}) {
    return [record.tradeDate, record.operation, record.identity, record.quantity, upper(record.broker), record.accountId, record.documentId, record.noteNumber].map(value => String(value ?? '').trim()).join('|');
  }

  function sameContent(left = {}, right = {}) {
    return Boolean(left.fingerprint && right.fingerprint)
      && String(left.fingerprint) === String(right.fingerprint)
      && tradeIdentity(left) === tradeIdentity(right);
  }

  function blockingEvidence(record = {}) {
    if (record.moneyErrors?.length || record.identityErrors?.length) return true;
    const validation = validateRecord(record);
    return !validation.valid;
  }

  function classifyRecord(record, existing = []) {
    const candidate = canonicalRecord(record);
    const rows = (Array.isArray(existing) ? existing : []).map(canonicalRecord);
    if (blockingEvidence(candidate)) return { state: 'REVIEW_REQUIRED', matchedId: null };
    const eventId = sourceEventIdentity(candidate);
    if (eventId) {
      const identified = rows.filter(item => sourceEventIdentity(item) === eventId);
      const invalidMatch = identified.some(item => blockingEvidence(item));
      if (invalidMatch) return { state: 'REVIEW_REQUIRED', matchedId: null };
      if (identified.length) {
        const same = identified.every(item => sameContent(item, candidate));
        const state = same ? 'EXACT_DUPLICATE' : 'IDENTITY_CONFLICT';
        return { state, matchedId: identified[0].id ?? identified[0].importRecordId ?? null };
      }
    }
    const similar = rows.find(item => similarKey(item) === similarKey(candidate) && (!eventId || !sourceEventIdentity(item)));
    if (similar) return { state: blockingEvidence(similar) ? 'REVIEW_REQUIRED' : 'POSSIBLE_DUPLICATE', matchedId: similar.id ?? similar.importRecordId ?? null };
    return { state: 'UNIQUE', matchedId: null };
  }

  function createDedupeIndex(existing = []) {
    const index = { identified: new Map(), similar: new Map() };
    (Array.isArray(existing) ? existing : []).map(canonicalRecord).forEach(item => {
      const eventId = sourceEventIdentity(item);
      if (eventId) {
        if (!index.identified.has(eventId)) index.identified.set(eventId, []);
        index.identified.get(eventId).push(item);
      }
      const key = similarKey(item);
      if (!index.similar.has(key)) index.similar.set(key, []);
      index.similar.get(key).push(item);
    });
    return index;
  }

  function classifyIndexed(record, index) {
    if (blockingEvidence(record)) return { state: 'REVIEW_REQUIRED', matchedId: null };
    const eventId = sourceEventIdentity(record);
    const identified = eventId ? index.identified.get(eventId) : null;
    const similar = (index.similar.get(similarKey(record)) || []).find(item => !eventId || !sourceEventIdentity(item));
    if (identified?.length) {
      const invalid = identified.some(item => blockingEvidence(item));
      const same = identified.every(item => sameContent(item, record));
      if (invalid) return { state: 'REVIEW_REQUIRED', matchedId: null };
      const state = same ? 'EXACT_DUPLICATE' : 'IDENTITY_CONFLICT';
      return { state, matchedId: identified[0].id ?? identified[0].importRecordId ?? null };
    }
    if (similar) return { state: blockingEvidence(similar) ? 'REVIEW_REQUIRED' : 'POSSIBLE_DUPLICATE', matchedId: similar.id ?? similar.importRecordId ?? null };
    return { state: 'UNIQUE', matchedId: null };
  }

  function addToDedupeIndex(record, index) {
    const eventId = sourceEventIdentity(record);
    if (eventId) {
      if (!index.identified.has(eventId)) index.identified.set(eventId, []);
      index.identified.get(eventId).push(record);
    }
    const key = similarKey(record);
    if (!index.similar.has(key)) index.similar.set(key, []);
    index.similar.get(key).push(record);
  }

  function batchFingerprint(records = [], detection = {}) {
    return Foundation.sourceFingerprint({ sourceType: detection.sourceType, broker: detection.provider, rows: records.map(record => ({ ...record, source: detection.sourceType, fileName: '' })) });
  }

  function buildPreview({ rows = [], source = {}, existing = [] } = {}) {
    const detection = source.detection || detectImportFile(source);
    const safeRows = Array.isArray(rows) ? rows : [];
    const normalized = safeRows.map((row, index) => {
      const sourceRow = row.sourceRow ?? row.provenance?.sourceRow ?? index + 1;
      const sourceRowExplicit = row.sourceRowExplicit === true || row.sourceRow !== undefined
        || (row.provenance?.sourceRow !== undefined && row.provenance?.sourceRow !== null);
      return normalizeRecord(row, { sourceType: detection.sourceType, sourceId: source.sourceId, sourceFileName: source.name || source.fileName, sourceDocumentType: source.sourceDocumentType, sourceRow, sourceRowExplicit, broker: detection.provider, noteNumber: source.noteNumber, documentId: source.documentId, accountId: source.accountId });
    });
    const dedupeIndex = createDedupeIndex(existing);
    const batchCounts = new Map();
    const batchGroups = new Map();
    normalized.forEach(record => {
      const key = similarKey(record);
      batchCounts.set(key, (batchCounts.get(key) || 0) + 1);
      const eventId = sourceEventIdentity(record);
      if (!eventId) return;
      if (!batchGroups.has(eventId)) batchGroups.set(eventId, []);
      batchGroups.get(eventId).push(record);
    });
    const identifiedStates = new Map();
    for (const [eventId, group] of batchGroups.entries()) {
      if (group.some(record => blockingEvidence(record))) {
        group.forEach(record => identifiedStates.set(record, { state: 'REVIEW_REQUIRED', matchedId: null }));
        continue;
      }
      const fingerprints = new Set(group.map(record => record.fingerprint));
      if (fingerprints.size > 1) {
        group.forEach(record => identifiedStates.set(record, { state: 'IDENTITY_CONFLICT', matchedId: null }));
        continue;
      }
      if (group.length === 1) continue;
      const sourceRows = group.map(record => record.provenance?.sourceRow);
      const stableRows = group.every(record => record.sourceRowExplicit === true) && new Set(sourceRows).size === group.length;
      const existing = dedupeIndex.identified.get(eventId) || [];
      if (existing.some(item => blockingEvidence(item))) {
        group.forEach(record => identifiedStates.set(record, { state: 'REVIEW_REQUIRED', matchedId: null }));
        continue;
      }
      if (!stableRows) {
        group.forEach(record => identifiedStates.set(record, { state: 'POSSIBLE_DUPLICATE', matchedId: null }));
        continue;
      }
      // A shared event ID does not prove that distinct source rows are one execution.
      group.forEach(record => identifiedStates.set(record, { state: 'POSSIBLE_DUPLICATE', matchedId: null }));
    }
    const records = normalized.map(record => {
      const key = similarKey(record);
      const eventId = sourceEventIdentity(record);
      let duplicate;
      if (eventId) duplicate = identifiedStates.get(record) || classifyIndexed(record, dedupeIndex);
      else {
        const indexed = classifyIndexed(record, dedupeIndex);
        duplicate = indexed.state === 'REVIEW_REQUIRED' ? indexed
          : batchCounts.get(key) > 1 ? { state: 'POSSIBLE_DUPLICATE', matchedId: null } : indexed;
      }
      if (duplicate.state === 'UNIQUE') addToDedupeIndex(record, dedupeIndex);
      const validation = validateRecord(record);
      if (!validation.valid) duplicate = { state: 'REVIEW_REQUIRED', matchedId: null };
      return { ...record, validation, duplicate };
    });
    const counts = records.reduce((acc, record) => {
      const state = !record.validation.valid ? 'REVIEW_REQUIRED' : record.duplicate.state;
      acc[state] = (acc[state] || 0) + 1; return acc;
    }, { UNIQUE: 0, EXACT_DUPLICATE: 0, POSSIBLE_DUPLICATE: 0, PROBABLE_DUPLICATE: 0, IDENTITY_CONFLICT: 0, REVIEW_REQUIRED: 0 });
    const status = !safeRows.length ? 'EMPTY' : detection.provider === 'UNKNOWN' ? 'REVIEW_REQUIRED' : counts.REVIEW_REQUIRED || counts.IDENTITY_CONFLICT ? 'WARNING' : 'READY_FOR_REVIEW';
    return {
      detection, records, counts, status, batchFingerprint: batchFingerprint(records, detection),
      summary: { total: records.length, valid: records.filter(row => row.validation.valid).length, warnings: records.filter(row => row.validation.warnings.length).length, errors: records.filter(row => !row.validation.valid).length, duplicates: counts.EXACT_DUPLICATE, potentialDuplicates: counts.POSSIBLE_DUPLICATE + counts.PROBABLE_DUPLICATE, conflicts: counts.IDENTITY_CONFLICT, unsupported: detection.capability === 'UNSUPPORTED' || detection.capability === 'FIXTURE_REQUIRED' ? records.length : 0 },
      writeCount: 0, writeCounters: cloneCounters(), requiresConfirmation: true, autoConfirm: false, financialWrite: false, previewOnly: true,
    };
  }

  function createSession(preview, { sessionId = '', createdAt = new Date().toISOString() } = {}) {
    return { sessionId: sessionId || `import-${Foundation.sourceFingerprint({ rows: preview?.records || [], sourceType: 'IMPORT_CENTER_SESSION' })}`, createdAt, preview, status: 'PREVIEW_ONLY', confirmedAt: null };
  }

  function confirmSession(session, { confirmed = false } = {}) {
    if (!session?.preview) throw new Error('IMPORT_PREVIEW_REQUIRED');
    if (!confirmed) return { ...session, status: 'CONFIRMATION_REQUIRED', writeCount: 0, financialWrite: false };
    return { ...session, status: 'CONFIRMATION_BLOCKED', confirmedAt: null, writeCount: 0, financialWrite: false, reason: 'REAL_IMPORT_CONFIRMATION_NOT_AUTHORIZED' };
  }

  return { PROVIDERS, OPERATIONS, capabilities, detectImportFile, registerParser, parserFor, normalizeRecord, validateRecord, tradeIdentity, classifyRecord, batchFingerprint, buildPreview, createSession, confirmSession };
});
