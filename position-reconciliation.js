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

  // ---- SM189.74: conciliação com base comprovada (pura; ver docs/ai/SM189-74-RECONCILIATION-DESIGN.md) ----
  const toCents = value => Math.round(Number(value) * 100);
  const fromCents = cents => Math.round(cents) / 100;

  function normalizeRows(movements, ticker, walletId) {
    const seen = new Set();
    const rows = [];
    let duplicateCount = 0;
    let neutralCount = 0;
    for (const m of Array.isArray(movements) ? movements : []) {
      if (!m || String(m.ticker || '').trim().toUpperCase() !== ticker) continue;
      // Lançamento sem walletId pertence à carteira ativa (legado); com walletId diferente, fica de fora.
      if (walletId !== undefined && walletId !== null && m.walletId !== undefined && String(m.walletId) !== String(walletId)) continue;
      const id = movementId(m);
      if (id !== null) {
        if (seen.has(id)) { duplicateCount += 1; continue; }
        seen.add(id);
      }
      if (isNeutral(m)) { neutralCount += 1; continue; }
      const op = String(m.operation || m.op || 'compra').trim().toLowerCase();
      const isSale = SELL.has(op);
      const isBuy = BUY.has(op) || op === 'compra';
      const qty = finiteOrNull(m.qty);
      const price = finiteOrNull(m.price);
      const date = String(m.date || '').trim();
      const unknown = (!isBuy && !isSale) || qty === null || qty <= 0 || date === '' || price === null || price <= 0;
      rows.push({ id, date, isSale, qty: qty === null ? null : roundQty(qty), price, pending: isPending(m), unknown });
    }
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (String(a.id) < String(b.id) ? -1 : 1)));
    return { rows, duplicateCount, neutralCount };
  }

  // Custo médio em centavos. Retorna null se alguma venda excede o saldo conhecido (nunca posição negativa).
  function runAverageCost(startQty, startCostCents, rows) {
    let qty = startQty;
    let costCents = startCostCents;
    let realizedCents = 0;
    for (const row of rows) {
      if (!row.isSale) {
        qty = roundQty(qty + row.qty);
        costCents += Math.round(row.qty * row.price * 100);
        continue;
      }
      if (row.qty > qty + EPSILON) return null;
      const avgExact = qty > 0 ? costCents / qty : 0;
      const soldCostCents = Math.round(avgExact * row.qty);
      realizedCents += Math.round(row.qty * row.price * 100) - soldCostCents;
      costCents -= soldCostCents;
      qty = roundQty(qty - row.qty);
      if (qty <= EPSILON) { qty = 0; costCents = 0; }
    }
    return { qty, costCents, realizedCents };
  }

  function toProposed(result) {
    const avg = result.qty > 0 ? fromCents(result.costCents / result.qty) : 0;
    const avgExact = result.qty > 0 ? result.costCents / result.qty / 100 : 0;
    return { qty: result.qty, cost: fromCents(result.costCents), avg_price: avg, avg_exact: avgExact };
  }

  // Avalia uma ação com base comprovada. Nunca aplica movimentos sem prova: apenas calcula a proposta.
  function reconcileTicker({ ticker, walletId, movements = [], position = null, baseline = null, historyStart = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const { rows, duplicateCount, neutralCount } = normalizeRows(movements, code, walletId);
    const positionQty = position && Number.isFinite(Number(position.qty)) ? roundQty(Number(position.qty)) : null;
    const base = { ticker: code, positionQty, duplicateCount, neutralCount, movementCount: rows.length };
    const out = fields => ({ ...base, incorporatedIds: [], pendingIds: [], unresolvedIds: [], proposed: null, realized: 0, ...fields });
    const idsOf = list => list.map(r => r.id);

    if (rows.length === 0) return out({ status: 'UNKNOWN', reason: 'NO_MOVEMENTS' });

    const sourcePending = rows.filter(r => r.pending);
    if (sourcePending.length) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'SOURCE_PENDING_RECONCILIATION', unresolvedIds: idsOf(sourcePending) });
    }
    const unknownRows = rows.filter(r => r.unknown);
    if (unknownRows.length) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'MOVEMENT_FIELDS_UNKNOWN', unresolvedIds: idsOf(unknownRows) });
    }

    if (!baseline) {
      if (positionQty !== null) {
        return out({ status: 'PENDING_RECONCILIATION', reason: 'NO_BASELINE', pendingIds: idsOf(rows) });
      }
      if (!historyStart) {
        return out({ status: 'INCOMPLETE_HISTORY', reason: 'HISTORY_START_UNKNOWN', unresolvedIds: idsOf(rows) });
      }
      const run = runAverageCost(0, 0, rows);
      if (!run) return out({ status: 'INCOMPLETE_HISTORY', reason: 'SALE_EXCEEDS_HISTORY', unresolvedIds: idsOf(rows) });
      return out({
        status: 'CONSISTENT', reason: 'NEW_ASSET_FROM_CONFIRMED_HISTORY',
        incorporatedIds: idsOf(rows), proposed: toProposed(run), realized: fromCents(run.realizedCents),
      });
    }

    const incorporatedSet = new Set((baseline.incorporatedMovementIds || []).map(String));
    const asOf = String(baseline.asOfDate || '');
    const incorporated = [];
    const pending = [];
    const unresolved = [];
    for (const row of rows) {
      if (row.id !== null && incorporatedSet.has(row.id)) incorporated.push(row);
      else if (row.date <= asOf) unresolved.push(row);
      else pending.push(row);
    }
    if (unresolved.length) {
      return out({
        status: 'INCOMPLETE_HISTORY', reason: 'EARLIER_MOVEMENT_NOT_IN_BASELINE',
        incorporatedIds: idsOf(incorporated), unresolvedIds: idsOf(unresolved),
      });
    }
    const run = runAverageCost(roundQty(Number(baseline.quantity) || 0), toCents(baseline.totalCost || 0), pending);
    if (!run) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'SALE_EXCEEDS_HISTORY', incorporatedIds: idsOf(incorporated), unresolvedIds: idsOf(pending) });
    }
    const proposed = toProposed(run);
    const common = { incorporatedIds: idsOf(incorporated), pendingIds: idsOf(pending), proposed, realized: fromCents(run.realizedCents) };
    if (pending.length) return out({ ...common, status: 'PENDING_RECONCILIATION', reason: 'PENDING_MOVEMENTS' });
    if (positionQty === null) return out({ ...common, status: 'DIVERGENT', reason: 'POSITION_MISSING' });
    if (Math.abs(positionQty - proposed.qty) <= EPSILON) return out({ ...common, status: 'CONSISTENT', reason: 'BASELINE_MATCHES' });
    return out({ ...common, status: 'DIVERGENT', reason: 'QUANTITY_MISMATCH' });
  }

  // Confirmação explícita: incorpora as pendências confirmadas, somente como prefixo em ordem de data.
  // Pendências não confirmadas continuam pendentes. Repetir com as mesmas entradas não altera nada (idempotente).
  function applyConfirmedBaseline({ ticker, walletId, movements = [], baseline = null, confirmedIds = [] } = {}) {
    if (!baseline) return { baseline: null, error: 'NO_BASELINE_TO_CONFIRM', changed: false };
    const result = reconcileTicker({ ticker, walletId, movements, position: null, baseline });
    if (result.status === 'INCOMPLETE_HISTORY') return { baseline, error: 'HISTORY_INCOMPLETE', result, changed: false };
    if (result.pendingIds.length === 0) return { baseline, error: null, result, changed: false };
    const confirmed = new Set((confirmedIds || []).map(String));
    const code = String(ticker || '').trim().toUpperCase();
    const pendingRows = normalizeRows(movements, code, walletId).rows.filter(r => result.pendingIds.includes(r.id));
    const selected = [];
    for (const row of pendingRows) {
      if (!confirmed.has(row.id)) break;
      selected.push(row);
    }
    if (pendingRows.slice(selected.length).some(row => confirmed.has(row.id))) {
      return { baseline, error: 'CONFIRMATION_NOT_IN_DATE_ORDER', result, changed: false };
    }
    if (selected.length === 0) return { baseline, error: 'NOTHING_CONFIRMED', result, changed: false };
    const run = runAverageCost(roundQty(Number(baseline.quantity) || 0), toCents(baseline.totalCost || 0), selected);
    if (!run) return { baseline, error: 'SALE_EXCEEDS_HISTORY', result, changed: false };
    const proposed = toProposed(run);
    const next = {
      ...baseline,
      asOfDate: selected[selected.length - 1].date,
      quantity: proposed.qty,
      totalCost: proposed.cost,
      incorporatedMovementIds: [...new Set([...(baseline.incorporatedMovementIds || []).map(String), ...selected.map(r => r.id)])].sort(),
    };
    return { baseline: next, error: null, result, proposed, applied: selected.map(r => r.id), changed: true };
  }

  return { evaluateTicker, evaluatePortfolio, reconcileTicker, applyConfirmedBaseline, EPSILON };
}));
