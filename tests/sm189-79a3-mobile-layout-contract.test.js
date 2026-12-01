'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const marker = '/* SM189.79A.3 — compactação mobile de Renda Fixa e Relatórios */';
const markerIndex = html.indexOf(marker);
const presentationRules = markerIndex < 0 ? '' : html.slice(markerIndex, markerIndex + 1800);
const expectMatch = (source, regex, message) => assert.equal(regex.test(source), true, message);

test('Renda Fixa usa duas colunas em mobile compatível e uma em 320px', () => {
  assert.notEqual(markerIndex, -1, 'regras mobile da SM189.79A.3 devem existir');
  expectMatch(presentationRules, /@media\s*\(max-width:\s*430px\)[\s\S]*?\.premium-rf-primary-kpis\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'duas colunas devem caber até 430px');
  expectMatch(presentationRules, /@media\s*\(max-width:\s*340px\)[\s\S]*?\.premium-rf-primary-kpis\s*\{[^}]*grid-template-columns:\s*1fr/, '320px deve expandir para uma coluna');
  expectMatch(presentationRules, /\.premium-rf-primary-kpi\s+\.premium-rf-kpi-value\s*\{[^}]*overflow-wrap:\s*anywhere/, 'valores extensos devem poder quebrar linha');
});

test('Relatórios conserva a seção e formatos, sem duplicar o atalho de exportação', () => {
  assert.equal(/class="btn bp reports-export-cta"\s+onclick=/.test(html), false, 'atalho redundante Exportar não deve permanecer');
  expectMatch(html, /class="reports-details reports-export-details"[^>]*>[\s\S]*?<summary>Exportar relatórios/, 'seção acessível de exportação deve permanecer');
  expectMatch(html, /reportExportContext\(data\)[\s\S]*?class="reports-grid reports-export-grid">\$\{exportCards\}/, 'formatos existentes devem permanecer disponíveis');
});

test('Relatórios afasta o filtro do subtítulo e mantém foco visível', () => {
  expectMatch(presentationRules, /\.reports-premium-hero\s+\.reports-premium-head-actions\s*\{[^}]*margin-top:\s*8px/, 'seletor deve ter espaço após o subtítulo');
  expectMatch(presentationRules, /select\.reports-period-select:focus-visible\s*\{[^}]*outline:\s*2px/, 'seletor deve manter foco visível');
});
