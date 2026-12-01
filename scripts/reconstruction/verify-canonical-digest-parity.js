'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const CandidateContract = require('../../reconstruction-candidate-contract.js');
const { canonicalJson } = CandidateContract;

const fixturePath = path.resolve(__dirname, '../../docs/ai/fixtures/sm189-canonical-digest-v1.synthetic.json');
const pythonScript = path.resolve(__dirname, 'canonical_digest.py');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const python = process.env.PYTHON || 'python';
const randomValues = [];
let randomState = 0x1895a17n;
const buffer = new ArrayBuffer(8);
const view = new DataView(buffer);
for (let index = 0; randomValues.length < 2048; index += 1) {
  randomState ^= randomState << 13n;
  randomState = BigInt.asUintN(64, randomState);
  randomState ^= randomState >> 7n;
  randomState = BigInt.asUintN(64, randomState);
  randomState ^= randomState << 17n;
  randomState = BigInt.asUintN(64, randomState);
  view.setBigUint64(0, BigInt.asUintN(64, randomState));
  const number = view.getFloat64(0);
  if (Number.isFinite(number)) randomValues.push({ id: `R${index}`, source: {}, content: { value: number } });
}
const parityInput = JSON.stringify({ vectors: fixture.vectors.concat(randomValues) });
const vectors = fixture.vectors.concat(randomValues);
const result = spawnSync(python, [pythonScript], { input: parityInput, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`Python canonical digest failed: ${result.stderr.trim()}`);
const pythonVectors = JSON.parse(result.stdout);

if (pythonVectors.length !== vectors.length) throw new Error('Python vector count mismatch');
for (let index = 0; index < vectors.length; index += 1) {
  const vector = vectors[index];
  const pythonVector = pythonVectors[index];
  const canonical = canonicalJson({ source: vector.source, content: vector.content });
  const digest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  if (pythonVector.id !== vector.id || pythonVector.canonical !== canonical || pythonVector.sha256 !== digest) {
    let offset = 0;
    while (pythonVector.canonical?.[offset] === canonical[offset] && offset < canonical.length) offset += 1;
    throw new Error(`Cross-runtime mismatch ${vector.id}: id=${pythonVector.id}, sha=${pythonVector.sha256}/${digest}, offset=${offset}, python=${JSON.stringify(pythonVector.canonical?.slice(offset - 30, offset + 45))}, js=${JSON.stringify(canonical.slice(offset - 30, offset + 45))}`);
  }
  if (vector.expectedSha256 && vector.expectedSha256 !== digest) {
    throw new Error(`Golden digest mismatch: ${vector.id}`);
  }
  if (index < fixture.vectors.length) console.log(`${vector.id} ${digest}`);
}

for (const invalid of fixture.invalidInputs) {
  const invalidResult = spawnSync(python, [pythonScript], { input: invalid.json, encoding: 'utf8' });
  if (invalidResult.error) throw invalidResult.error;
  if (invalidResult.status !== 2) throw new Error(`Python accepted invalid input: ${invalid.id}`);
  let javascriptRejected = false;
  try { CandidateContract.parseStrictJson(invalid.json); } catch { javascriptRejected = true; }
  if (!javascriptRejected) throw new Error(`JavaScript accepted invalid input: ${invalid.id}`);
}
for (const invalidValue of [undefined, NaN, Infinity, new Date(), [, 1]]) {
  let rejected = false;
  try { canonicalJson(invalidValue); } catch { rejected = true; }
  if (!rejected) throw new Error('JavaScript canonicalizer accepted a non-JSON value');
}
console.log(`PASS: ${fixture.vectors.length} golden + ${randomValues.length} IEEE-754 Python/JavaScript vectors; ${fixture.invalidInputs.length} invalid inputs rejected`);
