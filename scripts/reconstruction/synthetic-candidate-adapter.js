'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const { types: utilTypes } = require('node:util');
const CandidateContract = require('../../reconstruction-candidate-contract.js');
const schemaValidator = require('../../reconstruction-candidate-schema.js');

const { canonicalJson } = CandidateContract;
const previewBindings = new WeakMap();
const recoveryIncompleteStores = new WeakSet();

const SCHEMA_GATE_NOTE = 'Full JSON Schema 2020-12 validation uses the generated, versioned Ajv browser validator.';

function assertJsonValues(value, path = '$') {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`Non-finite JSON number at ${path}`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertJsonValues(item, `${path}[${index}]`));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) assertJsonValues(item, `${path}.${key}`);
  }
}

function parseStrictJson(input) {
  const parsed = CandidateContract.parseStrictJson(input);
  assertJsonValues(parsed);
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
    throw new Error('Candidate envelope must be a JSON object');
  }
  return parsed;
}

function candidateDigest(candidate) {
  return crypto.createHash('sha256')
    .update(canonicalJson({ source: candidate.source, content: candidate.content }), 'utf8')
    .digest('hex');
}

function candidateFingerprint(candidate) {
  return crypto.createHash('sha256').update(canonicalJson(candidate), 'utf8').digest('hex');
}

function validateCandidateSchema(input) {
  let candidate;
  try {
    candidate = CandidateContract.parseStrictJson(input);
  } catch (error) {
    return { valid: false, errors: [`Strict JSON parse failed: ${String(error.message || error)}`] };
  }
  const valid = schemaValidator.validate(candidate);
  const errors = valid ? [] : (schemaValidator.validate.errors || []).map(error =>
    `${error.instancePath || '/'}: ${error.keyword}`);
  return { valid, errors };
}

function validateCandidate(candidate, options) {
  const result = CandidateContract.validateCandidate(candidate, options);
  if (result.digest && candidateDigest(candidate) !== result.digest) {
    return { ...result, valid: false, eligible: false, errors: [...result.errors, 'Candidate checksum mismatch'] };
  }
  return result;
}

function previewCandidate(input) {
  const candidate = parseStrictJson(input);
  const semanticValidation = validateCandidate(candidate);
  const schemaValidation = validateCandidateSchema(input);
  const validation = {
    ...semanticValidation,
    valid: semanticValidation.valid && schemaValidation.valid,
    eligible: semanticValidation.eligible && schemaValidation.valid,
    errors: [...semanticValidation.errors, ...schemaValidation.errors]
  };
  const preview = {
    ...validation,
    // Keep these collections separate; this harness never derives financial values.
    currentPositions: candidate.content?.currentPositions?.records || [],
    transactionHistory: candidate.content?.transactionHistory?.records || [],
    transfers: candidate.content?.custodyHistory?.records || [],
    goals: candidate.content?.goals?.value,
    settings: candidate.content?.settings?.value,
    candidate
  };
  previewBindings.set(preview, {
    digest: candidate.integrity?.digest || null,
    contentDigest: candidateDigest(candidate),
    fingerprint: candidateFingerprint(candidate)
  });
  return preview;
}

function cloneJson(value) {
  const json = JSON.stringify(value);
  if (json === undefined) throw new TypeError('Isolated store must be JSON-serializable');
  const cloned = JSON.parse(json);
  assertJsonValues(cloned);
  return cloned;
}

function snapshotIsolatedStore(store) {
  if (store && utilTypes.isProxy(store)) throw new Error('Proxy stores are not supported by the synthetic harness');
  if (!store || store.syntheticOnly !== true) throw new Error('Synthetic isolated store required');
  return cloneJson(store);
}

function rollbackIsolatedStore(store, snapshot) {
  if (store && utilTypes.isProxy(store)) throw new Error('Proxy stores are not supported by the synthetic harness');
  if (!store || store.syntheticOnly !== true || !snapshot || snapshot.syntheticOnly !== true) {
    throw new Error('Synthetic isolated store and snapshot required');
  }
  try {
    const restored = cloneJson(snapshot);
    for (const key of Object.keys(store)) delete store[key];
    Object.assign(store, restored);
    return store;
  } catch (error) {
    recoveryIncompleteStores.add(store);
    const incomplete = new Error('RECOVERY_INCOMPLETE: synthetic rollback failed; further apply is locked');
    incomplete.cause = error;
    throw incomplete;
  }
}

function applyToIsolatedStore(store, preview, options = {}) {
  if (store && recoveryIncompleteStores.has(store)) throw new Error('RECOVERY_INCOMPLETE: isolated store is locked');
  if (store && utilTypes.isProxy(store)) throw new Error('Proxy stores are not supported by the synthetic harness');
  if (!store || store.syntheticOnly !== true) throw new Error('Synthetic isolated store required');
  if (!preview?.eligible || !preview.digest) throw new Error('Candidate is not eligible for isolated apply');
  const binding = previewBindings.get(preview);
  if (!binding) throw new Error('Preview must come from previewCandidate in this process');
  const candidateJson = JSON.stringify(preview.candidate);
  const schemaValidation = validateCandidateSchema(candidateJson);
  const semanticValidation = validateCandidate(preview.candidate);
  const digest = candidateDigest(preview.candidate);
  if (!schemaValidation.valid || !semanticValidation.eligible || digest !== binding.contentDigest ||
      preview.digest !== binding.digest || candidateFingerprint(preview.candidate) !== binding.fingerprint) {
    throw new Error('Candidate changed after validation or no longer passes schema and semantic checks');
  }
  if ((store.appliedDigests || []).includes(preview.digest)) return { applied: false, idempotent: true };
  const populated = Object.keys(store).some(key => !['syntheticOnly', 'appliedDigests'].includes(key));
  if (populated && options.confirmPopulatedStore !== true) {
    throw new Error('Explicit confirmation required for populated synthetic store');
  }
  const snapshot = snapshotIsolatedStore(store);
  try {
    store.appliedDigests ||= [];
    store.candidateData = cloneJson(preview.candidate.content);
    store.appliedDigests.push(preview.digest);
    if (typeof options.injectFailure === 'function') options.injectFailure(store);
    return { applied: true, idempotent: false };
  } catch (error) {
    try {
      rollbackIsolatedStore(store, snapshot);
      if (!CandidateContract.sameJson(store, snapshot)) throw new Error('Synthetic rollback verification mismatch');
    } catch (rollbackError) {
      recoveryIncompleteStores.add(store);
      const incomplete = new Error('RECOVERY_INCOMPLETE: synthetic rollback failed; further apply is locked');
      incomplete.cause = rollbackError;
      throw incomplete;
    }
    throw error;
  }
}

module.exports = {
  SCHEMA_GATE_NOTE,
  parseStrictJson,
  candidateDigest,
  validateCandidateSchema,
  validateCandidate,
  previewCandidate,
  snapshotIsolatedStore,
  rollbackIsolatedStore,
  applyToIsolatedStore
};
