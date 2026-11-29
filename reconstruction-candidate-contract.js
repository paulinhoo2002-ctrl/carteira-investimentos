// Regras puras compartilhadas pelo preview local e pelo harness Node.
(function (root) {
  'use strict';

  const FORMAT = 'carteira-investimentos-reconstruction-candidate';
  const CANONICALIZATION = 'SM189-CANONICAL-JSON-V1';
  const REQUIRED_DOMAINS = [
    'portfolio', 'currentPositions', 'transactionHistory', 'incomeHistory',
    'fixedIncomeEvents', 'goals', 'settings', 'performance', 'historicalArchive',
    'custodyHistory', 'corporateEvents', 'importAudit', 'manualFixedIncomeArchive',
    'manualOverrides', 'assetLineage', 'extensions'
  ];
  const RECORD_DOMAINS = new Set([
    'currentPositions', 'transactionHistory', 'incomeHistory', 'fixedIncomeEvents',
    'historicalArchive', 'custodyHistory', 'corporateEvents', 'importAudit',
    'manualFixedIncomeArchive', 'manualOverrides', 'assetLineage'
  ]);

  function parseStrictJson(text) {
    if (typeof text !== 'string') throw new TypeError('JSON input must be text');
    let index = 0;
    const whitespace = () => { while (/[\t\n\r ]/.test(text[index] || '')) index += 1; };
    const string = () => {
      const start = index++;
      while (index < text.length) {
        if (text[index] === '\\') { index += 2; continue; }
        if (text[index++] === '"') return JSON.parse(text.slice(start, index));
      }
      throw new SyntaxError('Unterminated JSON string');
    };
    const value = () => {
      whitespace();
      if (text[index] === '"') { string(); return; }
      if (text[index] === '{') {
        index += 1;
        whitespace();
        if (text[index] === '}') { index += 1; return; }
        const keys = new Set();
        while (index < text.length) {
          whitespace();
          if (text[index] !== '"') throw new SyntaxError('Expected JSON object key');
          const key = string();
          if (keys.has(key)) throw new SyntaxError('Duplicate JSON object key');
          keys.add(key);
          whitespace();
          if (text[index++] !== ':') throw new SyntaxError('Expected colon after JSON object key');
          value();
          whitespace();
          const separator = text[index++];
          if (separator === '}') return;
          if (separator !== ',') throw new SyntaxError('Expected comma in JSON object');
        }
        throw new SyntaxError('Unterminated JSON object');
      }
      if (text[index] === '[') {
        index += 1;
        whitespace();
        if (text[index] === ']') { index += 1; return; }
        while (index < text.length) {
          value();
          whitespace();
          const separator = text[index++];
          if (separator === ']') return;
          if (separator !== ',') throw new SyntaxError('Expected comma in JSON array');
        }
        throw new SyntaxError('Unterminated JSON array');
      }
      const token = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(index));
      if (!token) throw new SyntaxError('Invalid JSON value');
      index += token[0].length;
    };
    value();
    whitespace();
    if (index !== text.length) throw new SyntaxError('Unexpected content after JSON value');
    const parsed = JSON.parse(text);
    const assertFinite = item => {
      if (typeof item === 'number' && !Number.isFinite(item)) throw new SyntaxError('Non-finite JSON number');
      if (Array.isArray(item)) item.forEach(assertFinite);
      else if (item && typeof item === 'object') Object.values(item).forEach(assertFinite);
    };
    assertFinite(parsed);
    return parsed;
  }

  function canonicalJson(value) {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new TypeError('Non-finite canonical JSON number');
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      const items = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(value, index)) throw new TypeError('Sparse canonical JSON array');
        items.push(canonicalJson(value[index]));
      }
      return `[${items.join(',')}]`;
    }
    if (value && typeof value === 'object') {
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) throw new TypeError('Non-plain canonical JSON object');
      return `{${Object.keys(value).sort().map(key => {
        const property = Object.getOwnPropertyDescriptor(value, key);
        if (!property || !Object.prototype.hasOwnProperty.call(property, 'value')) throw new TypeError('Accessor in canonical JSON object');
        return `${JSON.stringify(key)}:${canonicalJson(property.value)}`;
      }).join(',')}}`;
    }
    throw new TypeError('Unsupported canonical JSON value');
  }

  function isKnown(identity) {
    return identity?.status === 'KNOWN' && typeof identity.scheme === 'string' &&
      identity.scheme.length > 0 && typeof identity.value === 'string' && identity.value.length > 0;
  }

  function isKnownReference(reference) {
    return (typeof reference === 'string' && reference.length > 0) || isKnown(reference);
  }

  function sameJson(left, right) { return canonicalJson(left) === canonicalJson(right); }

  function referenceMatchesIdentity(reference, identity) {
    if (!isKnown(identity)) return false;
    if (typeof reference === 'string') return reference === identity.value;
    return isKnown(reference) && reference.scheme === identity.scheme && reference.value === identity.value;
  }

  function validateCandidate(candidate, { allowCandidateDataset = false } = {}) {
    const errors = [];
    const pending = [];
    const block = message => errors.push(message);
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return { valid: false, eligible: false, errors: ['Candidate envelope must be an object'], pending };
    }
    if (candidate.candidateFormat !== FORMAT) block('Unsupported candidateFormat');
    if (!['1.0.0', '1.1.0'].includes(candidate.candidateVersion)) block('Unsupported candidateVersion');
    if (candidate.datasetStatus !== 'SYNTHETIC_FIXTURE' &&
        !(allowCandidateDataset && candidate.datasetStatus === 'CANDIDATE')) {
      block('Unsupported datasetStatus for this validation path');
    }
    const source = candidate.source;
    if (!source || source.format !== 'carteira-investimentos-backup' || source.backupVersion !== '1.2' ||
        !['backup-portability-v1.2', 'legacy-civ5-compatible'].includes(source.stateSchema) ||
        !['backup-portability-v1.2', 'legacy-civ5-cfg-compatible'].includes(source.configSchema) ||
        typeof source.operationId !== 'string' || !source.operationId ||
        typeof source.createdAt !== 'string' || Number.isNaN(Date.parse(source.createdAt)) ||
        source.exportMode !== 'LOCAL_ONLY') block('Invalid source metadata');
    const integrity = candidate.integrity;
    if (!integrity || integrity.algorithm !== 'SHA-256' || integrity.scope !== 'source+content' ||
        integrity.canonicalization !== CANONICALIZATION || !/^[a-f0-9]{64}$/.test(integrity.digest || '')) {
      block('Invalid integrity metadata');
    }

    const content = candidate.content;
    if (!content || typeof content !== 'object' || Array.isArray(content)) {
      block('Candidate content must be an object');
      return { valid: false, eligible: false, errors, pending, digest: integrity?.digest || null };
    }
    for (const domainName of REQUIRED_DOMAINS) {
      const domain = content[domainName];
      if (!domain || domain.domainVersion !== 1 ||
          !['COMPLETE', 'PARTIAL', 'UNKNOWN', 'NOT_APPLICABLE'].includes(domain.completeness)) {
        block(`Invalid or missing domain: ${domainName}`);
        continue;
      }
      if (domain.completeness !== 'COMPLETE' && domain.completeness !== 'NOT_APPLICABLE') {
        pending.push(`${domainName} completeness is ${domain.completeness}`);
      }
      if (RECORD_DOMAINS.has(domainName)) {
        if (!Array.isArray(domain.records) || !Number.isInteger(domain.recordCount) || domain.recordCount < 0) {
          block(`Invalid record collection: ${domainName}`);
          continue;
        }
        if (domain.recordCount !== domain.records.length) block(`Record count mismatch: ${domainName}`);
        const identities = new Map();
        domain.records.forEach((record, index) => {
          if (!record || !record.identity || !record.provenance || !record.data || typeof record.data !== 'object') {
            block(`Invalid record at ${domainName}[${index}]`);
            return;
          }
          if (record.reconciliationState &&
              !['PENDING', 'RESOLVED', 'UNKNOWN'].includes(record.reconciliationState.status)) {
            block(`Invalid reconciliation status at ${domainName}[${index}]`);
          }
          if (!isKnown(record.identity)) {
            pending.push(`${domainName}[${index}] identity is UNKNOWN`);
          } else {
            const identityKey = `${record.identity.scheme}\0${record.identity.value}`;
            if (identities.has(identityKey)) block(`Duplicate source identity in ${domainName}: ${record.identity.value}`);
            identities.set(identityKey, record);
          }
          if (record.reconciliationState?.status === 'PENDING' || record.reconciliationState?.status === 'UNKNOWN') {
            pending.push(`${domainName}[${index}] reconciliation is ${record.reconciliationState.status}`);
          }
          if (candidate.candidateVersion === '1.1.0' && domainName === 'transactionHistory') {
            const institution = record.institutionContext?.stableInstitutionIdentity;
            if (!institution) block(`Missing institution identity in transactionHistory[${index}]`);
            else if (!isKnown(institution)) pending.push(`transactionHistory[${index}] institution identity is UNKNOWN`);
          }
          const institution = record.institutionContext?.stableInstitutionIdentity;
          if (institution && !isKnown(institution)) pending.push(`${domainName}[${index}] institution identity is UNKNOWN`);
        });
      }
    }

    const transfers = content.custodyHistory?.records || [];
    const byIdentity = new Map();
    for (const record of transfers.filter(row => isKnown(row.identity))) {
      const matches = byIdentity.get(record.identity.value) || [];
      matches.push(record);
      byIdentity.set(record.identity.value, matches);
    }
    const seenTransfers = new Set();
    const transferRecordsById = new Map();
    for (const record of transfers) {
      const link = record.transferLink;
      if (!link) {
        if (record.data?.eventType === 'CUSTODY_TRANSFER') {
          pending.push(`Transfer record ${record.identity?.value || 'UNKNOWN'} is missing transferLink`);
        }
        continue;
      }
      if (!link.transferId || !link.pairRecordId || !['SOURCE_OUT', 'DESTINATION_IN'].includes(link.role)) {
        block('Invalid transfer link');
        continue;
      }
      if (!isKnown(record.identity)) {
        pending.push(`Transfer ${link.transferId} record identity is UNKNOWN`);
        continue;
      }
      const transferRecords = transferRecordsById.get(link.transferId) || [];
      transferRecords.push(record);
      transferRecordsById.set(link.transferId, transferRecords);
      const pairMatches = byIdentity.get(link.pairRecordId) || [];
      if (pairMatches.length === 0) {
        pending.push(`Transfer ${link.transferId} counterpart is missing or has UNKNOWN identity`);
        continue;
      }
      if (pairMatches.length > 1) {
        block(`Ambiguous transfer pair identity: ${link.pairRecordId}`);
        continue;
      }
      const pair = pairMatches[0];
      if (!pair?.transferLink) {
        pending.push(`Transfer ${link.transferId} counterpart is missing transferLink`);
        continue;
      }
      const other = pair.transferLink;
      const reciprocal = pair.identity.value === link.pairRecordId && other.pairRecordId === record.identity.value;
      const oppositeRole = (link.role === 'SOURCE_OUT' && other.role === 'DESTINATION_IN') ||
        (link.role === 'DESTINATION_IN' && other.role === 'SOURCE_OUT');
      const matching = link.transferId === other.transferId && reciprocal && oppositeRole &&
        sameJson(link.sourceInstitutionId, other.sourceInstitutionId) &&
        sameJson(link.destinationInstitutionId, other.destinationInstitutionId) &&
        sameJson(link.assetIdentity, other.assetIdentity) && sameJson(link.quantity, other.quantity) &&
        typeof record.data?.date === 'string' && record.data.date.length > 0 && sameJson(record.data.date, pair.data?.date);
      if (!matching) block(`Transfer pair mismatch: ${link.transferId}`);
      const institution = record.institutionContext?.stableInstitutionIdentity;
      const expectedInstitution = link.role === 'SOURCE_OUT' ? link.sourceInstitutionId : link.destinationInstitutionId;
      if (isKnownReference(expectedInstitution) && isKnown(institution)) {
        if (!referenceMatchesIdentity(expectedInstitution, institution)) block(`Transfer institution does not match ${link.role}: ${link.transferId}`);
      } else {
        pending.push(`Transfer ${link.transferId} institution identity is UNKNOWN`);
      }
      const quantityValue = link.quantity?.value;
      if (!isKnownReference(link.sourceInstitutionId) || !isKnownReference(link.destinationInstitutionId) ||
          !isKnown(link.assetIdentity) || link.quantity?.status !== 'KNOWN' ||
          quantityValue === null || quantityValue === undefined || quantityValue === '') {
        pending.push(`Transfer ${link.transferId} has UNKNOWN identity or quantity`);
      } else if (typeof quantityValue === 'number' && quantityValue <= 0) {
        block(`Transfer ${link.transferId} has non-positive quantity`);
      } else if (typeof quantityValue !== 'number') {
        pending.push(`Transfer ${link.transferId} quantity is not a canonical number`);
      }
      seenTransfers.add(link.transferId);
    }
    for (const [transferId, records] of transferRecordsById) {
      const roles = records.map(record => record.transferLink.role);
      if (records.length !== 2 || roles.filter(role => role === 'SOURCE_OUT').length !== 1 ||
          roles.filter(role => role === 'DESTINATION_IN').length !== 1) {
        block(`Transfer ${transferId} must contain exactly one pair of opposite legs`);
      }
    }

    return {
      valid: errors.length === 0,
      eligible: errors.length === 0 && pending.length === 0,
      errors,
      pending,
      digest: integrity?.digest || null,
      counts: Object.fromEntries(REQUIRED_DOMAINS.filter(name => RECORD_DOMAINS.has(name))
        .map(name => [name, content[name]?.records?.length ?? null])),
      transferCount: seenTransfers.size,
    };
  }

  const api = { FORMAT, CANONICALIZATION, REQUIRED_DOMAINS, RECORD_DOMAINS, canonicalJson, parseStrictJson, isKnown, sameJson, validateCandidate };
  root.ReconstructionCandidateContract = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
