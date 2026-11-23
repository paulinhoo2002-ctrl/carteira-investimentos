'use strict';
// SM189.73: diagnóstico de conciliação entre Lançamentos (aportes) e a posição (ativos).
// Somente leitura: não altera posições, lançamentos, persistência nem cálculos de carteira.
// Estados: CONSISTENT, DIVERGENT, INCOMPLETE, UNKNOWN. Dado desconhecido nunca vira zero.
(function expose(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PositionReconciliation = api;
}(typeof globalThis === 'object' ? globalThis : this, function createReconciliation() {
  const EPSILON = 1e-6;
  const BUY = new Set(['compra', 'buy', 'purchase', 'aporte']);
  const SELL = new Set(['venda', 'sell']);
  const NEUTRAL_KINDS = new Set(['outro']);

  const finiteOrNull = value => {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  // Quantidades são fracionárias em alguns ativos; arredondamento para 6 casas evita ruído de ponto flutuante.
  const roundQty = value => Math.round(value * 1e6) / 1e6;

  function movementId(movement) {
    return movement && movement.id !== undefined && movement.id !== null ? String(movement.id) : null;
  }

  function isPending(movement) {
    return String(movement?.reconciliationStatus || '').trim().toUpperCase() === 'PENDING_RECONCILIATION';
  }

  function isNeutral(movement) {
    const kind = String(movement?.kind || movement?.aporteKind || '').trim().toLowerCase();
    return NEUTRAL_KINDS.has(kind);
  }

  function coverageComplete(coverage) {
    return coverage?.costBasis === 'COMPLETE' && coverage?.history?.status === 'COMPLETE';
  }

  // Avalia uma única ação. movements: lançamentos da ação; position: linha de ativos ou null; coverage: evidência opcional.
  function evaluateTicker({ ticker, movements = [], position = null, coverage = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const blockers = new Set();
    const seen = new Set();
    let derived = 0;
    let counted = 0;
    let duplicates = 0;
    let pending = 0;
    let neutral = 0;
    let unknownFields = 0;

    const list = Array.isArray(movements) ? movements : [];
    for (const movement of list) {
      if (!movement || String(movement.ticker || '').trim().toUpperCase() !== code) continue;
      const id = movementId(movement);
      if (id !== null) {
        if (seen.has(id)) { duplicates += 1; continue; }
        seen.add(id);
      }
      if (isNeutral(movement)) { neutral += 1; continue; }
      if (isPending(movement)) { pending += 1; continue; }

      const op = String(movement.operation || movement.op || 'compra').trim().toLowerCase();
      const qty = finiteOrNull(movement.qty);
      const price = finiteOrNull(movement.price);
      const hasDate = String(movement.date || '').trim() !== '';
      const isSale = SELL.has(op);
      const isBuy = BUY.has(op) || op === 'compra';
      if (!isBuy && !isSale) { unknownFields += 1; continue; }
      if (qty === null || qty <= 0 || !hasDate || (price === null || price <= 0) && !(movement.isRf === true)) {
        unknownFields += 1;
        continue;
      }
      derived += isSale ? -qty : qty;
      counted += 1;
    }

    if (pending) blockers.add('PENDING_RECONCILIATION');
    if (unknownFields) blockers.add('MOVEMENT_FIELDS_UNKNOWN');
    if (derived < -EPSILON) blockers.add('SALE_EXCEEDS_HISTORY');

    const derivedQty = roundQty(derived);
    const hasPosition = position && Number.isFinite(Number(position.qty));
    const positionQty = hasPosition ? roundQty(Number(position.qty)) : null;
    const difference = positionQty === null ? null : roundQty(derivedQty - positionQty);
    const base = { ticker: code, derivedQty, positionQty, difference, movementCount: counted, duplicateCount: duplicates, pendingCount: pending, neutralCount: neutral, blockers: [...blockers] };

    if (counted === 0 && pending === 0 && unknownFields === 0 && positionQty === null) {
      return { ...base, status: 'UNKNOWN', reason: 'NO_MOVEMENTS' };
    }
    if (blockers.size) {
      return { ...base, status: 'INCOMPLETE', reason: [...blockers][0] };
    }
    if (!coverageComplete(coverage)) {
      // Sem evidência de cobertura completa não há como afirmar divergência nem consistência.
      return { ...base, status: 'INCOMPLETE', reason: 'HISTORY_COVERAGE_UNPROVEN' };
    }
    if (positionQty === null) {
      if (Math.abs(derivedQty) <= EPSILON) return { ...base, status: 'CONSISTENT', reason: 'POSITION_CLOSED_HISTORY_PRESERVED' };
      return { ...base, status: 'DIVERGENT', reason: 'POSITION_MISSING' };
    }
    if (Math.abs(difference) <= EPSILON) return { ...base, status: 'CONSISTENT', reason: 'QUANTITY_MATCHES' };
    return { ...base, status: 'DIVERGENT', reason: 'QUANTITY_MISMATCH' };
  }

  // Avalia todas as ações presentes em lançamentos ou posições.
  function evaluatePortfolio({ aportes = [], assets = [], coverageByTicker = {} } = {}) {
    const tickers = new Set();
    for (const m of aportes || []) { const t = String(m?.ticker || '').trim().toUpperCase(); if (t) tickers.add(t); }
    for (const a of assets || []) { const t = String(a?.ticker || '').trim().toUpperCase(); if (t) tickers.add(t); }
    const results = [...tickers].sort().map(ticker => evaluateTicker({
      ticker,
      movements: (aportes || []).filter(m => String(m?.ticker || '').trim().toUpperCase() === ticker),
      position: (assets || []).find(a => String(a?.ticker || '').trim().toUpperCase() === ticker) || null,
      coverage: coverageByTicker?.[ticker] || null,
    }));
    return results;
  }

  return { evaluateTicker, evaluatePortfolio, EPSILON };
}));
