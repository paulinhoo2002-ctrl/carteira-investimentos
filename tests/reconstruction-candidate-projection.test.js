'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const CandidateContract = require('../reconstruction-candidate-contract.js');
const CandidateProjection = require('../reconstruction-candidate-projection.js');
const schema = require('../reconstruction-candidate-schema.js');
const adapter = require('../scripts/reconstruction/synthetic-candidate-adapter.js');

const fixturePath = path.join(__dirname, '../docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json');
const candidate = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const semantic = CandidateContract.validateCandidate(candidate, { allowCandidateDataset: true });
const schemaValid = schema.validate(candidate);
const digestValid = adapter.candidateDigest(candidate) === candidate.integrity.digest;

test('projection preserves financial domains independently and never aggregates them', () => {
  const result = CandidateProjection.projectCandidate(candidate, { schemaValid, semanticValid: semantic.valid, digestValid });

  assert.equal(result.status, 'VALIDATED_PROJECTION_REVIEW_REQUIRED');
  assert.equal(result.applicable, false);
  assert.equal(result.writeEnabled, false);
  assert.equal(result.aggregationEnabled, false);
  assert.equal(result.currentPositions.sourceCount, candidate.content.currentPositions.recordCount);
  assert.equal(result.fixedIncomePositions.sourceCount, 0);
  assert.equal(result.movements.sourceCount, candidate.content.transactionHistory.recordCount);
  assert.equal(result.custodyHistory.sourceCount, candidate.content.custodyHistory.recordCount);
  assert.notEqual(result.currentPositions.records, result.movements.records);
  assert.equal(result.currentPositions.records[0].runtimeAsset, null, 'missing wallet scope must keep position pending');
  assert.ok(result.movements.records.every(record => record.status === 'PENDING'), 'missing operation evidence must not become a mapped movement');
  assert.equal(result.custodyHistory.records.length, 2, 'transfer legs remain in custody, outside movements');
  assert.deepEqual(result.custodyHistory.records[0].eventTrace.relatedEvents, [
    { pointer: '/content/custodyHistory/records/1', relation: 'EXPLICIT_TRANSFER_PAIR' },
  ]);
  assert.equal(result.custodyHistory.records[0].eventTrace.relationStatus, 'LINKED_EXPLICITLY');
  assert.equal(result.custodyHistory.records[0].eventTrace.financialEffect.status, 'NO_CONSOLIDATED_POSITION_CHANGE');
  assert.equal(result.movements.records[0].eventTrace.financialEffect.status, 'UNKNOWN');
  assert.equal(result.incomeHistory.records.length, candidate.content.incomeHistory.recordCount);
  assert.equal(result.fixedIncomeEvents.records.length, candidate.content.fixedIncomeEvents.recordCount);
  assert.equal(result.historicalArchive.records.length, candidate.content.historicalArchive.recordCount);
  assert.equal(result.currentPositions.records[0].manualSettings.target_price.status, 'PENDING');
  assert.equal(result.currentPositions.records[0].manualSettings.priceCeiling.status, 'PENDING');
  assert.equal(result.rules.positionsAreNotSummedWithHistory, true);
  assert.equal(result.rules.loanedShareEventsDoNotAddPortfolioQuantity, true);
  assert.equal(result.rules.marketPriceIsNeverDerivedFromAveragePrice, true);
  assert.equal(Object.hasOwn(result, 'totalValue'), false);
});

test('projection blocks candidates that fail schema, semantic, or digest validation', () => {
  for (const validation of [
    { schemaValid: false, semanticValid: true, digestValid: true },
    { schemaValid: true, semanticValid: false, digestValid: true },
    { schemaValid: true, semanticValid: true, digestValid: false },
  ]) {
    const result = CandidateProjection.projectCandidate(candidate, validation);
    assert.equal(result.status, 'BLOCKED_INVALID_CANDIDATE');
    assert.equal(result.applicable, false);
    assert.deepEqual(result.domains, {});
  }
});

test('keeps positions pending when candidate has no canonical current-snapshot date', () => {
  const candidateWithProof = JSON.parse(JSON.stringify(candidate));
  const position = candidateWithProof.content.currentPositions.records[0];
  position.data.walletId = candidateWithProof.content.portfolio.value.activeWalletId;
  position.fieldSemantics.push(
    { path: '/target_price', status: 'KNOWN', observedType: 'number', unit: 'BRL_PER_UNIT', evidence: 'Synthetic explicit target price.' },
    { path: '/priceCeiling', status: 'KNOWN', observedType: 'number', unit: 'BRL_PER_UNIT', evidence: 'Synthetic explicit ceiling.' },
  );
  const movement = candidateWithProof.content.transactionHistory.records[0];
  movement.data.assetIdentity = { status: 'KNOWN', scheme: 'synthetic-instrument-id', value: 'instrument-synth-1' };
  movement.fieldSemantics.push({ path: '/operation', status: 'KNOWN', observedType: 'string', unit: 'NOT_APPLICABLE', evidence: 'Synthetic explicit operation kind.' });
  movement.fieldSemantics.push({ path: '/assetIdentity', status: 'KNOWN', observedType: 'object', unit: 'NOT_APPLICABLE', evidence: 'Synthetic explicit instrument identity, separate from ticker and movement identity.' });
  candidateWithProof.integrity.digest = adapter.candidateDigest(candidateWithProof);
  const candidateSemantic = CandidateContract.validateCandidate(candidateWithProof, { allowCandidateDataset: true });
  const candidateSchemaValid = schema.validate(candidateWithProof);
  const projected = CandidateProjection.projectCandidate(candidateWithProof, {
    schemaValid: candidateSchemaValid,
    semanticValid: candidateSemantic.valid,
    digestValid: candidateWithProof.integrity.digest === adapter.candidateDigest(candidateWithProof),
  });

  const projectedPosition = projected.currentPositions.records[0];
  assert.equal(projectedPosition.runtimeAsset, null);
  assert.equal(projectedPosition.targetWalletId, candidateWithProof.content.portfolio.value.activeWalletId);
  assert.ok(projectedPosition.reasons.includes('CURRENT_POSITION_SNAPSHOT_DATE_UNAVAILABLE'));
  assert.equal(projectedPosition.manualSettings.target_price.status, 'CANDIDATE_VALUE_REVIEW_REQUIRED');
  assert.equal(projectedPosition.manualSettings.priceCeiling.status, 'CANDIDATE_VALUE_REVIEW_REQUIRED');
  assert.equal(projected.movements.records[0].status, 'MAPPED_MOVEMENT_CANDIDATE_ONLY');
  assert.equal(projected.applicable, false);
});

test('distinguishes unsupported source-domain mappings from pending records', () => {
  const projected = CandidateProjection.projectCandidate(candidate, { schemaValid, semanticValid: semantic.valid, digestValid });
  assert.ok(projected.unsupported.some(item => item.reason === 'NO_TYPED_PROJECTION_FOR_SOURCE_DOMAIN'));
  assert.ok(projected.incomeHistory.records.some(item => item.status === 'UNSUPPORTED' || item.status === 'PENDING'));
  assert.ok(projected.incomeHistory.records.every(item => item.status !== 'PRESERVED_SOURCE_RECORD'));
});

test('projection is deterministic for the same validated envelope', () => {
  const validation = { schemaValid, semanticValid: semantic.valid, digestValid };
  assert.equal(
    CandidateContract.canonicalJson(CandidateProjection.projectCandidate(candidate, validation)),
    CandidateContract.canonicalJson(CandidateProjection.projectCandidate(candidate, validation))
  );
});

test('borrowed-share custody events stay review-only and never add to portfolio value', () => {
  const borrowedCandidate = JSON.parse(JSON.stringify(candidate));
  const borrowed = JSON.parse(JSON.stringify(borrowedCandidate.content.transactionHistory.records[0]));
  borrowed.identity.value = 'movement-synth-loan';
  borrowed.provenance.sourceRecordId = 'movement-synth-loan';
  borrowed.data.id = 'movement-synth-loan';
  borrowed.data.operation = 'Empréstimo';
  borrowed.data.qty = 30;
  borrowed.fieldSemantics.push({ path: '/operation', status: 'KNOWN', observedType: 'string', unit: 'NOT_APPLICABLE', evidence: 'Synthetic source explicitly identifies a securities loan.' });
  borrowedCandidate.content.transactionHistory.records = [borrowed];
  borrowedCandidate.content.transactionHistory.recordCount = 1;

  const projected = CandidateProjection.projectCandidate(borrowedCandidate, { schemaValid: true, semanticValid: true, digestValid: true });
  assert.equal(projected.movements.records[0].status, 'PENDING');
  assert.ok(projected.movements.records[0].reasons.includes('UNSUPPORTED_OR_AMBIGUOUS_OPERATION'));
  assert.equal(projected.movements.records[0].eventTrace.financialEffect.status, 'UNKNOWN');
  assert.equal(projected.movements.records[0].eventTrace.reconciliation, 'UNKNOWN');
  assert.equal(projected.applicable, false);
  assert.equal(projected.aggregationEnabled, false);
  assert.equal(projected.rules.loanedShareEventsDoNotAddPortfolioQuantity, true);
  assert.equal(Object.hasOwn(projected, 'totalValue'), false);
});
