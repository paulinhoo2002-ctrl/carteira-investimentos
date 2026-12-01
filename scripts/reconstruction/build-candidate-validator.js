'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Ajv2020 = require('ajv/dist/2020').default;
const addFormats = require('ajv-formats');
const standaloneCode = require('ajv/dist/standalone').default;
const { build: viteBuild } = require('vite');

const ROOT = path.resolve(__dirname, '../..');
const schemaPath = path.join(ROOT, 'docs/ai/schemas/sm189-reconstruction-candidate-v1.schema.json');
const outputPath = path.join(ROOT, 'reconstruction-candidate-schema.js');
const browserOutputPath = path.join(ROOT, 'reconstruction-candidate-schema.browser.js');
const fixturePath = path.join(ROOT, 'docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json');

function buildNodeValidator() {
  const schemaBytes = fs.readFileSync(schemaPath);
  const schema = JSON.parse(schemaBytes.toString('utf8'));
  const ajv = new Ajv2020({
    strict: true,
    // These are valid 2020-12 conditional schemas; keywords apply only to objects.
    strictTypes: false,
    strictRequired: false,
    validateSchema: true,
    allErrors: true,
    coerceTypes: false,
    useDefaults: false,
    removeAdditional: false,
    code: { source: true, esm: true },
  });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  const standalone = standaloneCode(ajv, validate);
  const exports = /^"use strict";export const validate = ([A-Za-z_$][\w$]*);export default \1;/;
  const match = exports.exec(standalone);
  if (!match) throw new Error('AJV_STANDALONE_EXPORT_SHAPE_UNSUPPORTED');
  const validatorName = match[1];
  const body = standalone.replace(exports, '"use strict";');
  // Hash the LF-normalized schema so the artifact is identical on Windows (CRLF
  // checkout) and Linux (Vercel). Hashing raw bytes made the committed artifact
  // look stale on Linux even though the schema was unchanged.
  const normalizedSchemaBytes = Buffer.from(schemaBytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  const metadata = {
    schemaId: schema.$id,
    schemaSha256: crypto.createHash('sha256').update(normalizedSchemaBytes).digest('hex'),
    ajvVersion: require('ajv/package.json').version,
    formatsVersion: require('ajv-formats/package.json').version,
  };
  return `${body}\nconst metadata=${JSON.stringify(metadata)};\nif(typeof module==='object'&&module.exports){module.exports={validate:${validatorName},metadata};}else if(typeof globalThis!=='undefined'){globalThis.ReconstructionCandidateSchema={validate:${validatorName},metadata};}\n`;
}

async function buildBrowserValidator(nodeSource = fs.readFileSync(outputPath, 'utf8')) {
  const tempDir = fs.mkdtempSync(path.join(ROOT, '.candidate-validator-'));
  const tempEntryPath = path.join(tempDir, path.basename(outputPath));
  try {
    fs.writeFileSync(tempEntryPath, nodeSource, 'utf8');
    const result = await viteBuild({
      root: ROOT,
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        emptyOutDir: false,
        minify: false,
        commonjsOptions: { include: [/reconstruction-candidate-schema\.js$/, /node_modules/] },
        lib: {
          entry: tempEntryPath,
          name: 'ReconstructionCandidateSchema',
          formats: ['iife'],
          fileName: () => path.basename(browserOutputPath),
        },
      },
    });
    const outputs = (Array.isArray(result) ? result.flatMap(item => item.output || []) : result.output || [])
      .filter(item => item.fileName === path.basename(browserOutputPath));
    if (outputs.length !== 1 || typeof outputs[0].code !== 'string') throw new Error('AJV_BROWSER_BUNDLE_OUTPUT_INVALID');

    const sandbox = {};
    sandbox.globalThis = sandbox;
    vm.runInNewContext(outputs[0].code, sandbox, { timeout: 5000 });
    const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    if (typeof sandbox.ReconstructionCandidateSchema?.validate !== 'function' ||
        !sandbox.ReconstructionCandidateSchema.validate(fixture)) {
      throw new Error('AJV_BROWSER_BUNDLE_SYNTHETIC_VALIDATION_FAILED');
    }
    return outputs[0].code;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function build() {
  const node = buildNodeValidator();
  const browser = await buildBrowserValidator(node);
  return { node, browser };
}

async function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--write')) {
    throw new Error('USAGE: node scripts/reconstruction/build-candidate-validator.js [--write]');
  }
  const generated = await build();
  if (args[0] === '--write') {
    fs.writeFileSync(outputPath, generated.node, 'utf8');
    fs.writeFileSync(browserOutputPath, generated.browser, 'utf8');
    console.log(`CANDIDATE_VALIDATORS_WRITTEN nodeBytes=${Buffer.byteLength(generated.node)} browserBytes=${Buffer.byteLength(generated.browser)}`);
    return;
  }
  // Compare LF-normalized bytes: Git may check these files out as CRLF on
  // Windows while Vercel/CI sees LF. Normalizing keeps the check identical.
  const normalizeEol = value => value.replace(/\r\n/g, '\n');
  if (!fs.existsSync(outputPath) || normalizeEol(fs.readFileSync(outputPath, 'utf8')) !== normalizeEol(generated.node) ||
      !fs.existsSync(browserOutputPath) || normalizeEol(fs.readFileSync(browserOutputPath, 'utf8')) !== normalizeEol(generated.browser)) {
    console.error('CANDIDATE_VALIDATOR_STALE; regenerate both Node and browser artifacts with --write.');
    process.exitCode = 1;
    return;
  }
  console.log(`CANDIDATE_VALIDATORS_CURRENT nodeBytes=${Buffer.byteLength(generated.node)} browserBytes=${Buffer.byteLength(generated.browser)}`);
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message || error); process.exitCode = 1; }
}

module.exports = { build, buildNodeValidator, buildBrowserValidator, main };
