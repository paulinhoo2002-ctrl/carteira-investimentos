// Projeção financeira candidate tipada, determinística e sem persistência.
(function (root) {
  'use strict';

  const VERSION = '1.0.0';
  const RECORD_DOMAINS = [
    'currentPositions', 'transactionHistory', 'incomeHistory', 'fixedIncomeEvents',
    'historicalArchive', 'custodyHistory', 'corporateEvents', 'importAudit',
    'manualFixedIncomeArchive', 'manualOverrides', 'assetLineage'
  ];

  function fieldValue(data, pointer) {
    const keys = pointer.slice(1).split('/').map(key => key.replace(/~1/g, '/').replace(/~0/g, '~'));
    let value = data;
    for (const key of keys) {
      if (!value || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value, key)) return { present: false };
      value = value[key];
    }
    return { present: true, value };
  }

  function hasKnownField(record, pointer, types, units) {
    const field = fieldValue(record.data, pointer);
    const annotations = (record.fieldSemantics || []).filter(item => item.path === pointer);
    if (annotations.length > 1) return { valid: false, reason: 'DUPLICATE_FIELD_SEMANTICS' };
    const annotation = annotations[0];
    if (!field.present) return { valid: false, reason: 'FIELD_ABSENT' };
    if (!annotation || annotation.status !== 'KNOWN' || !types.includes(annotation.observedType) || !units.includes(annotation.unit) ||
        typeof annotation.evidence !== 'string' || !annotation.evidence.trim()) {
      return { valid: false, reason: 'FIELD_SEMANTICS_UNPROVEN' };
    }
    const actualType = field.value === null ? 'null' : Array.isArray(field.value) ? 'array' : typeof field.value;
    if (actualType !== annotation.observedType) return { valid: false, reason: 'OBSERVED_TYPE_MISMATCH' };
    if (actualType === 'number' && !Number.isFinite(field.value)) return { valid: false, reason: 'NON_FINITE_NUMBER' };
    return { valid: true, value: field.value, unit: annotation.unit };
  }

  function stableRecordIdentity(record) {
    const identity = record?.identity;
    const sourceId = record?.provenance?.sourceRecordId;
    const dataId = record?.data?.id;
    const identityValue = String(identity?.value || '').trim().toUpperCase();
    const ticker = String(record?.data?.ticker || '').trim().toUpperCase();
    const scheme = String(identity?.scheme || '').trim().toLowerCase();
    return identity?.status === 'KNOWN' && typeof identity.scheme === 'string' && identity.scheme.length > 0 &&
      typeof identity.value === 'string' && identity.value.length > 0 &&
      !/(^|[-_ ])(?:ticker|symbol|normalized[-_ ]?name)(?:$|[-_ ])/i.test(scheme) &&
      !(ticker && identityValue === ticker) &&
      sourceId === identity.value && dataId === identity.value;
  }

  function hasStableAssetReference(record) {
    const checked = hasKnownField(record, '/assetIdentity', ['object'], ['NOT_APPLICABLE']);
    if (!checked.valid) return false;
    const identity = checked.value;
    const scheme = String(identity?.scheme || '').trim().toLowerCase();
    const value = String(identity?.value || '').trim().toUpperCase();
    const ticker = String(record?.data?.ticker || '').trim().toUpperCase();
    return identity?.status === 'KNOWN' && scheme.length > 0 && value.length > 0 &&
      !/(^|[-_ ])(?:ticker|symbol|normalized[-_ ]?name)(?:$|[-_ ])/i.test(scheme) &&
      !(ticker && value === ticker);
  }

  function normalizedRuntimeType(value) {
    if (typeof root.normalizeType === 'function') return root.normalizeType(value, '');
    const key = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9]+/gi, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
    if (key === 'RENDA FIXA') return 'Renda Fixa';
    if (key === 'TESOURO DIRETO') return 'Tesouro Direto';
    return String(value || '').trim();
  }

  function isFixedIncomeType(value) {
    return ['Renda Fixa', 'Tesouro Direto'].includes(normalizedRuntimeType(value));
  }

  function sourceReference(domain, index) { return { pointer: `/content/${domain}/records/${index}` }; }
  function identityValue(identity) { return identity ? { status: identity.status, scheme: identity.scheme, value: identity.value } : null; }
  function provenanceValue(value) {
    return value ? { sourceDomain: value.sourceDomain, sourceRecordId: value.sourceRecordId, sourceArtifactSha256: value.sourceArtifactSha256 } : null;
  }

  function pendingReason(record, completeness) {
    if (completeness !== 'COMPLETE') return `DOMAIN_${completeness}`;
    if (record.identity?.status !== 'KNOWN') return 'SOURCE_IDENTITY_UNKNOWN';
    if (record.reconciliationState?.status === 'PENDING' || record.reconciliationState?.status === 'UNKNOWN') {
      return `RECONCILIATION_${record.reconciliationState.status}`;
    }
    return null;
  }

  function projectPosition(record, index, completeness, wallets) {
    const reasons = [];
    const baseReason = pendingReason(record, completeness);
    if (baseReason) reasons.push(baseReason);
    // Schema v1.x has no canonical as-of field for the current-position snapshot.
    reasons.push('CURRENT_POSITION_SNAPSHOT_DATE_UNAVAILABLE');
    if (!stableRecordIdentity(record)) reasons.push('ASSET_IDENTITY_NOT_BOUND_TO_SOURCE_RECORD');
    const walletId = record.data?.walletId;
    const walletKnown = typeof walletId === 'string' && wallets.some(wallet => wallet?.id === walletId);
    if (!walletKnown) reasons.push('WALLET_SCOPE_UNPROVEN');
    if (typeof record.data?.ticker !== 'string' || !record.data.ticker.trim()) reasons.push('DISPLAY_TICKER_UNAVAILABLE');
    if (typeof record.data?.type !== 'string' || !record.data.type.trim()) reasons.push('ASSET_TYPE_UNAVAILABLE');

    const quantity = hasKnownField(record, '/qty', ['number'], ['SHARE', 'UNIT']);
    const averagePrice = hasKnownField(record, '/avg_price', ['number'], ['BRL_PER_UNIT']);
    if (!quantity.valid) reasons.push(`QUANTITY_${quantity.reason}`);
    if (!averagePrice.valid) reasons.push(`AVERAGE_PRICE_${averagePrice.reason}`);

    const runtimeAsset = reasons.length ? null : {
      id: record.data.id,
      ticker: record.data.ticker,
      type: record.data.type,
      qty: quantity.value,
      avg_price: averagePrice.value,
    };
    if (runtimeAsset && isFixedIncomeType(record.data.type)) {
      const applied = hasKnownField(record, '/rf_applied_value', ['number'], ['BRL']);
      const gross = hasKnownField(record, '/rf_gross_value', ['number'], ['BRL']);
      const liquid = hasKnownField(record, '/rf_liquid_value', ['number'], ['BRL']);
      if (!applied.valid || applied.value <= 0) reasons.push('FIXED_INCOME_APPLIED_VALUE_UNPROVEN');
      if (!(gross.valid && gross.value > 0) && !(liquid.valid && liquid.value > 0)) reasons.push('FIXED_INCOME_GROSS_OR_LIQUID_BALANCE_UNPROVEN');
      if (reasons.length) return {
        source: sourceReference('currentPositions', index), identity: identityValue(record.identity), provenance: provenanceValue(record.provenance),
        runtimeAsset: null, manualSettings: {}, status: 'PENDING', reasons,
      };
      runtimeAsset.rf_applied_value = applied.value;
      if (gross.valid && gross.value > 0) runtimeAsset.rf_gross_value = gross.value;
      if (liquid.valid && liquid.value > 0) runtimeAsset.rf_liquid_value = liquid.value;
    }
    if (runtimeAsset) {
      for (const key of ['institution', 'broker', 'brokerage', 'custodian']) {
        if (!Object.prototype.hasOwnProperty.call(record.data || {}, key)) continue;
        const value = record.data[key];
        if (value === null || typeof value === 'string') runtimeAsset[key] = value;
        else reasons.push(`SOURCE_${key.toUpperCase()}_LABEL_INVALID`);
      }
      if (reasons.length) return {
        source: sourceReference('currentPositions', index), identity: identityValue(record.identity), provenance: provenanceValue(record.provenance),
        runtimeAsset: null, manualSettings: {}, status: 'PENDING', reasons,
      };
    }
    const optionalFields = [
      ['current_price', '/current_price'],
      ['target_price', '/target_price'],
      ['priceCeiling', '/priceCeiling']
    ];
    const preservedManualSettings = {};
    if (runtimeAsset) {
      for (const [runtimeName, pointer] of optionalFields) {
        if (runtimeName === 'current_price' && isFixedIncomeType(record.data.type)) continue;
        const source = fieldValue(record.data, pointer);
        if (!source.present) continue;
        const checked = hasKnownField(record, pointer, ['number'], ['BRL_PER_UNIT']);
        if (checked.valid) runtimeAsset[runtimeName] = checked.value;
        else if (runtimeName !== 'current_price') preservedManualSettings[runtimeName] = { status: 'PENDING', source: sourceReference('currentPositions', index), pointer: `/data/${runtimeName}`, reason: checked.reason };
      }
    } else {
      for (const key of ['target_price', 'priceCeiling']) {
        if (Object.prototype.hasOwnProperty.call(record.data || {}, key)) {
          const checked = hasKnownField(record, `/${key}`, ['number'], ['BRL_PER_UNIT']);
          preservedManualSettings[key] = checked.valid
            ? { status: 'CANDIDATE_VALUE_REVIEW_REQUIRED', value: checked.value, source: sourceReference('currentPositions', index), pointer: `/data/${key}` }
            : { status: 'PENDING', source: sourceReference('currentPositions', index), pointer: `/data/${key}`, reason: checked.reason };
        }
      }
    }
    return {
      source: sourceReference('currentPositions', index),
      identity: identityValue(record.identity),
      provenance: provenanceValue(record.provenance),
      targetWalletId: walletKnown ? walletId : null,
      runtimeAsset,
      manualSettings: preservedManualSettings,
      status: runtimeAsset ? 'MAPPED_CANDIDATE_ONLY' : 'PENDING',
      reasons,
    };
  }

  function classifyTransaction(record, index, completeness) {
    const reasons = [];
    const baseReason = pendingReason(record, completeness);
    if (baseReason) reasons.push(baseReason);
    if (!stableRecordIdentity(record)) reasons.push('MOVEMENT_IDENTITY_NOT_BOUND_TO_SOURCE_RECORD');
    if (!hasStableAssetReference(record)) reasons.push('MOVEMENT_ASSET_IDENTITY_UNPROVEN');
    if (record.institutionContext?.stableInstitutionIdentity?.status !== 'KNOWN') reasons.push('INSTITUTION_IDENTITY_UNKNOWN');
    const operation = hasKnownField(record, '/operation', ['string'], ['NOT_APPLICABLE']);
    const quantity = hasKnownField(record, '/qty', ['number'], ['SHARE', 'UNIT']);
    const price = hasKnownField(record, '/price', ['number'], ['BRL_PER_UNIT']);
    const date = hasKnownField(record, '/date', ['string'], ['DATE_ONLY']);
    if (!operation.valid) reasons.push(`OPERATION_${operation.reason}`);
    else if (!['compra', 'venda'].includes(operation.value)) reasons.push('UNSUPPORTED_OR_AMBIGUOUS_OPERATION');
    if (!quantity.valid) reasons.push(`QUANTITY_${quantity.reason}`);
    if (!price.valid) reasons.push(`UNIT_PRICE_${price.reason}`);
    if (!date.valid) reasons.push(`DATE_${date.reason}`);
    return {
      source: sourceReference('transactionHistory', index),
      identity: identityValue(record.identity),
      provenance: provenanceValue(record.provenance),
      institutionContext: projectInstitutionContext(record.institutionContext),
      operation: operation.valid && ['compra', 'venda'].includes(operation.value) ? operation.value : null,
      status: reasons.length ? 'PENDING' : 'MAPPED_MOVEMENT_CANDIDATE_ONLY',
      reasons,
    };
  }

  function projectInstitutionContext(context) {
    if (!context) return null;
    const sourceLabels = {};
    for (const key of ['institution', 'broker', 'brokerage', 'custodian']) {
      if (Object.prototype.hasOwnProperty.call(context.sourceLabels || {}, key)) sourceLabels[key] = context.sourceLabels[key];
    }
    const identity = value => value ? {
      status: value.status,
      scheme: value.scheme,
      value: value.value,
      ...(value.reason ? { reason: value.reason } : {}),
    } : null;
    const label = value => value ? {
      status: value.status,
      value: value.value,
      ...(value.reason ? { reason: value.reason } : {}),
    } : null;
    return {
      sourceLabels,
      stableInstitutionIdentity: identity(context.stableInstitutionIdentity),
      normalizedInstitutionKey: context.normalizedInstitutionKey ?? null,
      accountIdentity: identity(context.accountIdentity),
      custodyIdentity: identity(context.custodyIdentity),
      displayGroup: label(context.displayGroup),
    };
  }

  function buildSourceRecordIndex(content) {
    const index = new Map();
    for (const domain of RECORD_DOMAINS) {
      for (const [recordIndex, record] of (content[domain]?.records || []).entries()) {
        const id = record.provenance?.sourceRecordId || record.identity?.value;
        if (typeof id !== 'string' || !id) continue;
        const matches = index.get(id) || [];
        matches.push(sourceReference(domain, recordIndex));
        index.set(id, matches);
      }
    }
    return index;
  }

  function eventTrace(record, domain, index, sourceRecordIndex) {
    const pairId = record.transferLink?.pairRecordId;
    const pairMatches = typeof pairId === 'string' ? (sourceRecordIndex.get(pairId) || []) : [];
    const eventType = record.data?.eventType ?? record.data?.operation ?? null;
    const linkedCustodyTransfer = eventType === 'CUSTODY_TRANSFER' && pairMatches.length === 1 &&
      record.transferLink?.transferId && record.transferLink?.role;
    return {
      source: sourceReference(domain, index),
      sourceIdentity: identityValue(record.identity),
      provenance: provenanceValue(record.provenance),
      economicEvent: { status: typeof eventType === 'string' && eventType ? 'KNOWN' : 'UNKNOWN', type: eventType },
      relatedEvents: pairMatches.map(reference => ({ ...reference, relation: 'EXPLICIT_TRANSFER_PAIR' })),
      relationStatus: pairId ? (pairMatches.length === 1 ? 'LINKED_EXPLICITLY' : pairMatches.length ? 'AMBIGUOUS' : 'UNRESOLVED') : 'NOT_DECLARED',
      destinationDomain: domain,
      financialEffect: linkedCustodyTransfer
        ? { status: 'NO_CONSOLIDATED_POSITION_CHANGE', basis: 'VALIDATED_CUSTODY_PAIR' }
        : { status: 'UNKNOWN', reason: 'NO_TYPED_FINANCIAL_ADAPTER' },
      reconciliation: record.reconciliationState?.status || 'UNKNOWN',
    };
  }

  function projectCandidate(candidate, validation) {
    if (!validation?.schemaValid || !validation?.semanticValid || !validation?.digestValid) {
      return { projectionVersion: VERSION, status: 'BLOCKED_INVALID_CANDIDATE', applicable: false, domains: {}, reasons: ['SCHEMA_SEMANTICS_OR_DIGEST_NOT_VALID'] };
    }
    const content = candidate.content;
    const sourceRecordIndex = buildSourceRecordIndex(content);
    const wallets = content.portfolio?.value?.wallets || [];
    const positions = content.currentPositions.records.map((record, index) => ({
      ...projectPosition(record, index, content.currentPositions.completeness, wallets),
      eventTrace: eventTrace(record, 'currentPositions', index, sourceRecordIndex),
    }));
    const movements = content.transactionHistory.records.map((record, index) => ({
      ...classifyTransaction(record, index, content.transactionHistory.completeness),
      eventTrace: eventTrace(record, 'transactionHistory', index, sourceRecordIndex),
    }));
    const fixedIncomePositionPointers = content.currentPositions.records.flatMap((record, index) =>
      isFixedIncomeType(record.data?.type) ? [sourceReference('currentPositions', index).pointer] : []);
    const bucket = name => ({
      completeness: content[name].completeness,
      sourceCount: content[name].recordCount,
      records: content[name].records.map((record, index) => ({
        source: sourceReference(name, index),
        identity: identityValue(record.identity),
        provenance: provenanceValue(record.provenance),
        eventTrace: eventTrace(record, name, index, sourceRecordIndex),
        reconciliationState: record.reconciliationState ? { status: record.reconciliationState.status } : null,
        eventType: typeof record.data?.eventType === 'string' ? record.data.eventType : null,
        status: pendingReason(record, content[name].completeness) ? 'PENDING' : 'UNSUPPORTED',
        reasons: pendingReason(record, content[name].completeness) ? [pendingReason(record, content[name].completeness)] : ['NO_TYPED_PROJECTION_FOR_SOURCE_DOMAIN'],
      })),
    });
    return {
      projectionFormat: 'carteira-investimentos-financial-projection',
      projectionVersion: VERSION,
      candidateVersion: candidate.candidateVersion,
      candidateDigest: candidate.integrity.digest,
      status: 'VALIDATED_PROJECTION_REVIEW_REQUIRED',
      applicable: false,
      writeEnabled: false,
      aggregationEnabled: false,
      sourceCounts: Object.fromEntries(RECORD_DOMAINS.map(name => [name, content[name].recordCount])),
      portfolio: {
        completeness: content.portfolio.completeness,
        sourcePath: '/content/portfolio/value',
        walletCount: wallets.length,
        activeWalletIdKnown: typeof content.portfolio.value?.activeWalletId === 'string' && wallets.some(wallet => wallet?.id === content.portfolio.value.activeWalletId),
      },
      currentPositions: {
        completeness: content.currentPositions.completeness,
        sourceCount: content.currentPositions.recordCount,
        records: positions,
        fixedIncomePositionPointers,
        mappedForReview: positions.filter(row => row.status === 'MAPPED_CANDIDATE_ONLY').length,
        pending: positions.filter(row => row.status === 'PENDING').length,
      },
      movements: {
        completeness: content.transactionHistory.completeness,
        sourceCount: content.transactionHistory.recordCount,
        records: movements,
        mappedForReview: movements.filter(row => row.status === 'MAPPED_MOVEMENT_CANDIDATE_ONLY').length,
        pending: movements.filter(row => row.status === 'PENDING').length,
      },
      unsupported: [
        ...movements.flatMap((row, index) => row.reasons.includes('UNSUPPORTED_OR_AMBIGUOUS_OPERATION')
          ? [{ source: sourceReference('transactionHistory', index), reason: 'UNSUPPORTED_OR_AMBIGUOUS_OPERATION' }]
          : []),
        ...RECORD_DOMAINS.filter(name => !['currentPositions', 'transactionHistory'].includes(name))
          .flatMap(name => content[name].records.flatMap((record, index) => pendingReason(record, content[name].completeness)
            ? []
            : [{ source: sourceReference(name, index), reason: 'NO_TYPED_PROJECTION_FOR_SOURCE_DOMAIN' }]))
      ],
      incomeHistory: bucket('incomeHistory'),
      fixedIncomeEvents: bucket('fixedIncomeEvents'),
      fixedIncomePositions: {
        completeness: content.currentPositions.completeness,
        sourceCount: fixedIncomePositionPointers.length,
        sourcePointers: fixedIncomePositionPointers,
      },
      custodyHistory: bucket('custodyHistory'),
      corporateEvents: bucket('corporateEvents'),
      historicalArchive: bucket('historicalArchive'),
      importAudit: bucket('importAudit'),
      manualFixedIncomeArchive: bucket('manualFixedIncomeArchive'),
      manualOverrides: bucket('manualOverrides'),
      assetLineage: bucket('assetLineage'),
      goals: { completeness: content.goals.completeness, sourcePath: '/content/goals/value' },
      settings: { completeness: content.settings.completeness, sourcePath: '/content/settings/value' },
      performance: { completeness: content.performance.completeness, sourcePath: '/content/performance/value' },
      extensions: { completeness: content.extensions.completeness, sourcePath: '/content/extensions/value' },
      comparison: {
        status: 'BLOCKED_MISSING_SNAPSHOT_SCOPE',
        reasons: ['Candidate v1.x has no canonical current-position as-of field; runtime asset snapshots have no matching per-position snapshot timestamp.'],
        rows: [],
      },
      rules: {
        positionsAreNotSummedWithHistory: true,
        custodyTransfersAreNotMovements: true,
        loanedShareEventsDoNotAddPortfolioQuantity: true,
        incomeAndFixedIncomeRemainSeparate: true,
        tickerIsNotAnIdentity: true,
        missingValuesRemainMissing: true,
        marketPriceIsNeverDerivedFromAveragePrice: true,
        fixedIncomeRequiresAppliedAndGrossOrLiquidBalance: true,
      },
    };
  }

  root.ReconstructionCandidateProjection = { VERSION, projectCandidate };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ReconstructionCandidateProjection;
})(typeof globalThis !== 'undefined' ? globalThis : this);
