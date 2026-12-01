(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof document !== 'undefined' && document.currentScript) {
    root.buildReportAssetRow = api.buildReportAssetRow;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  function buildReportAssetRow(asset, deps) {
    const applied = deps.assetAppliedValue(asset);
    const current = deps.assetCurrentValue(asset);
    const result = Number.isFinite(current) && Number.isFinite(applied) ? current - applied : null;
    const manualProjectionCurrent=asset?.avg_manual!==true || asset?.manualCostBasis?.mode!=='MANUAL' || asset?.manualCostBasis?.current?.status==='CURRENT';
    const avgPrice = manualProjectionCurrent && asset.avg_price !== null && asset.avg_price !== undefined
      && String(asset.avg_price).trim() !== '' && Number.isFinite(Number(asset.avg_price))
      ? Number(asset.avg_price)
      : null;
    const metaForType = deps.metaTicker(asset.ticker);
    const metaForSector = deps.metaTicker(asset.ticker);

    return {
      ticker: String(asset.ticker || '').trim() || '—',
      name: String(asset.name || asset.product || asset.ticker || '').trim() || '—',
      type: deps.normalizeType(asset.type || metaForType.type || 'Ação', 'Ação'),
      sector: String(asset.sector || metaForSector.sector || '').trim() || '—',
      qty: Number(asset.qty) || 0,
      avgPrice,
      currentPrice: Number(asset.current_price) || 0,
      applied,
      current,
      result,
      resultPct: applied > 0 && Number.isFinite(result) ? (result / applied) * 100 : null,
      source: String(asset.source || asset.quoteSource || '').trim() || '—',
      updatedAt: String(asset.updated_at || asset.quoteUpdatedAt || '').trim() || '—'
    };
  }

  return { buildReportAssetRow };
});
