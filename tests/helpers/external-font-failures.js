'use strict';
// SM189.79A.3 (Supermissão 34): filtro estrito para falhas de fontes externas no ambiente isolado.
// Só isenta um erro de console quando ele corresponde, um a um, a uma requisição de FONTE ou FOLHA DE ESTILO
// para um host de fonte do Google que falhou com ERR_INTERNET_DISCONNECTED (sem rede no Sandbox).
// Qualquer outro erro de console, erro de página, falha de script, API, Firebase ou asset local continua contando.
const EXTERNAL_FONT_HOSTS = Object.freeze(['fonts.googleapis.com', 'fonts.gstatic.com']);
const EXPECTED_ERROR_TEXT = 'net::ERR_INTERNET_DISCONNECTED';
const EXPECTED_CONSOLE_TEXT = 'Failed to load resource: net::ERR_INTERNET_DISCONNECTED';
const EXPECTED_RESOURCE_TYPES = Object.freeze(['font', 'stylesheet']);

function isExpectedFailure(failure) {
  if (!failure || typeof failure.url !== 'string') return false;
  let host;
  try { host = new URL(failure.url).hostname; } catch { return false; }
  return EXTERNAL_FONT_HOSTS.includes(host)
    && EXPECTED_RESOURCE_TYPES.includes(failure.resourceType)
    && failure.errorText === EXPECTED_ERROR_TEXT;
}

// Classificação pura: cada erro de console isento consome uma falha de requisição igual (mesma URL), sem reuso.
// Retorna { expected: [...], unexpected: [...] }. Não lê páginas nem rede.
function classifyConsoleErrors({ consoleErrors = [], requestFailures = [] }) {
  const available = requestFailures.filter(isExpectedFailure).map(f => ({ ...f }));
  const expected = [];
  const unexpected = [];
  for (const entry of consoleErrors) {
    const exempt = entry.text === EXPECTED_CONSOLE_TEXT && entry.url
      ? available.findIndex(f => f.url === entry.url && !f.consumed)
      : -1;
    if (exempt >= 0) {
      available[exempt].consumed = true;
      expected.push({ text: entry.text, url: entry.url, matchedFailure: available[exempt].url, resourceType: available[exempt].resourceType, errorText: available[exempt].errorText });
    } else {
      unexpected.push(entry);
    }
  }
  return { expected, unexpected };
}

// Grava os eventos do filtro em JSON quando QA_FILTER_EVIDENCE_DIR estiver definido (guest). Não grava no host.
function writeEvidence(outcome) {
  const dir = process.env.QA_FILTER_EVIDENCE_DIR;
  if (!dir) return;
  const fs = require('node:fs');
  const path = require('node:path');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'filter-' + String(outcome.label).replace(/[^a-zA-Z0-9_-]/g, '_') + '-' + Date.now() + '.json');
  fs.writeFileSync(file, JSON.stringify({ ...outcome, generatedAt: new Date().toISOString() }, null, 1));
}

// Acopla o filtro a uma página Playwright. Retorna { errors, pageErrors, finish() }.
// errors: erros de console do app (sem filtro ainda); pageErrors: sempre contam; finish() devolve a classificação.
function attachExternalFontFilter(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const requestFailures = [];
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const location = typeof message.location === 'function' ? message.location() : {};
    consoleErrors.push({ text: message.text(), url: location && location.url ? location.url : '' });
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('requestfailed', request => {
    requestFailures.push({
      url: request.url(),
      resourceType: request.resourceType(),
      errorText: request.failure() ? request.failure().errorText : '',
    });
  });
  return {
    pageErrors,
    finish(label = 'v215') {
      const { expected, unexpected } = classifyConsoleErrors({ consoleErrors, requestFailures });
      const outcome = { label, expected, unexpected: unexpected.map(e => e.text), unexpectedEvents: unexpected.map(e => ({ text: e.text, url: e.url })), pageErrors: [...pageErrors], unmatchedFailures: requestFailures.filter(f => !expected.some(x => x.matchedFailure === f.url && x.resourceType === f.resourceType)).map(f => ({ url: f.url, resourceType: f.resourceType, errorText: f.errorText })) };
      writeEvidence(outcome);
      return outcome;
    },
  };
}

module.exports = { EXTERNAL_FONT_HOSTS, EXPECTED_ERROR_TEXT, EXPECTED_CONSOLE_TEXT, isExpectedFailure, classifyConsoleErrors, attachExternalFontFilter };
