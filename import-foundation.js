/* Read-only import identity and reconciliation primitives.
 * This module deliberately does not parse files, write data or calculate money.
 */
(function initImportFoundation(root, factory){
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  if(root) root.ImportFoundation=api;
})(typeof globalThis!=='undefined'?globalThis:this, function createImportFoundation(){
  const RELIABLE_BROKERS=new Set(['B3','INTER','XP','BTG']);
  const RELIABLE_SOURCES=new Set(['B3','B3_MOVEMENTS_XLSX','B3_DIVIDENDS_XLSX','B3_POSITION_XLSX','B3_CORPORATE_EVENTS_XLSX','BROKERAGE_NOTE','BROKERAGE_NOTE_PDF','BROKER_NOTE','BROKER_NOTE_PDF']);
  const IDENTITY_SENTINELS=new Set(['UNKNOWN','N_A','NA','NONE','NULL','UNDEFINED','NOT_AVAILABLE','-']);
  const MONEY_FIELDS=[
    [['unitPriceCents','unit_price_cents'],['unitPrice','price','preco','precoUnitario']],
    [['grossValueCents','gross_value_cents'],['grossValue','gross','total','valor','valorOperacao','value']],
    [['netValueCents','net_value_cents'],['netValue','net']],
    [['feesCents','fees_cents'],['fees','feesTotal','taxas','corretagem']]
  ];
  const IDENTITY_ALIAS_GROUPS=[
    ['assetId',['assetId','idAtivo']],
    ['isin',['isin']],
    ['ticker',['ticker','symbol','code']],
    ['security',['security','securityName','name']]
  ];
  const IDENTITY_CONFLICT_GROUPS=[
    ['assetId',['assetId','idAtivo']],
    ['ticker',['ticker','symbol']],
    ['accountId',['accountId','account_id','accountNumber','account_number','contaId','numeroConta']]
  ];
  const cleanText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
  const cleanKey=value=>cleanText(value).replace(/[^A-Z0-9._:-]+/g,'_');
  const opaqueKey=value=>String(value??'').trim();
  const canonicalBroker=value=>cleanKey(value);
  const unreliableIdentityPart=value=>IDENTITY_SENTINELS.has(cleanKey(value));
  const knownSource=value=>RELIABLE_SOURCES.has(cleanKey(value));
  const fingerprintPart=part=>part.ambiguous?`CONFLICT:${JSON.stringify(part.values)}`:part.value;
  function identityPart(record={},names=[],normalize=value=>String(value).trim()){
    const values=names.map(name=>record?.[name])
      .filter(value=>value!==undefined&&value!==null&&String(value).trim()!=='')
      .map(value=>String(value).trim());
    const unique=[...new Set(values.map(normalize))];
    return {value:unique.length===1?unique[0]:'',values:unique,present:unique.length>0,ambiguous:unique.length>1};
  }

  function normalizeDate(value){
    const raw=String(value??'').trim();
    if(!raw) return '';
    let match=raw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?=$|[Tt\s])/);
    if(!match) match=raw.match(/^(\d{2})\/(\d{2})\/(\d{4})(?=$|[Tt\s])/);
    if(!match) return '';
    const year=Number(match[1].length===4?match[1]:match[3]);
    const month=Number(match[1].length===4?match[2]:match[2]);
    const day=Number(match[1].length===4?match[3]:match[1]);
    const date=new Date(Date.UTC(year,month-1,day));
    if(date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) return '';
    return `${year.toString().padStart(4,'0')}-${month.toString().padStart(2,'0')}-${day.toString().padStart(2,'0')}`;
  }

  function normalizeMoneyCentsStrict(value){
    if(typeof value==='number' && !Number.isFinite(value)) return null;
    let raw=String(value??'').trim().replace(/^R\$\s*/i,'').replace(/\s/g,'');
    if(!raw) return null;
    if(raw.includes(',') && raw.includes('.')) raw=raw.lastIndexOf(',')>raw.lastIndexOf('.')?raw.replace(/\./g,'').replace(',','.'):raw.replace(/,/g,'');
    else if(raw.includes(',')) raw=raw.replace(',','.');
    const match=raw.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
    if(!match) return null;
    const fraction=match[3]||'';
    if(fraction.length>2) return null;
    const cents=Number(`${match[1]}${match[2]}${fraction.padEnd(2,'0')}`);
    return Number.isSafeInteger(cents)?cents:null;
  }

  function normalizeMoneyCents(value){
    return normalizeMoneyCentsStrict(value);
  }

  function normalizeIntegerCents(value){
    if(typeof value==='number') return Number.isSafeInteger(value)?value:null;
    const raw=String(value??'').trim();
    if(!/^-?\d+$/.test(raw)) return null;
    const cents=Number(raw);
    return Number.isSafeInteger(cents)?cents:null;
  }

  function firstPresent(record, names){
    for(const name of names){
      const value=record?.[name];
      if(value!==undefined && value!==null && String(value).trim()!=='') return value;
    }
    return undefined;
  }

  function eventAmountCents(event, centsNames, decimalNames){
    const candidates=[
      ...centsNames.map(name=>({value:event?.[name],normalize:normalizeIntegerCents})),
      ...decimalNames.map(name=>({value:event?.[name],normalize:normalizeMoneyCentsStrict}))
    ].filter(item=>item.value!==undefined && item.value!==null && String(item.value).trim()!=='');
    const normalized=candidates.map(item=>item.normalize(item.value));
    if(normalized.some(value=>value===null) || new Set(normalized).size>1) return null;
    return normalized[0]??null;
  }

  function normalizeQuantity(value){
    const raw=String(value??'').trim().replace(/\s/g,'');
    if(!raw) return '';
    const normalized=raw.includes(',')&&raw.includes('.')?raw.replace(/\./g,'').replace(',','.'):raw.replace(',','.');
    const number=Number(normalized);
    return Number.isFinite(number)?number.toFixed(8).replace(/0+$/,'').replace(/\.$/,''):'';
  }

  function identityAliasValues(record={},names=[],normalize=cleanKey){
    return [...new Set(names.map(name=>normalize(record?.[name])).filter(Boolean))];
  }

  function hasConflictingIdentityAliases(record={}){
    return IDENTITY_CONFLICT_GROUPS.some(([kind,names])=>identityAliasValues(record,names,kind==='accountId'?opaqueKey:cleanKey).length>1);
  }

  function resolveExactIdentity(record={}){
    for(const [kind,names] of IDENTITY_ALIAS_GROUPS){
      const conflictNames=IDENTITY_CONFLICT_GROUPS.find(([conflictKind])=>conflictKind===kind)?.[1];
      if(conflictNames&&identityAliasValues(record,conflictNames).length>1) return '';
      const values=names.map(name=>cleanKey(record?.[name])).filter(Boolean);
      if(values.length) return `${kind}:${values[0]}`;
    }
    return '';
  }

  function fnv1a(value){
    let hash=2166136261;
    for(const char of String(value)){
      hash^=char.charCodeAt(0);
      hash=Math.imul(hash,16777619);
    }
    return (hash>>>0).toString(16).padStart(8,'0');
  }

  function eventAmountFingerprint(event, centsNames, decimalNames){
    const names=[...centsNames,...decimalNames];
    const present=names.filter(name=>event?.[name]!==undefined && event?.[name]!==null && String(event[name]).trim()!=='');
    if(!present.length) return '';
    const cents=eventAmountCents(event,centsNames,decimalNames);
    if(cents!==null) return cents;
    const invalid=JSON.stringify(present.map(name=>[name,String(event[name]).trim()]));
    return `INVALID:${fnv1a(invalid)}`;
  }

  function eventFingerprint(event={}){
    const sourcePart=identityPart(event,['source','sourceType'],cleanKey);
    const brokerPart=identityPart(event,['institution','broker'],canonicalBroker);
    const documentPart=identityPart(event,['documentId','documentIdentity'],opaqueKey);
    const notePart=identityPart(event,['noteNumber','numeroNota'],opaqueKey);
    const eventPart=identityPart(event,['sourceEventId','sourceExecutionId','executionId','tradeId','transactionId','eventId'],opaqueKey);
    const sequencePart=identityPart(event,['executionSequence','execution_sequence','sequence','sequencia'],opaqueKey);
    const fields=[
      fingerprintPart(sourcePart),
      cleanKey(event.eventType||event.type||event.operation),
      normalizeDate(event.date||event.tradeDate||event.paymentDate),
      normalizeDate(event.settlementDate||event.dataLiquidacao),
      resolveExactIdentity(event),
      normalizeQuantity(event.quantity??event.qty),
      ...MONEY_FIELDS.map(([centsNames,decimalNames])=>eventAmountFingerprint(event,centsNames,decimalNames)),
      cleanKey(event.market||event.marketType),
      String(event.financialEvidence??''),
      fingerprintPart(brokerPart),
      fingerprintPart(identityPart(event,['accountId','account_id','accountNumber','account_number','contaId','numeroConta'],opaqueKey)),
      fingerprintPart(documentPart.present?documentPart:notePart),
      documentPart.present?fingerprintPart(notePart):'',
      fingerprintPart(eventPart),
      fingerprintPart(sequencePart)
    ];
    return `evt-${fnv1a(fields.join('|'))}`;
  }

  function sourceFingerprint(source={}){
    const rows=(Array.isArray(source.rows)?source.rows:[]).map(eventFingerprint).sort();
    const documentPart=identityPart(source,['documentId'],opaqueKey);
    const notePart=identityPart(source,['noteNumber'],opaqueKey);
    const fields=[cleanKey(source.sourceType||source.source),cleanKey(source.broker),fingerprintPart(documentPart),fingerprintPart(notePart),normalizeDate(source.tradeDate||source.period),cleanKey(source.fileName),Number(source.fileSize)||0,rows.join(',')];
    return `src-${fnv1a(fields.join('|'))}`;
  }

  function eventValue(event={}){
    const netNames=['netValueCents','net_value_cents','netValue','net'];
    if(firstPresent(event,netNames)!==undefined) return eventAmountCents(event,['netValueCents','net_value_cents'],['netValue','net']);
    return eventAmountCents(event,['grossValueCents','gross_value_cents'],['grossValue','gross','value']);
  }

  function noteExecutionDiscriminator(event={}){
    // A note-level event ID may be shared by multiple executions. Only a
    // sequence supplied for the execution can establish exact note identity.
    const executionPart=identityPart(event,['executionSequence','execution_sequence','sequence','sequencia'],opaqueKey);
    if(!executionPart.present||executionPart.ambiguous||unreliableIdentityPart(executionPart.value)) return '';
    return executionPart.value;
  }

  function sourceEventIdentity(event={},{kind=''}={}){
    const sourcePart=identityPart(event,['source','sourceType'],cleanKey);
    const brokerPart=identityPart(event,['institution','broker'],canonicalBroker);
    const accountPart=identityPart(event,['accountId','account_id','accountNumber','account_number','contaId','numeroConta'],opaqueKey);
    if(!sourcePart.present||sourcePart.ambiguous||!knownSource(sourcePart.value)||unreliableIdentityPart(sourcePart.value)) return '';
    if(!brokerPart.present||brokerPart.ambiguous||!RELIABLE_BROKERS.has(brokerPart.value)||unreliableIdentityPart(brokerPart.value)) return '';
    const identityKind=kind||(/BROKER(?:AGE)?_NOTE/.test(sourcePart.value)?'NOTE':'');
    if(identityKind==='NOTE'){
      const notePart=identityPart(event,['noteNumber','numeroNota'],opaqueKey);
      const tradeDate=normalizeDate(event.tradeDate||event.date||event.paymentDate);
      const executionDiscriminator=noteExecutionDiscriminator(event);
      if(!notePart.present||notePart.ambiguous||unreliableIdentityPart(notePart.value)||!tradeDate||!executionDiscriminator) return '';
      if(accountPart.ambiguous|| (accountPart.present&&unreliableIdentityPart(accountPart.value))) return '';
      return JSON.stringify(['BROKERAGE_NOTE_EVENT',sourcePart.value,brokerPart.value,accountPart.value,notePart.value,tradeDate,executionDiscriminator]);
    }
    const eventPart=identityPart(event,['sourceEventId','sourceExecutionId','executionId','tradeId','transactionId','eventId'],opaqueKey);
    if(!eventPart.present||eventPart.ambiguous||unreliableIdentityPart(eventPart.value)) return '';
    const documentPart=identityPart(event,['documentId','documentIdentity'],opaqueKey);
    if(!documentPart.present||documentPart.ambiguous||unreliableIdentityPart(documentPart.value)) return '';
    if(accountPart.ambiguous|| (accountPart.present&&unreliableIdentityPart(accountPart.value))) return '';
    return JSON.stringify(['DOCUMENT_EVENT',sourcePart.value,brokerPart.value,accountPart.value,documentPart.value,eventPart.value]);
  }

  function sourceEventScopeIdentity(event={}){
    const sourcePart=identityPart(event,['source','sourceType'],cleanKey);
    const brokerPart=identityPart(event,['institution','broker'],canonicalBroker);
    const documentPart=identityPart(event,['documentId','documentIdentity'],opaqueKey);
    const notePart=identityPart(event,['noteNumber','numeroNota'],opaqueKey);
    const containerPart=documentPart.present?documentPart:notePart;
    return JSON.stringify([sourcePart.value,brokerPart.value,containerPart.value]);
  }

  function hasInvalidRequiredEvidence(event={}){
    const operation=eventType(event);
    const dateValue=firstPresent(event,['date','tradeDate','paymentDate']);
    const quantityValue=firstPresent(event,['quantity','qty']);
    const unitPriceValue=firstPresent(event,['unitPrice','price','preco','precoUnitario','unitPriceCents','unit_price_cents']);
    const grossValue=firstPresent(event,['grossValue','gross','total','valor','valorOperacao','value','grossValueCents','gross_value_cents']);
    if(dateValue!==undefined&&!normalizeDate(dateValue)) return true;
    if(quantityValue!==undefined&&(!normalizeQuantity(quantityValue)||Number(normalizeQuantity(quantityValue))<=0)) return true;
    if(unitPriceValue!==undefined&&eventAmountCents(event,['unitPriceCents','unit_price_cents'],['unitPrice','price','preco','precoUnitario'])===null) return true;
    if(grossValue!==undefined&&eventAmountCents(event,['grossValueCents','gross_value_cents'],['grossValue','gross','total','valor','valorOperacao','value'])===null) return true;
    return false;
  }

  function eventType(event={}){
    return cleanKey(event.eventType || event.type || event.operation);
  }

  function requiredEvidenceGaps(event={}){
    const operation=eventType(event);
    const gaps=[];
    if(firstPresent(event,['date','tradeDate','paymentDate'])===undefined) gaps.push('DATE');
    const isTrade=/COMPRA|VENDA|BUY|SELL|SUBSCRI/.test(operation);
    const isFee=/TAXA|FEE|CORRETAGEM|EMOLUMENTO/.test(operation);
    const isIncome=/DIVIDENDO|DIVIDEND|JCP|PROVENTO|AMORTIZ/.test(operation);
    const hasGross=firstPresent(event,['grossValue','gross','total','valor','valorOperacao','value','grossValueCents','gross_value_cents'])!==undefined;
    const hasQuantity=firstPresent(event,['quantity','qty'])!==undefined;
    const hasUnitPrice=firstPresent(event,['unitPrice','price','preco','precoUnitario','unitPriceCents','unit_price_cents'])!==undefined;
    if(isTrade){
      if(!hasQuantity) gaps.push('QUANTITY');
      if(!hasUnitPrice) gaps.push('UNIT_PRICE');
      if(!hasGross&&!(hasQuantity&&hasUnitPrice)) gaps.push('GROSS_VALUE');
    } else if(isFee){
      const hasFees=firstPresent(event,['fees','feesTotal','taxas','corretagem','feesCents','fees_cents'])!==undefined;
      if(!hasFees&&!hasGross) gaps.push('FEES');
    } else if(isIncome){
      if(!hasGross) gaps.push('GROSS_VALUE');
    }
    return gaps;
  }

  function hasInvalidMoney(event={}){
    return MONEY_FIELDS.some(([centsNames,decimalNames])=>{
      const present=[...centsNames,...decimalNames].some(name=>event?.[name]!==undefined&&event?.[name]!==null&&String(event[name]).trim()!=='');
      return present&&eventAmountCents(event,centsNames,decimalNames)===null;
    });
  }

  function classifyDuplicate(candidate, existing=[]){
    const fingerprint=eventFingerprint(candidate);
    const rows=Array.isArray(existing)?existing:[];
    if(hasInvalidMoney(candidate)||hasInvalidRequiredEvidence(candidate)) return {state:'REVIEW_REQUIRED',fingerprint};
    if(hasConflictingIdentityAliases(candidate)) return {state:'REVIEW_REQUIRED',fingerprint};
    const candidateEventId=sourceEventIdentity(candidate);
    if(candidateEventId){
      if(requiredEvidenceGaps(candidate).length) return {state:'REVIEW_REQUIRED',fingerprint};
      const sameSourceEvents=rows.filter(item=>sourceEventIdentity(typeof item==='string'?{}:item)===candidateEventId);
      if(sameSourceEvents.length){
        const invalid=sameSourceEvents.some(item=>hasInvalidMoney(item)||hasInvalidRequiredEvidence(item)||hasConflictingIdentityAliases(item)||requiredEvidenceGaps(item).length);
        if(invalid) return {state:'REVIEW_REQUIRED',fingerprint};
        const same=sameSourceEvents.every(item=>eventFingerprint(item)===fingerprint);
        return {state:same?'EXACT_DUPLICATE':'IDENTITY_CONFLICT',fingerprint};
      }
    }
    const identity=resolveExactIdentity(candidate);
    const sameIdentity=rows.filter(item=>resolveExactIdentity(typeof item==='string'?{}:item)===identity && identity);
    if(!sameIdentity.length) return {state:'NOT_DUPLICATE',fingerprint};
    const candidateDate=normalizeDate(candidate.date||candidate.tradeDate||candidate.paymentDate);
    const candidateType=eventType(candidate);
    for(const item of sameIdentity){
      const existingDate=normalizeDate(item.date||item.tradeDate||item.paymentDate);
      const existingType=eventType(item);
      if(candidateDate && existingDate && candidateDate!==existingDate) continue;
      if(candidateType && existingType && candidateType!==existingType) continue;
      const existingEventId=sourceEventIdentity(item);
      if(candidateEventId&&existingEventId&&candidateEventId!==existingEventId&&sourceEventScopeIdentity(candidate)===sourceEventScopeIdentity(item)) continue;
      const sameQuantity=normalizeQuantity(candidate.quantity??candidate.qty)===normalizeQuantity(item.quantity??item.qty);
      if(candidateDate&&existingDate&&candidateType&&existingType&&sameQuantity) {
        return {state:'POSSIBLE_DUPLICATE',fingerprint};
      }
    }
    return {state:'NOT_DUPLICATE',fingerprint};
  }

  function reconcilePositions(before=[], imported=[]){
    const beforeRows=Array.isArray(before)?before:[];
    const importedRows=Array.isArray(imported)?imported:[];
    const beforeMap=new Map(beforeRows.map(row=>[resolveExactIdentity(row),normalizeQuantity(row.quantity??row.qty)]).filter(([key])=>key));
    const importedMap=new Map(importedRows.map(row=>[resolveExactIdentity(row),normalizeQuantity(row.quantity??row.qty)]).filter(([key])=>key));
    const identities=[...new Set([...beforeMap.keys(),...importedMap.keys()])].sort();
    const differences=identities.filter(key=>beforeMap.get(key)!==importedMap.get(key)).map(identity=>({identity,before:beforeMap.get(identity)||'',imported:importedMap.get(identity)||''}));
    return {beforeCount:beforeRows.length,importedCount:importedRows.length,identities,differences,status:differences.length?'QUANTITY_DIFFERENCE':'MATCH'};
  }

  return {normalizeDate,normalizeMoneyCents,normalizeMoneyCentsStrict,normalizeIntegerCents,normalizeQuantity,resolveExactIdentity,eventFingerprint,eventAmountCents,eventAmountFingerprint,hasInvalidMoney,hasInvalidRequiredEvidence,sourceFingerprint,sourceEventIdentity,classifyDuplicate,reconcilePositions,eventValue};
});
