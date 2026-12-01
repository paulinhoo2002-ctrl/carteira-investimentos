(function(root, factory){
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  root.FinanceCore=api;
})(typeof globalThis!=='undefined' ? globalThis : window, function(){
  const defaults={
    isRendaFixaAsset(a){ return String(a?.type||'').trim()==='Renda Fixa'; },
    rfValues(a){
      const qty=Number(a?.qty)||0;
      const avg=Number(a?.avg_price)||0;
      const currentStored=Number(a?.current_price)||0;
      const appliedSource=[a?.rf_applied_value,a?.fixed_initial_value,a?.appliedValue,a?.initialValue]
        .find(value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0);
      const grossRaw=Number(a?.rf_gross_value ?? a?.fixed_gross_value ?? a?.marketValue ?? a?.currentValue ?? 0)||0;
      const liquidRaw=Number(a?.rf_liquid_value ?? a?.fixed_current_value ?? a?.liquidValue ?? 0)||0;
      const irIof=Number(a?.rf_ir_iof ?? a?.ir_iof ?? a?.iriof ?? 0)||0;
      const unavailable=Number(a?.rf_unavailable_value ?? a?.unavailableValue ?? 0)||0;
      const manualProfitRaw=a?.rf_profit_value;
      const manualProfitSource=String(a?.rf_profit_source || '').toLowerCase();
      const fixedInitial=Number(a?.fixed_initial_value)||0;
      const fixedCurrent=Number(a?.fixed_current_value)||0;
      const fixedGross=Number(a?.fixed_gross_value)||0;
      const hasQty=a?.qty!==null&&a?.qty!==undefined&&String(a.qty).trim()!==''&&Number.isFinite(Number(a.qty));
      const hasAvg=a?.avg_price!==null&&a?.avg_price!==undefined&&String(a.avg_price).trim()!==''&&Number.isFinite(Number(a.avg_price));
      const applied=appliedSource!==undefined ? Number(appliedSource) : hasQty&&hasAvg&&Number(a.qty)>=0&&Number(a.avg_price)>=0 ? qty*avg : null;
      const liquidCandidate=liquidRaw>0 ? liquidRaw : fixedCurrent>0 ? fixedCurrent : currentStored>0 ? currentStored : 0;
      const grossCandidate=grossRaw>0 ? grossRaw : fixedGross>0 ? fixedGross : 0;
      const current=liquidCandidate>0 ? liquidCandidate : grossCandidate>0 ? grossCandidate : (applied>0 ? applied : null);
      const hasExplicitCurrent=liquidCandidate>0 || grossCandidate>0 || fixedCurrent>0 || (currentStored>0 && Math.abs(currentStored-applied) > 0.0001);
      const derivedProfit=Number.isFinite(current) && Number.isFinite(applied) && applied>0 ? current-applied : null;
      const hasManualProfit=manualProfitRaw!==undefined && manualProfitRaw!==null && String(manualProfitRaw).trim()!=='' && manualProfitSource!=='derived';
      const profit=hasManualProfit ? Number(manualProfitRaw)||0 : derivedProfit;
      const rentab=(Number.isFinite(profit) && applied>0) ? (profit/applied)*100 : null;
      return { qty, avg, applied, current, currentStored, fixedInitial, fixedCurrent, gross: grossCandidate, liquid: liquidCandidate, irIof, unavailable, profit, rentab, hasExplicitCurrent, hasManualProfit };
    }
  };

  let deps={...defaults};
  const hasFn=v=>typeof v==='function';
  const getIsRendaFixaAsset=()=>deps.isRendaFixaAsset || defaults.isRendaFixaAsset;
  const getRfValues=()=>deps.rfValues || defaults.rfValues;

  function configure(nextDeps={}){
    deps={
      isRendaFixaAsset: hasFn(nextDeps.isRendaFixaAsset) ? nextDeps.isRendaFixaAsset : defaults.isRendaFixaAsset,
      rfValues: hasFn(nextDeps.rfValues) ? nextDeps.rfValues : defaults.rfValues
    };
    return api;
  }

  function assetAppliedValue(a){
    if(getIsRendaFixaAsset()(a)) return getRfValues()(a).applied;
    if(a?.avg_manual===true && a?.manualCostBasis?.mode==='MANUAL' && a.manualCostBasis?.current?.status!=='CURRENT') return null;
    const hasNumber=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value));
    if(!hasNumber(a?.qty)) return null;
    const quantity=Number(a.qty);
    if(quantity===0) return 0;
    if(quantity<0||!hasNumber(a?.avg_price)) return null;
    const averagePrice=Number(a.avg_price);
    if(averagePrice<0) return null;
    const applied=quantity*averagePrice;
    return Number.isFinite(applied) ? applied : null;
  }

  function assetCurrentValue(a){
    return getIsRendaFixaAsset()(a) ? getRfValues()(a).current : (Number(a?.qty)||0) * (Number(a?.current_price)||0);
  }

  function assetJurosValue(a){
    if(!getIsRendaFixaAsset()(a)) return null;
    const v=getRfValues()(a);
    return Number.isFinite(v.profit) ? v.profit : null;
  }

  function assetRentabPct(a){
    if(!getIsRendaFixaAsset()(a)){
      const qty=Number(a?.qty);
      const applied=assetAppliedValue(a);
      const avg=Number.isFinite(qty)&&qty>0&&Number.isFinite(applied)?applied/qty:null;
      const current=Number(a?.current_price)||0;
      return Number.isFinite(avg)&&avg>0&&current>0 ? ((current-avg)/avg)*100 : null;
    }
    const v=getRfValues()(a);
    return Number.isFinite(v.rentab) ? v.rentab : null;
  }

  const api={configure,assetAppliedValue,assetCurrentValue,assetJurosValue,assetRentabPct};
  return api;
});
