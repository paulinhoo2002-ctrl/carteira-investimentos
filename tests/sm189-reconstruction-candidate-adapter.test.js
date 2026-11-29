'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const adapter = require('../scripts/reconstruction/synthetic-candidate-adapter');

const fixturePath = path.join(__dirname, '../docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json');
const fixtureText = fs.readFileSync(fixturePath, 'utf8');
const fixture = adapter.parseStrictJson(fixtureText);

function rechecksum(candidate) {
  candidate.integrity.digest = adapter.candidateDigest(candidate);
  return JSON.stringify(candidate);
}

function cleanCandidate() {
  const candidate = JSON.parse(fixtureText);
  for (const domain of Object.values(candidate.content)) {
    if (domain.completeness === 'PARTIAL' || domain.completeness === 'UNKNOWN') domain.completeness = 'COMPLETE';
    for (const record of domain.records || []) {
      if (record.identity?.status === 'UNKNOWN') record.identity = { status: 'KNOWN', scheme: 'synthetic-source-id', value: `resolved-${record.provenance.sourceDomain}` };
      if (record.reconciliationState) record.reconciliationState = { status: 'RESOLVED' };
      if (record.institutionContext?.stableInstitutionIdentity?.status === 'UNKNOWN') {
        record.institutionContext.stableInstitutionIdentity = { status: 'KNOWN', scheme: 'synthetic-institution-id', value: 'institution-synth-alpha' };
      }
    }
  }
  return candidate;
}

test('strict parser rejects NaN, Infinity and non-JSON values', () => {
  for (const value of ['{"x":NaN}', '{"x":Infinity}', '{"x":1e999}']) {
    assert.throws(() => adapter.parseStrictJson(value));
  }
});

test('strict parser rejects duplicate keys, including escaped aliases', () => {
  for (const value of [
    '{"source":{},"content":{"x":1,"x":2}}',
    '{"source":{},"content":{"x":1,"\\u0078":2}}',
  ]) {
    assert.throws(() => adapter.parseStrictJson(value), /Duplicate JSON object key/);
    assert.equal(adapter.validateCandidateSchema(value).valid, false);
  }
});

test('existing synthetic fixture validates checksum, counts and pending review gates', () => {
  assert.equal(adapter.validateCandidateSchema(fixtureText).valid, true);
  const preview = adapter.previewCandidate(fixtureText);
  assert.equal(preview.valid, true);
  assert.equal(preview.eligible, false);
  assert.equal(preview.digest, fixture.integrity.digest);
  assert.equal(preview.counts.transactionHistory, fixture.content.transactionHistory.recordCount);
  assert.ok(preview.pending.some(item => item.includes('UNKNOWN')));
  assert.ok(preview.pending.some(item => item.includes('PARTIAL')));
  assert.equal(preview.transfers.length, 2);
});

test('rejects candidate version/status and checksum drift', () => {
  const version = JSON.parse(fixtureText);
  version.candidateVersion = '2.0.0';
  assert.equal(adapter.validateCandidate(version).valid, false);
  const status = JSON.parse(fixtureText);
  status.datasetStatus = 'CANDIDATE';
  assert.equal(adapter.validateCandidate(status).valid, false);
  const digest = JSON.parse(fixtureText);
  digest.content.settings.value.config.divGoal++;
  assert.ok(adapter.validateCandidate(digest).errors.includes('Candidate checksum mismatch'));
});

test('1.1 requires transaction institution identity; 1.0 remains readable without it', () => {
  const v11 = cleanCandidate();
  delete v11.content.transactionHistory.records[0].institutionContext;
  rechecksum(v11);
  assert.ok(adapter.validateCandidate(v11).errors.some(item => item.includes('Missing institution identity')));
  const v10 = cleanCandidate();
  v10.candidateVersion = '1.0.0';
  delete v10.content.transactionHistory.records[0].institutionContext;
  rechecksum(v10);
  assert.equal(adapter.previewCandidate(JSON.stringify(v10)).valid, true);
});

test('record counts, UNKNOWN identities and unpaired or mismatched transfers block apply', () => {
  const count = cleanCandidate();
  count.content.incomeHistory.recordCount++;
  rechecksum(count);
  assert.ok(adapter.validateCandidate(count).errors.some(item => item.includes('count mismatch')));
  const unknown = cleanCandidate();
  unknown.content.historicalArchive.records[0].identity.status = 'UNKNOWN';
  rechecksum(unknown);
  assert.ok(adapter.validateCandidate(unknown).pending.some(item => item.includes('UNKNOWN')));
  const transfer = cleanCandidate();
  transfer.content.custodyHistory.records[1].transferLink.quantity.value++;
  rechecksum(transfer);
  assert.ok(adapter.validateCandidate(transfer).errors.some(item => item.includes('Transfer pair mismatch')));

  const institutionMismatch = cleanCandidate();
  institutionMismatch.content.custodyHistory.records[1].institutionContext.stableInstitutionIdentity.value = 'institution-synth-alpha';
  rechecksum(institutionMismatch);
  const institutionPreview = adapter.previewCandidate(JSON.stringify(institutionMismatch));
  assert.ok(institutionPreview.errors.some(item => item.includes('Transfer institution does not match DESTINATION_IN')));
  assert.equal(institutionPreview.eligible, false);

  const unknownInstitution = cleanCandidate();
  for (const record of unknownInstitution.content.custodyHistory.records) {
    record.transferLink.destinationInstitutionId = { status: 'UNKNOWN', scheme: null, value: null, reason: 'synthetic institution unavailable' };
  }
  const unknownInstitutionPreview = adapter.previewCandidate(rechecksum(unknownInstitution));
  assert.equal(unknownInstitutionPreview.valid, true);
  assert.equal(unknownInstitutionPreview.eligible, false);
  assert.ok(unknownInstitutionPreview.pending.some(item => item.includes('institution identity is UNKNOWN')));

  const collidingPairId = cleanCandidate();
  collidingPairId.content.custodyHistory.records[1].identity.scheme = 'different-synthetic-namespace';
  rechecksum(collidingPairId);
  assert.ok(adapter.validateCandidate(collidingPairId).errors.some(item => item.includes('Ambiguous transfer pair identity')));

  const missingTransferLink = cleanCandidate();
  delete missingTransferLink.content.custodyHistory.records[0].transferLink;
  rechecksum(missingTransferLink);
  const missingTransferPreview = adapter.previewCandidate(JSON.stringify(missingTransferLink));
  assert.equal(missingTransferPreview.eligible, false);
  assert.ok(missingTransferPreview.pending.some(item => item.includes('missing transferLink')));

  const negativeQuantity = cleanCandidate();
  negativeQuantity.content.custodyHistory.records.forEach(record => { record.transferLink.quantity.value = -1; });
  rechecksum(negativeQuantity);
  assert.ok(adapter.validateCandidate(negativeQuantity).errors.some(item => item.includes('non-positive quantity')));

  const textualQuantity = cleanCandidate();
  textualQuantity.content.custodyHistory.records.forEach(record => { record.transferLink.quantity.value = '10'; });
  const textualQuantityPreview = adapter.previewCandidate(rechecksum(textualQuantity));
  assert.equal(textualQuantityPreview.valid, true);
  assert.equal(textualQuantityPreview.eligible, false);
  assert.ok(textualQuantityPreview.pending.some(item => item.includes('quantity is not a canonical number')));
});

test('full schema validation rejects structurally invalid synthetic candidates', () => {
  const invalid = cleanCandidate();
  invalid.content.settings.value = null;
  const preview = adapter.previewCandidate(rechecksum(invalid));
  assert.equal(preview.valid, false);
  assert.equal(preview.eligible, false);
  assert.ok(preview.errors.some(item => item.includes('JSON Schema 2020-12 validation failed')));
});

test('does not deduplicate distinct source IDs with equal payloads and keeps domains separate', () => {
  const candidate = cleanCandidate();
  const first = candidate.content.transactionHistory.records[0];
  const second = JSON.parse(JSON.stringify(first));
  second.identity.value = 'second-source-record';
  second.provenance.sourceRecordId = 'second-source-record';
  candidate.content.transactionHistory.records.push(second);
  candidate.content.transactionHistory.recordCount++;
  rechecksum(candidate);
  const preview = adapter.previewCandidate(JSON.stringify(candidate));
  assert.equal(preview.valid, true);
  assert.equal(preview.transactionHistory.length, 5);
  assert.equal(preview.currentPositions.length, candidate.content.currentPositions.records.length);
  assert.notEqual(preview.currentPositions, preview.transactionHistory);
  assert.equal(preview.transfers.length, 2);
  assert.equal(preview.transferCount, 1);
});

test('preserves existing manual goals/configuration without ticker matching', () => {
  const preview = adapter.previewCandidate(rechecksum(cleanCandidate()));
  const store = {
    syntheticOnly: true,
    positions: { positionIdentity: 'existing-position-1', ticker: 'SINT3', target_price: 19.5, priceCeiling: 15 },
    manualGoals: { monthlyTarget: 900, byAsset: { 'existing-position-1': 250 } },
    preferences: { currency: 'BRL', compact: true },
    manualMetadata: { updatedBy: 'owner-synthetic', source: 'manual' },
    appliedDigests: []
  };
  const preserved = {
    positions: JSON.stringify(store.positions),
    manualGoals: JSON.stringify(store.manualGoals),
    preferences: JSON.stringify(store.preferences),
    manualMetadata: JSON.stringify(store.manualMetadata)
  };
  assert.throws(() => adapter.applyToIsolatedStore(store, preview), /confirmation required for populated synthetic store/);
  assert.equal(adapter.applyToIsolatedStore(store, preview, { confirmPopulatedStore: true }).applied, true);
  assert.equal(JSON.stringify(store.positions), preserved.positions);
  assert.equal(JSON.stringify(store.manualGoals), preserved.manualGoals);
  assert.equal(JSON.stringify(store.preferences), preserved.preferences);
  assert.equal(JSON.stringify(store.manualMetadata), preserved.manualMetadata);
  assert.equal(store.candidateData.settings.value.config.divGoal, 10);
});

test('rejects a preview changed after validation before any synthetic write', () => {
  const preview = adapter.previewCandidate(rechecksum(cleanCandidate()));
  const store = { syntheticOnly: true, marker: { before: true }, appliedDigests: [] };
  const before = adapter.snapshotIsolatedStore(store);
  preview.transactionHistory[0].data.qty++;
  preview.candidate.integrity.digest = adapter.candidateDigest(preview.candidate);
  preview.digest = preview.candidate.integrity.digest;
  assert.throws(() => adapter.applyToIsolatedStore(store, preview), /changed after validation/);
  assert.deepEqual(store, before);

  const detachedPreview = { ...adapter.previewCandidate(rechecksum(cleanCandidate())) };
  assert.throws(() => adapter.applyToIsolatedStore(store, detachedPreview), /must come from previewCandidate/);
});

test('digest makes repeat application idempotent and injected failure rolls back exact snapshot', () => {
  const preview = adapter.previewCandidate(rechecksum(cleanCandidate()));
  const store = { syntheticOnly: true, marker: { before: true }, manualConfiguration: { keep: 'yes' } };
  adapter.applyToIsolatedStore(store, preview, { confirmPopulatedStore: true });
  assert.deepEqual(adapter.applyToIsolatedStore(store, preview), { applied: false, idempotent: true });

  const failingStore = { syntheticOnly: true, marker: { before: true }, appliedDigests: [], manualGoals: { keep: true } };
  const snapshot = adapter.snapshotIsolatedStore(failingStore);
  assert.throws(() => adapter.applyToIsolatedStore(failingStore, preview, {
    confirmPopulatedStore: true,
    injectFailure() { throw new Error('synthetic injected failure'); }
  }), /synthetic injected failure/);
  assert.deepEqual(failingStore, snapshot);

  const rollbackFailureStore = { syntheticOnly: true, marker: { before: true }, appliedDigests: [] };
  Object.defineProperty(rollbackFailureStore, 'nonConfigurable', {
    configurable: false, enumerable: true, value: 'synthetic blocker'
  });
  assert.throws(() => adapter.applyToIsolatedStore(rollbackFailureStore, preview, {
    confirmPopulatedStore: true,
    injectFailure() { throw new Error('synthetic rollback failure probe'); }
  }), /RECOVERY_INCOMPLETE/);
  assert.throws(() => adapter.applyToIsolatedStore(rollbackFailureStore, preview), /RECOVERY_INCOMPLETE/);
});

test('schema validator reports its versioned JSON Schema 2020-12 gate', () => {
  assert.match(adapter.SCHEMA_GATE_NOTE, /Test-Json 7\.6\.9/);
  assert.match(adapter.SCHEMA_GATE_NOTE, /JSON Schema 2020-12/);
});
