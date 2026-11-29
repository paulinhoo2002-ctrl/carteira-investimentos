'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { webcrypto } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { preview, knownQuantity, extractLegacyAssets, previewEnvelope } = require('../reconstruction-preview.js');
const schemaValidator = require('../reconstruction-candidate-schema.js');

test('legacy extraction accepts only recognized asset collections', () => {
  assert.deepEqual(extractLegacyAssets({ assets: [{ ticker: 'SINT3' }] }), [{ ticker: 'SINT3' }]);
  assert.deepEqual(extractLegacyAssets({ data: { assets: [{ ticker: 'SINT3' }] } }), [{ ticker: 'SINT3' }]);
  assert.throws(() => extractLegacyAssets({ candidateFormat: 'carteira-investimentos-reconstruction-candidate', content: { currentPositions: { records: [] } } }), /schema completo/);
  assert.throws(() => extractLegacyAssets({ candidateFormat: 'future-candidate-v2', assets: [] }), /Formato candidato versionado não reconhecido/);
  assert.throws(() => extractLegacyAssets({}), /sem lista de ativos reconhecida/);
});

test('missing and blank quantities remain unknown instead of becoming zero', () => {
  assert.equal(knownQuantity(null), null);
  assert.equal(knownQuantity(undefined), null);
  assert.equal(knownQuantity(''), null);
  assert.equal(knownQuantity('   '), null);
  assert.equal(knownQuantity('0x10'), null);
  assert.equal(knownQuantity(0), 0);
  assert.equal(knownQuantity('12.5'), 12.5);

  const result = preview(
    [{ ticker: 'SINT3', type: 'Ação', qty: 10 }],
    [{ ticker: 'SINT3', type: 'Ação', qty: null }]
  );
  assert.equal(result.pendentes, 1);
  assert.equal(result.comparacao[0].atual, 10);
  assert.equal(result.comparacao[0].candidata, null);
  assert.equal(result.comparacao[0].status, 'quantidade_desconhecida');
  assert.equal(result.bloqueiaConfirmacao, true);
});

test('explicit zero stays distinct from absent quantity during comparison', () => {
  const result = preview([], [{ ticker: 'SINT3', type: 'Ação', qty: 0 }]);
  assert.equal(result.pendentes, 0);
  assert.equal(result.comparacao[0].candidata, 0);
  assert.equal(result.comparacao[0].status, 'somente_candidata');
  assert.equal(result.bloqueiaConfirmacao, false);
});

test('invalid candidate rows stay pending and do not crash the preview', () => {
  const result = preview([], [null, 'bad', { ticker: 'SINT3', type: 'Ação', qty: '' }]);
  assert.equal(result.pendentes, 3);
  assert.equal(result.aceitos, 0);
  assert.equal(result.bloqueiaConfirmacao, true);
});

test('one unknown current quantity keeps the ticker aggregate unknown', () => {
  const result = preview(
    [{ ticker: 'SINT3', type: 'Ação', qty: 5 }, { ticker: 'SINT3', type: 'Ação', qty: undefined }],
    []
  );
  assert.equal(result.comparacao[0].atual, null);
  assert.equal(result.comparacao[0].status, 'quantidade_desconhecida');
});

test('candidate envelope validates schema and digest but never enables runtime apply', async () => {
  const candidate = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json'), 'utf8'));
  const current = [{ ticker: 'ATUAL3' }, { ticker: 'ATUAL4' }];
  const result = await previewEnvelope(current, candidate, schemaValidator.validate, { cryptoProvider: webcrypto, TextEncoderClass: TextEncoder });

  assert.equal(result.valid, true);
  assert.equal(result.digestValid, true);
  assert.equal(result.currentPositionCount, 2);
  assert.equal(result.candidatePositionCount, candidate.content.currentPositions.recordCount);
  assert.equal(result.applicable, false);
  assert.equal(result.bloqueiaConfirmacao, true);
  assert.equal(result.gravou, false);
});

test('candidate envelope checksum mismatch blocks preview eligibility', async () => {
  const candidate = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json'), 'utf8'));
  candidate.content.currentPositions.records[0].data.syntheticMarker = 'changed';
  const result = await previewEnvelope([], candidate, schemaValidator.validate, { cryptoProvider: webcrypto, TextEncoderClass: TextEncoder });

  assert.equal(result.schemaValid, true);
  assert.equal(result.digestValid, false);
  assert.equal(result.eligible, false);
  assert.equal(result.bloqueiaConfirmacao, true);
});
