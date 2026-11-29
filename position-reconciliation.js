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
  // Numeric strings are accepted for legacy/import compatibility. Absence and blank/non-finite values stay unknown;
  // explicit zero remains zero so it can be compared rather than silently treated as missing.
  function finitePresentNumber(value) {
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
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
    const parsedPositionQty = position ? finitePresentNumber(position.qty) : null;
    const hasPosition = position !== null && position !== undefined && parsedPositionQty !== null;
    const positionQty = hasPosition ? roundQty(parsedPositionQty) : null;
    if (position !== null && position !== undefined && positionQty === null) blockers.add('POSITION_QUANTITY_UNVERIFIED');
    const difference = positionQty === null ? null : roundQty(derivedQty - positionQty);
    const base = { ticker: code, derivedQty, positionQty, difference, movementCount: counted, duplicateCount: duplicates, pendingCount: pending, neutralCount: neutral, blockers: [...blockers] };

    if (counted === 0 && pending === 0 && unknownFields === 0 && positionQty === null && (position === null || position === undefined)) {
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

  // Lançamentos de venda são gravados em dd/mm/aaaa; compras em aaaa-mm-dd. A ordenação exige aaaa-mm-dd.
  function normalizeIsoDate(value) {
    const text = String(value || '').trim();
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    return br ? `${br[3]}-${br[2]}-${br[1]}` : text;
  }
  function movementProof(movement, ticker, walletId) {
    const id = movementId(movement);
    const qty = finiteOrNull(movement?.qty);
    const price = finiteOrNull(movement?.price);
    const fees = movement?.fees === undefined || movement?.fees === null || String(movement.fees).trim() === '' ? null : finiteOrNull(movement.fees);
    const date = normalizeIsoDate(movement?.date);
    if (id === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) || qty === null || qty <= 0 || price === null || price <= 0
      || movement?.fees !== undefined && movement?.fees !== null && String(movement.fees).trim() !== '' && (fees === null || fees < 0)) return null;
    return {
      id,
      ticker: String(movement?.ticker || '').trim().toUpperCase(),
      walletId: movement?.walletId === undefined || movement?.walletId === null
        ? (walletId === undefined || walletId === null ? null : String(walletId))
        : String(movement.walletId),
      operation: String(movement?.operation || movement?.op || 'compra').trim().toLowerCase(),
      date,
      qty: roundQty(qty),
      price,
      fees,
      type: String(movement?.type || movement?.asset_type || '').trim(),
      kind: String(movement?.kind || movement?.aporteKind || '').trim().toLowerCase(),
      isRf: movement?.isRf === true,
      _ticker: ticker,
    };
  }
  function publicProofEvent(event) {
    if (!event) return null;
    const { _ticker, ...publicEvent } = event;
    return publicEvent;
  }
  function proofSignature(event) {
    return JSON.stringify(event ? publicProofEvent(event) : null);
  }
  function proofRow(event) {
    const op = String(event?.operation || '').toLowerCase();
    const isSale = SELL.has(op);
    const isBuy = BUY.has(op) || op === 'compra';
    return {
      id: event?.id ?? null,
      date: String(event?.date || ''),
      isSale,
      qty: finiteOrNull(event?.qty),
      price: finiteOrNull(event?.price),
      fees: event?.fees ?? null,
      pending: false,
      unknown: !isBuy && !isSale || !Number.isFinite(Number(event?.qty)) || Number(event.qty) <= 0
        || !Number.isFinite(Number(event?.price)) || Number(event.price) <= 0,
      proof: event,
    };
  }
  function normalizeRows(movements, ticker, walletId) {
    const seen = new Set();
    const signatures = new Map();
    const rows = [];
    let duplicateCount = 0;
    let duplicateConflictCount = 0;
    let neutralCount = 0;
    for (const m of Array.isArray(movements) ? movements : []) {
      if (!m || String(m.ticker || '').trim().toUpperCase() !== ticker) continue;
      // Lançamento sem walletId pertence à carteira ativa (legado); com walletId diferente, fica de fora.
      if (walletId !== undefined && walletId !== null && m.walletId !== undefined && m.walletId !== null && String(m.walletId) !== String(walletId)) continue;
      const id = movementId(m);
      const proof = movementProof(m, ticker, walletId);
      const signature = JSON.stringify({ event: proofSignature(proof), pending: isPending(m) });
      if (id !== null) {
        if (seen.has(id)) {
          duplicateCount += 1;
          if (signatures.get(id) !== signature) duplicateConflictCount += 1;
          continue;
        }
        seen.add(id);
        signatures.set(id, signature);
      }
      if (isNeutral(m)) { neutralCount += 1; continue; }
      const op = String(m.operation || m.op || 'compra').trim().toLowerCase();
      const isSale = SELL.has(op);
      const isBuy = BUY.has(op) || op === 'compra';
      const qty = finiteOrNull(m.qty);
      const price = finiteOrNull(m.price);
      const date = normalizeIsoDate(m.date);
      const unknown = id === null || !proof || (!isBuy && !isSale) || qty === null || qty <= 0 || date === '' || price === null || price <= 0;
      rows.push({ id, date, isSale, qty: qty === null ? null : roundQty(qty), price, fees: m.fees, pending: isPending(m), unknown, proof: publicProofEvent(proof) });
    }
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (String(a.id) < String(b.id) ? -1 : 1)));
    return { rows, duplicateCount, duplicateConflictCount, neutralCount };
  }

  // Custo médio em centavos. Retorna null se alguma venda excede o saldo conhecido (nunca posição negativa).
  function runAverageCost(startQty, startCostCents, rows, startingAcquisitionFeesKnown = true) {
    let qty = startQty;
    let costCents = startCostCents;
    let realizedCents = 0;
    let acquisitionFeesKnown = startingAcquisitionFeesKnown;
    let realizedFeesKnown = true;
    let closedDuringReplay = false;
    let reopenedAfterClose = false;
    const sales = [];
    for (const row of rows) {
      if (!row.isSale) {
        if (qty <= EPSILON && closedDuringReplay) reopenedAfterClose = true;
        qty = roundQty(qty + row.qty);
        costCents += Math.round(row.qty * row.price * 100);
        const fees = finiteOrNull(row.fees);
        if (fees === null || fees < 0) acquisitionFeesKnown = false;
        else costCents += Math.round(fees * 100);
        continue;
      }
      if (row.qty > qty + EPSILON) return null;
      const avgExact = qty > 0 ? costCents / qty : 0;
      const soldCostCents = Math.round(avgExact * row.qty);
      const fees = finiteOrNull(row.fees);
      const saleFeesKnown = fees !== null && fees >= 0;
      const feesKnown = saleFeesKnown && acquisitionFeesKnown;
      if (!saleFeesKnown || !acquisitionFeesKnown) realizedFeesKnown = false;
      const proceedsCents = Math.round(row.qty * row.price * 100);
      const feesCents = saleFeesKnown ? Math.round(fees * 100) : 0;
      const itemRealizedCents = proceedsCents - feesCents - soldCostCents;
      realizedCents += itemRealizedCents;
      sales.push({ id: row.id, date: row.date, qty: row.qty, price: row.price, proceeds: proceedsCents / 100,
        soldCost: soldCostCents / 100, fees: saleFeesKnown ? fees : null, feesKnown, saleFeesKnown,
        acquisitionFeesKnown, realized: itemRealizedCents / 100 });
      costCents -= soldCostCents;
      qty = roundQty(qty - row.qty);
      if (qty <= EPSILON) { qty = 0; costCents = 0; acquisitionFeesKnown = true; closedDuringReplay = true; }
    }
    return { qty, costCents, realizedCents, feesKnown: realizedFeesKnown && acquisitionFeesKnown, acquisitionFeesKnown,
      sales, closedDuringReplay, reopenedAfterClose };
  }

  // Replays reviewed events after an owner-confirmed end-of-day reference; incorporated history is never synthesized.
  function replayManualCostBasis({ ticker, walletId, movements = [], baseline = null, allowedMovementIds = null, movementChange = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const fail = reason => ({ ok: false, status: 'PENDING', reason, proposed: null, movementIds: [] });
    const asOfDate = normalizeIsoDate(baseline?.asOfDate);
    const quantity = finitePresentNumber(baseline?.quantity);
    const totalCost = finitePresentNumber(baseline?.totalCost);
    const checkedBaseline=globalThis.PositionBaseline?.parseBaseline?.(baseline);
    const parsedAsOfDate=/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)?new Date(`${asOfDate}T00:00:00.000Z`):null;
    const validCalendarDate=!!parsedAsOfDate&&Number.isFinite(parsedAsOfDate.getTime())&&parsedAsOfDate.toISOString().slice(0,10)===asOfDate;
    if (!code || String(baseline?.ticker || '').trim().toUpperCase() !== code || baseline?.version!==1 || !['MANUAL','IMPORTED'].includes(baseline?.origin) || checkedBaseline&&!checkedBaseline.ok
      || walletId != null && baseline?.walletId != null && String(walletId) !== String(baseline.walletId)) return fail('MANUAL_BASELINE_IDENTITY_INVALID');
    if (!validCalendarDate || quantity === null || quantity <= 0 || totalCost === null || totalCost <= 0 || !Array.isArray(baseline?.incorporatedMovementIds)) return fail('MANUAL_BASELINE_FIELDS_INVALID');

    const incorporated = new Set(baseline.incorporatedMovementIds.map(String));
    const changedId = movementChange?.id == null ? null : String(movementChange.id);
    if (changedId && incorporated.has(changedId) && ['EDIT', 'DELETE'].includes(String(movementChange.type || '').toUpperCase())) {
      return fail('MANUAL_BASELINE_INCORPORATED_MOVEMENT_CHANGED');
    }

    const scoped = [];
    for (const movement of Array.isArray(movements) ? movements : []) {
      if (!movement || String(movement.ticker || '').trim().toUpperCase() !== code) continue;
      // S.aportes is loaded from the active wallet; legacy events without walletId belong to that wallet.
      if (walletId != null && movement.walletId != null && String(movement.walletId) !== String(walletId)) continue;
      const kind = String(movement.kind || movement.aporteKind || '').trim().toLowerCase();
      if (NEUTRAL_KINDS.has(kind)) continue;
      const date = normalizeIsoDate(movement.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('POST_REFERENCE_MOVEMENT_DATE_UNKNOWN');
      const id=movementId(movement);
      if (date <= asOfDate) {
        if (id === null || !incorporated.has(id)) return fail('MANUAL_BASELINE_PRE_REFERENCE_MOVEMENT_UNINCORPORATED');
        continue;
      }
      scoped.push(movement);
    }
    const normalized = normalizeRows(scoped, code, walletId ?? baseline.walletId ?? null);
    if (normalized.duplicateConflictCount) return fail('POST_REFERENCE_DUPLICATE_MOVEMENT_CONFLICT');
    if (normalized.duplicateCount) return fail('POST_REFERENCE_DUPLICATE_MOVEMENT_ID');
    if (normalized.rows.some(row => row.pending)) return fail('POST_REFERENCE_MOVEMENT_PENDING');
    if (normalized.rows.some(row => row.unknown || !row.proof)) return fail('POST_REFERENCE_MOVEMENT_FIELDS_UNKNOWN');
    const currentIds=normalized.rows.map(row=>String(row.id));
    if (!Array.isArray(allowedMovementIds)) return fail('POST_REFERENCE_REVIEW_SET_REQUIRED');
    const allowed=new Set(allowedMovementIds.map(String));
    if (currentIds.some(id=>!allowed.has(id))) return fail('POST_REFERENCE_MOVEMENT_NOT_REVIEWED');
    const run = runAverageCost(roundQty(quantity), toCents(totalCost), normalized.rows, false);
    if (!run) return fail('POST_REFERENCE_SALE_EXCEEDS_POSITION');
    const proposed = toProposed(run);
    return {
      ok: true,
      status: 'CURRENT',
      reason: null,
      proposed,
      movementIds: normalized.rows.map(row => row.id).filter(id => id !== null),
      realized: fromCents(run.realizedCents),
      sales: run.sales,
      closedDuringReplay: run.closedDuringReplay,
      reopenedAfterClose: run.reopenedAfterClose,
    };
  }

  function toProposed(result) {
    const avg = result.qty > EPSILON ? fromCents(result.costCents / result.qty) : null;
    const avgExact = result.qty > EPSILON ? result.costCents / result.qty / 100 : null;
    return { qty: result.qty, cost: fromCents(result.costCents), avg_price: avg, avg_exact: avgExact };
  }

  function historyProofFor(rows) {
    return { version: 1, complete: true, events: rows.map(row => row.proof).filter(Boolean).sort((a, b) => String(a.id).localeCompare(String(b.id))) };
  }
  function completeHistoryCheck({ rows, baseline, position = null, positionQty = null, duplicateCount = 0, duplicateConflictCount = 0 } = {}) {
    const fail = (reason, extra = {}) => ({ ok: false, status: 'INCOMPLETE_HISTORY', reason, pendingIds: [], incorporatedIds: [], unresolvedIds: [], ...extra });
    if (!baseline?.historyProof || baseline.historyProof.version !== 1 || baseline.historyProof.complete !== true) return fail('COMPLETE_HISTORY_PROOF_MISSING');
    if (duplicateConflictCount) return fail('DUPLICATE_MOVEMENT_CONFLICT');
    if (duplicateCount) return fail('DUPLICATE_MOVEMENT_ID');
    const pending = rows.filter(row => row.pending);
    if (pending.length) return fail('SOURCE_PENDING_RECONCILIATION', { unresolvedIds: pending.map(row => row.id) });
    const unknown = rows.filter(row => row.unknown || !row.proof);
    if (unknown.length) return fail('MOVEMENT_FIELDS_UNKNOWN', { unresolvedIds: unknown.map(row => row.id) });

    const expected = new Map((baseline.historyProof.events || []).map(event => [String(event.id), event]));
    const current = new Map(rows.map(row => [String(row.id), row.proof]));
    const missing = [...expected.keys()].filter(id => !current.has(id));
    const changed = [...expected.keys()].filter(id => current.has(id) && proofSignature(expected.get(id)) !== proofSignature(current.get(id)));
    const additions = [...current.keys()].filter(id => !expected.has(id));
    if (missing.length) return fail('INCORPORATED_MOVEMENT_MISSING', { unresolvedIds: missing });
    if (changed.length) return fail('INCORPORATED_MOVEMENT_CHANGED', { unresolvedIds: changed });

    const baseRows = [...expected.values()].map(proofRow).sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    const baseRun = runAverageCost(0, 0, baseRows);
    if (!baseRun || baseRun.qty !== roundQty(Number(baseline.quantity)) || baseRun.costCents !== toCents(baseline.totalCost)) {
      return fail('BASELINE_DERIVED_VALUES_MISMATCH', { incorporatedIds: [...expected.keys()] });
    }
    const run = runAverageCost(0, 0, rows);
    if (!run) return fail('SALE_EXCEEDS_HISTORY', { unresolvedIds: rows.filter(row => row.isSale).map(row => row.id) });
    const proposed = toProposed(run);
    const common = {
      ok: true,
      status: additions.length ? 'PENDING_RECONCILIATION' : 'CONSISTENT',
      reason: additions.length ? 'PENDING_MOVEMENTS' : 'COMPLETE_HISTORY_MATCHES',
      pendingIds: additions,
      incorporatedIds: [...expected.keys()].sort(),
      unresolvedIds: [],
      proposed,
      realized: fromCents(run.realizedCents),
      additions,
    };
    if (position && positionQty === null) {
      return { ...common, ok: false, status: 'INCOMPLETE_HISTORY', reason: 'POSITION_QUANTITY_UNVERIFIED' };
    }
    if (additions.length) return common;
    if (position && Math.abs(positionQty - proposed.qty) > EPSILON) {
      return { ...common, status: 'DIVERGENT', reason: 'POSITION_QUANTITY_MISMATCH' };
    }
    if (position && proposed.qty > EPSILON) {
      const exactAverage = finitePresentNumber(position.avg_exact);
      const displayAverage = finitePresentNumber(position.avg_price);
      const hasExactAverage = exactAverage !== null && exactAverage > 0;
      const hasDisplayAverage = displayAverage !== null && displayAverage > 0;
      const positionAverage = hasExactAverage ? exactAverage
        : hasDisplayAverage ? displayAverage
          : exactAverage === 0 || displayAverage === 0 ? 0 : null;
      if (positionAverage === null) {
        return { ...common, ok: false, status: 'INCOMPLETE_HISTORY', reason: 'POSITION_COST_UNVERIFIED' };
      }
      if (positionAverage === 0) {
        return { ...common, status: 'DIVERGENT', reason: 'POSITION_COST_MISMATCH' };
      }
      const proposedAverage = hasExactAverage ? proposed.avg_exact : proposed.avg_price;
      if (Math.abs(positionAverage - proposedAverage) > (hasExactAverage ? EPSILON : 0.005)) {
        return { ...common, status: 'DIVERGENT', reason: 'POSITION_COST_MISMATCH' };
      }
    }
    return common;
  }

  // Só permite reconstituir um histórico completo quando as diferenças coincidem exatamente
  // com uma ação explícita de adicionar, editar ou excluir feita pelo usuário.
  function recalculateCompleteHistory({ ticker, walletId, movements = [], baseline = null, change = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const effectiveWalletId = walletId ?? baseline?.walletId;
    const fail = reason => ({ ok: false, reason, baseline, proposed: null, changed: false });
    if (!baseline?.historyProof || baseline.coverage !== 'COMPLETE') return fail('COMPLETE_HISTORY_PROOF_MISSING');
    const normalized = normalizeRows(movements, code, effectiveWalletId);
    if (normalized.duplicateConflictCount) return fail('DUPLICATE_MOVEMENT_CONFLICT');
    if (normalized.duplicateCount) return fail('DUPLICATE_MOVEMENT_ID');
    if (normalized.rows.some(row => row.pending)) return fail('SOURCE_PENDING_RECONCILIATION');
    if (normalized.rows.some(row => row.unknown || !row.proof)) return fail('MOVEMENT_FIELDS_UNKNOWN');
    const expected = new Map((baseline.historyProof.events || []).map(event => [String(event.id), event]));
    const current = new Map(normalized.rows.map(row => [String(row.id), row.proof]));
    if (expected.size !== (baseline.incorporatedMovementIds || []).length
      || [...expected.keys()].some(id => !(baseline.incorporatedMovementIds || []).map(String).includes(id))) return fail('BASELINE_HISTORY_PROOF_INVALID');
    const priorRows = [...expected.values()].map(proofRow).sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    const priorRun = runAverageCost(0, 0, priorRows);
    if (!priorRun || priorRun.qty !== roundQty(Number(baseline.quantity)) || priorRun.costCents !== toCents(baseline.totalCost)) return fail('BASELINE_DERIVED_VALUES_MISMATCH');
    const missing = [...expected.keys()].filter(id => !current.has(id));
    const changed = [...expected.keys()].filter(id => current.has(id) && proofSignature(expected.get(id)) !== proofSignature(current.get(id)));
    const additions = [...current.keys()].filter(id => !expected.has(id));
    const changeType = String(change?.type || '').toUpperCase();
    const changeId = change?.id == null ? '' : String(change.id);
    const allowed = new Set();
    if (changeType === 'ADD' || changeType === 'RESOLVE_SALE') {
      if (!changeId || missing.length || changed.length || additions.length !== 1 || additions[0] !== changeId) return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
      const added = current.get(changeId);
      const allowedOperation = changeType === 'RESOLVE_SALE'
        ? !!added && SELL.has(added.operation)
        : !!added && (BUY.has(added.operation) || added.operation === 'compra');
      if (!added || !allowedOperation || added.isRf || /renda\s*fixa|tesouro|reserva/i.test(added.type)) return fail('UNSUPPORTED_ASSET_TYPE');
      allowed.add(changeId);
    } else if (changeType === 'EDIT') {
      if (!changeId || !expected.has(changeId) || missing.some(id => id !== changeId) || changed.some(id => id !== changeId)
        || additions.some(id => id !== changeId) || missing.length + changed.length > 1) return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
      const edited = current.get(changeId);
      const raw = (Array.isArray(movements) ? movements : []).find(item => movementId(item) === changeId);
      if (!raw || !edited || edited.isRf || /renda\s*fixa|tesouro|reserva/i.test(edited.type)) return fail('UNSUPPORTED_ASSET_TYPE');
      allowed.add(changeId);
    } else if (changeType === 'DELETE') {
      if (!changeId || !expected.has(changeId) || missing.length !== 1 || missing[0] !== changeId || changed.length || additions.length) return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
      if ((Array.isArray(movements) ? movements : []).some(item => movementId(item) === changeId)) return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
      allowed.add(changeId);
    } else if (missing.length || changed.length || additions.length) {
      return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
    }

    // Alterações em qualquer outro evento invalidam a base, mesmo quando a ação explícita era válida.
    if ([...missing, ...changed, ...additions].some(id => !allowed.has(id))) return fail('UNAUTHORIZED_MOVEMENT_CHANGE');
    const rows = normalized.rows;
    const run = runAverageCost(0, 0, rows);
    if (!run) return fail('SALE_EXCEEDS_HISTORY');
    const proposed = toProposed(run);
    const events = historyProofFor(rows);
    const latestDate = rows.reduce((latest, row) => row.date > latest ? row.date : latest, String(baseline.asOfDate || ''));
    const nextBaseline = {
      ...baseline,
      asOfDate: latestDate,
      quantity: proposed.qty,
      totalCost: proposed.cost,
      coverage: 'COMPLETE',
      incorporatedMovementIds: events.events.map(event => String(event.id)).sort(),
      historyProof: events,
    };
    const changedBaseline = JSON.stringify(nextBaseline) !== JSON.stringify(baseline);
    return { ok: true, reason: null, baseline: nextBaseline, proposed, realized: fromCents(run.realizedCents), changed: changedBaseline };
  }

  // Avalia uma ação com base comprovada. Nunca aplica movimentos sem prova: apenas calcula a proposta.
  function reconcileTicker({ ticker, walletId, movements = [], position = null, baseline = null, historyStart = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const effectiveWalletId = walletId ?? baseline?.walletId;
    const { rows, duplicateCount, duplicateConflictCount, neutralCount } = normalizeRows(movements, code, effectiveWalletId);
    const parsedPositionQty = position ? finitePresentNumber(position.qty) : null;
    const positionQty = parsedPositionQty === null ? null : roundQty(parsedPositionQty);
    const base = { ticker: code, positionQty, duplicateCount, neutralCount, movementCount: rows.length };
    const out = fields => ({ ...base, incorporatedIds: [], pendingIds: [], unresolvedIds: [], proposed: null, realized: 0, ...fields });
    const idsOf = list => list.map(r => r.id);

    if (rows.length === 0 && !baseline?.historyProof) return out({ status: 'UNKNOWN', reason: 'NO_MOVEMENTS' });
    if (duplicateConflictCount) return out({ status: 'INCOMPLETE_HISTORY', reason: 'DUPLICATE_MOVEMENT_CONFLICT' });

    const sourcePending = rows.filter(r => r.pending);
    if (sourcePending.length) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'SOURCE_PENDING_RECONCILIATION', unresolvedIds: idsOf(sourcePending) });
    }
    const unknownRows = rows.filter(r => r.unknown);
    if (unknownRows.length) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'MOVEMENT_FIELDS_UNKNOWN', unresolvedIds: idsOf(unknownRows) });
    }

    if (baseline?.historyProof) {
      const checked = completeHistoryCheck({ rows, baseline, position, positionQty, duplicateCount, duplicateConflictCount });
      return out({
        ...checked,
        incorporatedIds: checked.incorporatedIds || [],
        pendingIds: checked.pendingIds || [],
        unresolvedIds: checked.unresolvedIds || [],
      });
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
    const missingIncorporated = [...incorporatedSet].filter(id => !rows.some(row => String(row.id) === id));
    if (missingIncorporated.length) {
      return out({ status: 'INCOMPLETE_HISTORY', reason: 'INCORPORATED_MOVEMENT_MISSING', unresolvedIds: missingIncorporated });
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
    return out({ ...common, status: 'INCOMPLETE_HISTORY', reason: 'BASELINE_CONTENT_UNVERIFIED', unresolvedIds: idsOf(incorporated) });
  }

  // Confirmação explícita: incorpora as pendências confirmadas, somente como prefixo em ordem de data.
  // Pendências não confirmadas continuam pendentes. Repetir com as mesmas entradas não altera nada (idempotente).
  function applyConfirmedBaseline({ ticker, walletId, movements = [], baseline = null, confirmedIds = [] } = {}) {
    if (!baseline) return { baseline: null, error: 'NO_BASELINE_TO_CONFIRM', changed: false };
    if (baseline.historyProof) {
      const checked = reconcileTicker({ ticker, walletId, movements, position: null, baseline });
      if (checked.status === 'INCOMPLETE_HISTORY') return { baseline, error: 'HISTORY_INCOMPLETE', result: checked, changed: false };
      const confirmed = new Set((confirmedIds || []).map(String));
      const selected = (checked.pendingIds || []).filter(id => confirmed.has(String(id)));
      if (!selected.length) return { baseline, error: null, result: checked, changed: false };
      const prefix = [];
      for (const id of checked.pendingIds || []) { if (!confirmed.has(String(id))) break; prefix.push(String(id)); }
      if (prefix.length !== selected.length) return { baseline, error: 'CONFIRMATION_NOT_IN_DATE_ORDER', result: checked, changed: false };
      let next = baseline;
      for (const id of prefix) {
        const incorporated = new Set((next.historyProof.events || []).map(event => String(event.id)));
        const scopedMovements = movements.filter(m => incorporated.has(String(m?.id)) || String(m?.id) === id);
        const added = scopedMovements.find(movement => movementId(movement) === id);
        const operation = String(added?.operation || added?.op || 'compra').trim().toLowerCase();
        const changeType = SELL.has(operation) ? 'RESOLVE_SALE' : 'ADD';
        const result = recalculateCompleteHistory({ ticker, walletId, movements: scopedMovements, baseline: next, change: { type: changeType, id } });
        if (!result.ok) return { baseline, error: result.reason, result: checked, changed: false };
        next = result.baseline;
      }
      const final = reconcileTicker({ ticker, walletId, movements, position: null, baseline: next });
      return { baseline: next, error: null, result: final, proposed: final.proposed, applied: prefix, changed: true };
    }
    const result = reconcileTicker({ ticker, walletId, movements, position: null, baseline });
    if (result.status === 'INCOMPLETE_HISTORY' && result.reason !== 'BASELINE_CONTENT_UNVERIFIED') return { baseline, error: 'HISTORY_INCOMPLETE', result, changed: false };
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
      // A partial baseline is an opening/reference point, not an end-of-day
      // proof. Keep its boundary fixed so another confirmed event on the same
      // day can be replayed from the incorporated movement IDs.
      asOfDate: baseline.asOfDate,
      quantity: proposed.qty,
      totalCost: proposed.cost,
      incorporatedMovementIds: [...new Set([...(baseline.incorporatedMovementIds || []).map(String), ...selected.map(r => r.id)])].sort(),
    };
    return { baseline: next, error: null, result, proposed, applied: selected.map(r => r.id), changed: true };
  }

  // ---- SM189.76: resolução explícita de venda pendente e criação controlada de posição ----
  // Regras: venda só altera a posição quando há base reconciliada, a ordem está íntegra e a quantidade existe.
  // Valores internos em centavos inteiros e quantidades com 6 casas; nada é arredondado antes da baixa.
  function resolvePendingSale({ ticker, walletId, movements = [], baseline = null, saleId } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const effectiveWalletId = walletId ?? baseline?.walletId;
    const id = String(saleId ?? '');
    const fail = (error, extra = {}) => ({ ok: false, error, baseline, saleId: id, ...extra });
    const raw = (Array.isArray(movements) ? movements : []).find(m => m && String(m.id) === id && String(m.ticker || '').trim().toUpperCase() === code
      && (effectiveWalletId === undefined || effectiveWalletId === null || m.walletId === undefined || m.walletId === null || String(m.walletId) === String(effectiveWalletId)));
    if (!raw) return fail('SALE_NOT_FOUND');
    if (!baseline) return fail('NO_BASELINE');
    const incorporated = new Set((baseline.incorporatedMovementIds || []).map(String));
    const op = String(raw.operation || raw.op || 'compra').trim().toLowerCase();
    if (!SELL.has(op)) return fail('NOT_A_SALE');
    if (!isPending(raw)) return fail('SALE_NOT_PENDING');
    const editsIncludedMovement = incorporated.has(id)
      && (baseline.historyProof?.events || []).some(event => String(event.id) === id);
    if (incorporated.has(id) && !editsIncludedMovement) return fail('SALE_ALREADY_RESOLVED');
    const { rows } = normalizeRows(movements, code, effectiveWalletId);
    const sale = rows.find(r => r.id === id);
    if (!sale || sale.unknown) return fail('MOVEMENT_FIELDS_UNKNOWN');
    const earlier = rows.filter(r => r.id !== id && !incorporated.has(r.id) && (r.date < sale.date || (r.date === sale.date && String(r.id) < id)));
    if (earlier.length) return fail('EARLIER_OPERATION_PENDING', { unresolvedIds: earlier.map(r => r.id) });

    if (baseline.historyProof) {
      const saleIndex = rows.findIndex(row => row.id === id);
      const beforeRun = runAverageCost(0, 0, rows.slice(0, saleIndex));
      if (!beforeRun) return fail('SALE_EXCEEDS_HISTORY');
      if (sale.qty > beforeRun.qty + EPSILON) return fail('SALE_EXCEEDS_AVAILABLE', { available: beforeRun.qty });
      const full = sale.qty >= beforeRun.qty - EPSILON;
      const soldCents = full ? beforeRun.costCents : Math.round(beforeRun.costCents * sale.qty / beforeRun.qty);
      const qtyAfter = full ? 0 : roundQty(beforeRun.qty - sale.qty);
      const costAfterCents = full ? 0 : beforeRun.costCents - soldCents;
      const proceedsCents = Math.round(sale.qty * sale.price * 100);
      const saleFees = finiteOrNull(raw.fees);
      const saleFeesKnown = saleFees !== null && saleFees >= 0;
      const feesKnown = saleFeesKnown && beforeRun.acquisitionFeesKnown;
      const feesCents = saleFeesKnown ? Math.round(saleFees * 100) : 0;
      const realizedCents = proceedsCents - feesCents - soldCents;
      const confirmedMovements = movements.map(m => {
        if (String(m?.id) !== id) return m;
        const { reconciliationStatus, ...rest } = m;
        return rest;
      });
      const recalculated = recalculateCompleteHistory({
        ticker: code,
        walletId: effectiveWalletId,
        movements: confirmedMovements,
        baseline,
        change: { type: editsIncludedMovement ? 'EDIT' : 'RESOLVE_SALE', id },
      });
      if (!recalculated.ok) return fail(recalculated.reason);
      return {
        ok: true, error: null, saleId: id, baseline: recalculated.baseline,
        before: { qty: beforeRun.qty, cost: beforeRun.costCents / 100, avg_exact: beforeRun.qty > 0 ? beforeRun.costCents / beforeRun.qty / 100 : 0 },
        after: { qty: qtyAfter, cost: costAfterCents / 100, avg_exact: qtyAfter > EPSILON ? costAfterCents / qtyAfter / 100 : null, avg_price: qtyAfter > EPSILON ? fromCents(costAfterCents / qtyAfter) : null },
        soldQty: sale.qty, soldCost: soldCents / 100, proceeds: proceedsCents / 100,
        fees: saleFeesKnown ? saleFees : null, feesKnown,
        realized: realizedCents / 100,
      };
    }

    const qtyBefore = roundQty(Number(baseline.quantity) || 0);
    const costBeforeCents = toCents(baseline.totalCost || 0);
    if (sale.qty > qtyBefore + EPSILON) return fail('SALE_EXCEEDS_AVAILABLE', { available: qtyBefore });
    const full = sale.qty >= qtyBefore - EPSILON;
    const soldCents = full ? costBeforeCents : Math.round(costBeforeCents * sale.qty / qtyBefore);
    const qtyAfter = full ? 0 : roundQty(qtyBefore - sale.qty);
    const costAfterCents = full ? 0 : costBeforeCents - soldCents;
    const proceedsCents = Math.round(sale.qty * sale.price * 100);
    const saleFees = finiteOrNull(raw.fees);
    const saleFeesKnown = saleFees !== null && saleFees >= 0;
    const incorporatedIdsForFees = new Set((baseline.incorporatedMovementIds || []).map(String));
    const earlierBuyFeesKnown = !rows.some(row => row.id !== id && incorporatedIdsForFees.has(String(row.id)) && !row.isSale
      && (finiteOrNull(row.fees) === null || finiteOrNull(row.fees) < 0));
    const feesKnown = saleFeesKnown && earlierBuyFeesKnown;
    const feesCents = saleFeesKnown ? Math.round(saleFees * 100) : 0;
    const realizedCents = proceedsCents - feesCents - soldCents;
    const asOf = String(baseline.asOfDate || '');
    const next = {
      ...baseline,
      asOfDate: sale.date > asOf ? sale.date : asOf,
      quantity: qtyAfter,
      totalCost: costAfterCents / 100,
      incorporatedMovementIds: [...new Set([...incorporated, id])].sort(),
    };
    const resolvedBaseline = next;
    return {
      ok: true, error: null, saleId: id, baseline: resolvedBaseline,
      before: { qty: qtyBefore, cost: costBeforeCents / 100, avg_exact: qtyBefore > 0 ? costBeforeCents / qtyBefore / 100 : 0 },
      after: { qty: qtyAfter, cost: costAfterCents / 100, avg_exact: qtyAfter > EPSILON ? costAfterCents / qtyAfter / 100 : null, avg_price: qtyAfter > EPSILON ? fromCents(costAfterCents / qtyAfter) : null },
      soldQty: sale.qty, soldCost: soldCents / 100, proceeds: proceedsCents / 100,
      fees: saleFeesKnown ? saleFees : null, feesKnown,
      realized: realizedCents / 100,
    };
  }

  // Cria a posição atual a partir do histórico completo confirmado, inclusive vendas resolvidas.
  function createPositionFromHistory({ ticker, walletId, movements = [], existingAssets = [], confirmedComplete = false } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const fail = (error, extra = {}) => ({ ok: false, error, ...extra });
    if (!confirmedComplete) return fail('HISTORY_NOT_CONFIRMED');
    if ((existingAssets || []).some(a => String(a?.ticker || '').trim().toUpperCase() === code)) return fail('ASSET_ALREADY_EXISTS');
    const explicitWalletIds = new Set((Array.isArray(movements) ? movements : [])
      .filter(m => m && String(m.ticker || '').trim().toUpperCase() === code && m.walletId !== undefined && m.walletId !== null)
      .map(m => String(m.walletId)));
    if (walletId === undefined || walletId === null) {
      if (explicitWalletIds.size > 1) return fail('WALLET_SCOPE_AMBIGUOUS');
      walletId = [...explicitWalletIds][0] ?? null;
    }
    const { rows, duplicateCount, duplicateConflictCount } = normalizeRows(movements, code, walletId);
    if (rows.length === 0) return fail('NO_MOVEMENTS');
    if (duplicateConflictCount) return fail('DUPLICATE_MOVEMENT_CONFLICT');
    if (duplicateCount) return fail('DUPLICATE_MOVEMENT_ID');
    if (rows.some(r => r.unknown)) return fail('MOVEMENT_FIELDS_UNKNOWN');
    if (rows.some(r => r.pending)) return fail('SOURCE_PENDING_RECONCILIATION');
    if (rows.some(r => r.proof?.isRf || /renda\s*fixa|tesouro|reserva/i.test(r.proof?.type || ''))) return fail('UNSUPPORTED_ASSET_TYPE');
    const run = runAverageCost(0, 0, rows);
    if (!run) return fail('SALE_EXCEEDS_HISTORY');
    if (run.qty <= EPSILON) return fail('NO_POSITION_FROM_HISTORY');
    const ids = rows.map(r => r.id).sort();
    const avgExact = run.costCents / run.qty / 100;
    return {
      ok: true, error: null,
      asset: {
        ticker: code,
        qty: run.qty,
        avg_price: fromCents(run.costCents / run.qty),
        avg_exact: avgExact,
        reconciliationBaseline: {
          version: 1, walletId: walletId ?? null, ticker: code, origin: 'MANUAL',
          asOfDate: rows[rows.length - 1].date, quantity: run.qty, totalCost: run.costCents / 100,
          coverage: 'COMPLETE', incorporatedMovementIds: ids,
          historyProof: historyProofFor(rows),
        },
      },
    };
  }

  // Opens an app-tracked position from one explicitly entered purchase without
  // claiming that older broker history was reconstructed. Later movements can
  // advance this PARTIAL baseline; the opening trade itself is never duplicated.
  function createPositionFromOpeningMovement({ ticker, walletId, movement, confirmedNoPriorPosition = false } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const fail = error => ({ ok: false, error, asset: null });
    if (!code || !movement || String(movement.ticker || '').trim().toUpperCase() !== code) return fail('OPENING_MOVEMENT_IDENTITY_INVALID');
    const operation = String(movement.operation || movement.op || 'compra').trim().toLowerCase();
    if (!BUY.has(operation)) return fail('OPENING_MOVEMENT_MUST_BE_PURCHASE');
    const effectiveWalletId = walletId ?? movement.walletId ?? null;
    const normalized = normalizeRows([movement], code, effectiveWalletId);
    if (normalized.duplicateConflictCount || normalized.duplicateCount) return fail('DUPLICATE_MOVEMENT_ID');
    if (normalized.rows.length !== 1 || normalized.rows[0].unknown) return fail('MOVEMENT_FIELDS_UNKNOWN');
    if (normalized.rows[0].pending) return fail('SOURCE_PENDING_RECONCILIATION');
    const row = normalized.rows[0];
    if (row.proof?.isRf || /renda\s*fixa|tesouro|reserva/i.test(row.proof?.type || '')) return fail('UNSUPPORTED_ASSET_TYPE');
    if (confirmedNoPriorPosition === true) {
      const complete = createPositionFromHistory({
        ticker: code, walletId: effectiveWalletId, movements: [movement], existingAssets: [], confirmedComplete: true,
      });
      if (!complete.ok) return fail(complete.error);
      const baseline = { ...complete.asset.reconciliationBaseline, origin: 'DERIVED', openingPosition: 'NONE' };
      return { ...complete, asset: { ...complete.asset, reconciliationBaseline: baseline } };
    }
    const priorDate = new Date(`${row.date}T00:00:00.000Z`);
    if (!Number.isFinite(priorDate.getTime())) return fail('MOVEMENT_DATE_UNKNOWN');
    priorDate.setUTCDate(priorDate.getUTCDate() - 1);
    const baseline = {
      version: 1,
      walletId: effectiveWalletId == null ? null : String(effectiveWalletId),
      ticker: code,
      origin: 'DERIVED',
      asOfDate: priorDate.toISOString().slice(0, 10),
      quantity: 0,
      totalCost: 0,
      coverage: 'PARTIAL',
      incorporatedMovementIds: [],
    };
    const applied = applyConfirmedBaseline({
      ticker: code, walletId: effectiveWalletId, movements: [movement], baseline, confirmedIds: [row.id],
    });
    if (applied.error || !applied.changed || !applied.proposed || applied.proposed.qty <= EPSILON) return fail(applied.error || 'OPENING_POSITION_NOT_CREATED');
    return {
      ok: true,
      error: null,
      asset: {
        ticker: code,
        qty: applied.proposed.qty,
        avg_price: applied.proposed.avg_price,
        avg_exact: applied.proposed.avg_exact,
        reconciliationBaseline: applied.baseline,
      },
    };
  }

  // ---- SM189.77B: resultado realizado por reprodução do histórico completo ----
  // Só com cobertura COMPLETE (histórico iniciado do zero). Vendas pendentes tornam o total incompleto.
  function realizedFromTrackedBaseline({ ticker, walletId, movements = [], baseline = null } = {}) {
    const code=String(ticker||'').trim().toUpperCase();
    const ids=Array.isArray(baseline?.incorporatedMovementIds)?baseline.incorporatedMovementIds.map(String):[];
    const fail=(reason, extra={})=>({ticker:code,status:'INCOMPLETE',scope:'APP_TRACKED',historyComplete:false,reason,sales:[],realizedTotal:null,...extra});
    const asOf=normalizeIsoDate(baseline?.asOfDate);
    if(!code||String(baseline?.ticker||'').trim().toUpperCase()!==code||baseline?.version!==1
      ||baseline?.origin!=='DERIVED'||baseline?.coverage!=='PARTIAL'||!/^\d{4}-\d{2}-\d{2}$/.test(asOf)
      ||new Set(ids).size!==ids.length||ids.length===0) return fail('TRACKED_BASELINE_UNVERIFIABLE');
    const normalized=normalizeRows(movements,code,walletId??baseline.walletId??null);
    if(normalized.duplicateCount||normalized.duplicateConflictCount) return fail('DUPLICATE_MOVEMENT_CONFLICT');
    const idSet=new Set(ids);
    const currentIds=new Set(normalized.rows.map(row=>String(row.id)));
    const missing=ids.filter(id=>!currentIds.has(id));
    if(missing.length) return fail('INCORPORATED_MOVEMENT_MISSING',{unresolvedIds:missing});
    const trackedRows=normalized.rows.filter(row=>idSet.has(String(row.id)));
    // The reference date is the coverage boundary, not a claim that all
    // incorporated app-tracked events occurred on or before it. Explicit IDs
    // prove which later movements are already reflected in this baseline;
    // replay below verifies their identity, order and derived balance.
    if(trackedRows.some(row=>row.unknown||!row.proof)) return fail('MOVEMENT_FIELDS_UNKNOWN');
    if(trackedRows.some(row=>row.pending)) return fail('TRACKED_MOVEMENT_PENDING');
    if(!trackedRows.length||trackedRows[0].isSale) return fail('TRACKED_OPENING_PURCHASE_UNPROVEN');
    const run=runAverageCost(0,0,trackedRows);
    if(!run) return fail('SALE_EXCEEDS_TRACKED_POSITION');
    const quantity=finitePresentNumber(baseline.quantity);
    const cost=finitePresentNumber(baseline.totalCost);
    if(quantity===null||cost===null||run.qty!==roundQty(quantity)||run.costCents!==toCents(cost)) return fail('TRACKED_BASELINE_DERIVED_VALUES_MISMATCH');
    const postBaseline=normalized.rows.filter(row=>!idSet.has(String(row.id)));
    if(postBaseline.some(row=>row.date<=asOf)) return fail('UNINCORPORATED_MOVEMENT_BEFORE_BASELINE',{unresolvedIds:postBaseline.filter(row=>row.date<=asOf).map(row=>String(row.id))});
    let qty=quantity;
    let costCents=toCents(cost);
    let acquisitionFeesKnown=run.acquisitionFeesKnown;
    let realizedCents=run.realizedCents;
    let feesKnown=run.feesKnown;
    const sales=[...run.sales];
    const unresolved=[];
    let blockedReason=null;
    for(let index=0;index<postBaseline.length;index++){
      const row=postBaseline[index];
      if(row.unknown){ blockedReason='MOVEMENT_FIELDS_UNKNOWN'; unresolved.push(...postBaseline.slice(index).map(item=>String(item.id))); break; }
      if(row.pending){ blockedReason='MOVEMENT_PENDING_RECONCILIATION'; unresolved.push(...postBaseline.slice(index).map(item=>String(item.id))); break; }
      const replay=runAverageCost(qty,costCents,[row],acquisitionFeesKnown);
      if(!replay){ blockedReason='SALE_EXCEEDS_TRACKED_POSITION'; unresolved.push(...postBaseline.slice(index).map(item=>String(item.id))); break; }
      qty=replay.qty;
      costCents=replay.costCents;
      acquisitionFeesKnown=replay.acquisitionFeesKnown;
      realizedCents+=replay.realizedCents;
      feesKnown=feesKnown&&replay.feesKnown;
      sales.push(...replay.sales);
    }
    return {ticker:code,status:'PARTIAL',scope:'APP_TRACKED',historyComplete:false,
      reason:blockedReason|| (postBaseline.length?'POST_BASELINE_REPLAY':'PRE_TRACKING_HISTORY_UNKNOWN'),
      sales,realizedTotal:fromCents(realizedCents),unresolvedIds:unresolved,
      feesKnown:feesKnown&&acquisitionFeesKnown,acquisitionFeesKnown,position:{qty,cost:fromCents(costCents)}};
  }

  function realizedFromHistory({ ticker, walletId, movements = [], coverage = null, baseline = null, manualReference = null, allowedMovementIds = null } = {}) {
    const code = String(ticker || '').trim().toUpperCase();
    const base = { ticker: code, status: 'UNKNOWN', reason: null, sales: [], realizedTotal: null };
    if (manualReference) {
      const replay = replayManualCostBasis({ ticker: code, walletId, movements, baseline: manualReference, allowedMovementIds });
      if (!replay.ok) return { ...base, status: 'INCOMPLETE', scope: 'POST_REFERENCE', historyComplete: false, reason: replay.reason };
      return { ...base, status: 'PARTIAL', scope: 'POST_REFERENCE', historyComplete: false,
        reason: 'PRE_REFERENCE_HISTORY_UNKNOWN', sales: replay.sales, realizedTotal: replay.realized };
    }
    if(baseline?.coverage==='PARTIAL'&&baseline?.origin==='DERIVED'){
      return {...base,...realizedFromTrackedBaseline({ticker:code,walletId,movements,baseline})};
    }
    const hasCompleteProof = baseline?.coverage === 'COMPLETE' && baseline?.historyProof?.version === 1
      && baseline.historyProof.complete === true && Array.isArray(baseline.historyProof.events);
    if (baseline ? !(coverage === 'COMPLETE' && hasCompleteProof) : coverage !== 'COMPLETE') {
      return { ...base, reason: 'HISTORY_NOT_COMPLETE' };
    }
    const { rows } = normalizeRows(movements, code, walletId);
    if (rows.some(r => r.unknown)) return { ...base, reason: 'MOVEMENT_FIELDS_UNKNOWN' };
    if (baseline && completeHistoryCheck({ rows, baseline }).status !== 'CONSISTENT') {
      return { ...base, status: 'INCOMPLETE', reason: 'HISTORY_NOT_COMPLETE' };
    }
    if (rows.some(r => r.pending && r.isSale)) {
      return { ...base, status: 'INCOMPLETE', reason: 'SALE_PENDING_RECONCILIATION' };
    }
    let qty = 0;
    let costCents = 0;
    let realizedCents = 0;
    let acquisitionFeesKnown = true;
    const sales = [];
    for (const row of rows) {
      if (!row.isSale) {
        qty = roundQty(qty + row.qty);
        costCents += Math.round(row.qty * row.price * 100);
        const fees = finiteOrNull(row.fees);
        if (fees === null || fees < 0) acquisitionFeesKnown = false;
        else costCents += Math.round(fees * 100);
        continue;
      }
      if (row.qty > qty + EPSILON) return { ...base, status: 'INCOMPLETE', reason: 'SALE_EXCEEDS_HISTORY' };
      const full = row.qty >= qty - EPSILON;
      const soldCents = full ? costCents : Math.round(costCents * row.qty / qty);
      const proceedsCents = Math.round(row.qty * row.price * 100);
      const saleFees = finiteOrNull(row.fees);
      const saleFeesKnown = saleFees !== null && saleFees >= 0;
      const feesKnown = saleFeesKnown && acquisitionFeesKnown;
      const feesCents = saleFeesKnown ? Math.round(saleFees * 100) : 0;
      const itemRealizedCents = proceedsCents - feesCents - soldCents;
      realizedCents += itemRealizedCents;
      sales.push({ id: row.id, date: row.date, qty: row.qty, price: row.price, proceeds: proceedsCents / 100, soldCost: soldCents / 100, fees: saleFeesKnown ? saleFees : null, feesKnown, saleFeesKnown, acquisitionFeesKnown, realized: itemRealizedCents / 100 });
      qty = full ? 0 : roundQty(qty - row.qty);
      costCents = full ? 0 : costCents - soldCents;
      if (full) acquisitionFeesKnown = true;
    }
    return { ...base, status: 'CONFIRMED', scope: 'FULL_HISTORY', historyComplete: true, reason: null, sales, realizedTotal: realizedCents / 100 };
  }

  return { evaluateTicker, evaluatePortfolio, reconcileTicker, recalculateCompleteHistory, replayManualCostBasis, applyConfirmedBaseline, resolvePendingSale, createPositionFromHistory, createPositionFromOpeningMovement, realizedFromHistory, EPSILON };
}));
