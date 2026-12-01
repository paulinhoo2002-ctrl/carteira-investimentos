'use strict';

(function expose(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ManualCostBasis = api;
}(typeof globalThis === 'object' ? globalThis : this, function createManualCostBasis() {
  const VERSION = 1;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function validDate(value) {
    if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function reference(value) {
    const incorporatedMovementIds=[...new Set((value.incorporatedMovementIds||[]).map(String))].sort();
    return {
      version: 1,
      walletId: value.walletId == null || String(value.walletId).trim() === '' ? null : String(value.walletId).trim(),
      ticker: String(value.ticker || '').trim().toUpperCase(),
      origin: value.origin,
      asOfDate: value.asOfDate,
      quantity: Math.round(Number(value.quantity) * 1e6) / 1e6,
      totalCost: Math.round(Number(value.totalCostCents)) / 100,
      coverage: 'PARTIAL',
      incorporatedMovementIds,
      confirmedAt: value.confirmedAt,
    };
  }

  function createManualCostBasis({ ticker, walletId = null, asOfDate, quantity, totalCostCents, source, origin = 'MANUAL', incorporatedMovementIds = [], previous = null, changedAt, operationId } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const qty = Number(quantity);
    const costCents = Number(totalCostCents);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const sourceText = String(source || '').trim();
    const sourceOrigin = String(origin || '').trim().toUpperCase();
    if (!code) throw new Error('MANUAL_COST_TICKER_REQUIRED');
    if (!validDate(asOfDate)) throw new Error('MANUAL_COST_REFERENCE_DATE_INVALID');
    if (asOfDate > today) throw new Error('MANUAL_COST_REFERENCE_DATE_FUTURE');
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('MANUAL_COST_REFERENCE_QUANTITY_INVALID');
    if (!Number.isSafeInteger(costCents) || costCents <= 0) throw new Error('MANUAL_COST_TOTAL_INVALID');
    if (!sourceText) throw new Error('MANUAL_COST_SOURCE_REQUIRED');
    if (!['MANUAL', 'IMPORTED'].includes(sourceOrigin)) throw new Error('MANUAL_COST_SOURCE_ORIGIN_INVALID');
    if (typeof changedAt !== 'string' || !Number.isFinite(Date.parse(changedAt))) throw new Error('MANUAL_COST_CHANGE_DATE_INVALID');
    if (typeof operationId !== 'string' || !operationId.trim()) throw new Error('MANUAL_COST_OPERATION_ID_REQUIRED');

    const nextReference = reference({ ticker: code, walletId, asOfDate, quantity: qty, totalCostCents: costCents, origin: sourceOrigin, incorporatedMovementIds, confirmedAt: changedAt });
    const history = Array.isArray(previous?.history) ? previous.history.slice() : [];
    history.push({
      operationId: operationId.trim(),
      action: 'SET_MANUAL_COST_BASIS',
      changedAt,
      source: sourceText,
      previousReference: previous?.reference ? { ...previous.reference } : null,
      reference: { ...nextReference },
    });
    return {
      version: VERSION,
      mode: 'MANUAL',
      source: sourceText,
      reference: nextReference,
      current: {
        status: 'PENDING_REPLAY',
        asOfDate,
        quantity: null,
        totalCost: null,
        averagePrice: null,
        movementIds: [],
      },
      history,
    };
  }

  function withProjection(value, result, asOfDate) {
    if (!value || value.version !== VERSION || value.mode !== 'MANUAL') throw new Error('MANUAL_COST_BASIS_INVALID');
    if (!result?.ok || !result.proposed) {
      return { ...value, current: { ...value.current, status: 'PENDING', reason: result?.reason || 'REPLAY_UNAVAILABLE' } };
    }
    return {
      ...value,
      current: {
        status: 'CURRENT',
        asOfDate,
        quantity: result.proposed.qty,
        totalCost: result.proposed.cost,
        averagePrice: result.proposed.avg_exact,
        movementIds: [...(result.movementIds || [])],
      },
    };
  }

  function markProjectionPending(value, reason) {
    if (!value || value.version !== VERSION || value.mode !== 'MANUAL') throw new Error('MANUAL_COST_BASIS_INVALID');
    return { ...value, current: { ...value.current, status: 'PENDING', reason: String(reason || 'RECONCILIATION_REQUIRED') } };
  }

  function returnedToAutomatic(value, changedAt, reason) {
    if (!value || value.version !== VERSION || value.mode !== 'MANUAL') throw new Error('MANUAL_COST_BASIS_INVALID');
    if (typeof changedAt !== 'string' || !Number.isFinite(Date.parse(changedAt))) throw new Error('MANUAL_COST_CHANGE_DATE_INVALID');
    const history = Array.isArray(value.history) ? value.history.slice() : [];
    history.push({
      operationId: `automatic-${changedAt}`,
      action: 'RETURN_TO_AUTOMATIC',
      changedAt,
      reason: String(reason || 'COMPLETE_RECONCILED_HISTORY'),
      previousReference: value.reference ? { ...value.reference } : null,
    });
    return { ...value, mode: 'AUTOMATIC', source: null, current: null, history, returnedAt: changedAt };
  }

  return { VERSION, validDate, createManualCostBasis, withProjection, markProjectionPending, returnedToAutomatic };
}));
