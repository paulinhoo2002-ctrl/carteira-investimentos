'use strict';
// SM189.74B — schema opcional de base de conciliação por posição (versão 1).
// Função pura de validação e normalização. Ausência de base = proveniência NÃO comprovada, nunca saldo zero.
(function expose(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PositionBaseline = api;
}(typeof globalThis === 'object' ? globalThis : this, function createPositionBaseline() {
  const VERSION = 1;
  const ORIGINS = new Set(['MANUAL', 'IMPORTED', 'DERIVED', 'UNKNOWN']);
  const COVERAGE = new Set(['COMPLETE', 'PARTIAL', 'UNKNOWN']);
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const ID_MAX = 120;

  // Identidade estável: ticker sozinho não identifica posição quando há mais de uma carteira.
  function positionIdentity(walletId, ticker) {
    const wallet = walletId === undefined || walletId === null || String(walletId).trim() === '' ? 'default' : String(walletId).trim();
    return `${wallet}::${String(ticker || '').trim().toUpperCase()}`;
  }

  function isMoneyCents(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Math.abs(Math.round(value * 100) - value * 100) < 1e-6;
  }

  function parseHistoryProof(raw, ticker, walletId, coverage, ids) {
    if (raw === undefined || raw === null) return { ok: true, historyProof: null };
    if (coverage !== 'COMPLETE' || !raw || typeof raw !== 'object' || Array.isArray(raw)
      || raw.version !== 1 || raw.complete !== true || !Array.isArray(raw.events) || raw.events.length > 10000) {
      return { ok: false, reason: 'BASELINE_HISTORY_PROOF_INVALID' };
    }
    const events = [];
    const seen = new Set();
    for (const event of raw.events) {
      if (!event || typeof event !== 'object' || Array.isArray(event)) return { ok: false, reason: 'BASELINE_HISTORY_EVENT_INVALID' };
      const id = String(event.id ?? '');
      const code = String(event.ticker || '').trim().toUpperCase();
      const operation = String(event.operation || '').trim().toLowerCase();
      const date = String(event.date || '');
      const qty = Number(event.qty);
      const price = Number(event.price);
      const feesInput = event.fees;
      const feesMissing = feesInput === undefined || feesInput === null || String(feesInput).trim() === '';
      const fees = feesMissing ? null : Number(feesInput);
      if (!id || id.length > ID_MAX || seen.has(id) || code !== ticker
        || !['compra', 'buy', 'purchase', 'aporte', 'venda', 'sell'].includes(operation)
        || !DATE_RE.test(date) || !Number.isFinite(qty) || qty <= 0
        || !Number.isFinite(price) || price <= 0
        || fees !== null && (!Number.isFinite(fees) || fees < 0)
        || event.walletId !== null && typeof event.walletId !== 'string'
        || (event.walletId ?? null) !== (walletId ?? null)
        || typeof event.type !== 'string' || typeof event.kind !== 'string'
        || typeof event.isRf !== 'boolean' || event.isRf || /renda\s*fixa|tesouro|reserva/i.test(event.type)) {
        return { ok: false, reason: 'BASELINE_HISTORY_EVENT_INVALID' };
      }
      seen.add(id);
      events.push({
        id, ticker: code, walletId: event.walletId, operation, date,
        qty: Math.round(qty * 1e6) / 1e6,
        price,
        fees,
        type: event.type.trim(),
        kind: event.kind.trim().toLowerCase(),
        isRf: event.isRf,
      });
    }
    const proofIds = [...seen].sort();
    if (JSON.stringify(proofIds) !== JSON.stringify(ids)) return { ok: false, reason: 'BASELINE_HISTORY_IDS_MISMATCH' };
    events.sort((a, b) => a.id.localeCompare(b.id));
    return { ok: true, historyProof: { version: 1, complete: true, events } };
  }

  // Valida um registro de base. Retorna { ok, baseline, reason }. Campos desconhecidos são ignorados, nunca copiados.
  function parseBaseline(raw) {
    if (raw === undefined || raw === null) return { ok: true, baseline: null, reason: 'NO_BASELINE' };
    if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, baseline: null, reason: 'BASELINE_NOT_OBJECT' };
    const version = raw.version;
    if (version !== VERSION) {
      return { ok: false, baseline: null, reason: Number.isInteger(version) && version > VERSION ? 'UNSUPPORTED_FUTURE_VERSION' : 'BASELINE_VERSION_INVALID' };
    }
    const ticker = String(raw.ticker || '').trim().toUpperCase();
    if (!ticker) return { ok: false, baseline: null, reason: 'BASELINE_TICKER_MISSING' };
    if (!ORIGINS.has(raw.origin)) return { ok: false, baseline: null, reason: 'BASELINE_ORIGIN_INVALID' };
    if (!COVERAGE.has(raw.coverage)) return { ok: false, baseline: null, reason: 'BASELINE_COVERAGE_INVALID' };
    if (typeof raw.asOfDate !== 'string' || !DATE_RE.test(raw.asOfDate)) return { ok: false, baseline: null, reason: 'BASELINE_DATE_INVALID' };
    if (typeof raw.quantity !== 'number' || !Number.isFinite(raw.quantity) || raw.quantity < 0) return { ok: false, baseline: null, reason: 'BASELINE_QUANTITY_INVALID' };
    if (!isMoneyCents(raw.totalCost)) return { ok: false, baseline: null, reason: 'BASELINE_COST_INVALID' };
    if (!Array.isArray(raw.incorporatedMovementIds)) return { ok: false, baseline: null, reason: 'BASELINE_MOVEMENTS_INVALID' };
    const ids = raw.incorporatedMovementIds.map(id => String(id));
    if (ids.some(id => id.length === 0 || id.length > ID_MAX)) return { ok: false, baseline: null, reason: 'BASELINE_MOVEMENT_ID_INVALID' };
    if (new Set(ids).size !== ids.length) return { ok: false, baseline: null, reason: 'BASELINE_MOVEMENT_DUPLICATED' };
    const sortedIds = [...ids].sort();
    const proof = parseHistoryProof(raw.historyProof, ticker, raw.walletId ?? null, raw.coverage, sortedIds);
    if (!proof.ok) return { ok: false, baseline: null, reason: proof.reason };
    const walletId = raw.walletId === undefined || raw.walletId === null ? null : String(raw.walletId);
    const baseline = {
      version: VERSION,
      walletId,
      positionId: positionIdentity(walletId, ticker),
      ticker,
      origin: raw.origin,
      asOfDate: raw.asOfDate,
      quantity: Math.round(raw.quantity * 1e6) / 1e6,
      totalCost: Math.round(raw.totalCost * 100) / 100,
      coverage: raw.coverage,
      incorporatedMovementIds: [...ids].sort(),
      ...(proof.historyProof ? { historyProof: proof.historyProof } : {}),
      confirmedAt: typeof raw.confirmedAt === 'string' ? raw.confirmedAt : null,
    };
    return { ok: true, baseline, reason: null };
  }

  // Compara duas bases para detectar alteração concorrente: mesma identidade, mesma versão e mesmo conteúdo essencial.
  function baselinesEqual(a, b) {
    if (!a || !b) return a === b;
    return a.positionId === b.positionId && a.asOfDate === b.asOfDate && a.quantity === b.quantity
      && a.totalCost === b.totalCost && a.coverage === b.coverage
      && JSON.stringify(a.incorporatedMovementIds) === JSON.stringify(b.incorporatedMovementIds)
      && JSON.stringify(a.historyProof || null) === JSON.stringify(b.historyProof || null);
  }

  return { VERSION, positionIdentity, parseBaseline, baselinesEqual };
}));
