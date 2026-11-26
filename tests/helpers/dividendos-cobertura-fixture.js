'use strict';
// Fixture sintética de Dividendos (SM189.79A.3). Exclusiva de testes: tickers QA*, valores declarados,
// datas fixas. As expectativas abaixo são calculadas à mão a partir dos dados (não pelo motor testado).
//
// Contrato real de cobertura (dividendAnnualMatrixData): um mês só é COMPLETE quando o objeto de cobertura
// declara { state:'COMPLETE', fullMonthConfirmed:true, source:<texto> } e todas as linhas do mês são válidas.
// Sem evidência, o mês com recebimentos é PARTIAL; sem recebimentos e sem evidência, UNKNOWN.

const pad = n => String(n).padStart(2, '0');
const row = (id, date, ticker, value) => ({ id, date, ticker, assetName: `${ticker} (QA)`, type: 'Dividendo', value, source: 'Teste sintético', note: 'fixture' });

// Cenário A — 2025 com 12 meses confirmados. QAAA3: 100,00 todo mês. QBBB4: 50,25 em mar, jun, set e dez.
// Totais mensais: 100,00 (x8) e 150,25 (x4). Total anual = 1.200,00 + 201,00 = 1.401,00. Média = 1.401,00 / 12 = 116,75.
function scenarioA() {
  const rows = [];
  let n = 0;
  for (let m = 1; m <= 12; m++) {
    rows.push(row(`A-${++n}`, `2025-${pad(m)}-10`, 'QAAA3', 100));
    if ([3, 6, 9, 12].includes(m)) rows.push(row(`A-${++n}`, `2025-${pad(m)}-20`, 'QBBB4', 50.25));
  }
  const coverage = {};
  for (let m = 1; m <= 12; m++) coverage[`2025-${pad(m)}`] = { state: 'COMPLETE', fullMonthConfirmed: true, source: 'fixture-A' };
  return { rows, coverage, year: 2025 };
}

// Cenário B — 2024 com cobertura parcial. QAAA3: 100,00 em jan–mar, 40,00 em abr, 100,00 em mai–jun.
// Jan–Mar confirmados (COMPLETE); abr–jun com recebimento sem evidência (PARTIAL); jul–dez sem dados e sem evidência (UNKNOWN).
// Total conhecido = 100*3 + 40 + 100*2 = 540,00. Média: somente meses COMPLETE = 100,00. Projeção: indisponível.
function scenarioB() {
  const values = { 1: 100, 2: 100, 3: 100, 4: 40, 5: 100, 6: 100 };
  const rows = Object.entries(values).map(([m, v], i) => row(`B-${i + 1}`, `2024-${pad(Number(m))}-10`, 'QAAA3', v));
  const coverage = {};
  for (const m of [1, 2, 3]) coverage[`2024-${pad(m)}`] = { state: 'COMPLETE', fullMonthConfirmed: true, source: 'fixture-B' };
  return { rows, coverage, year: 2024 };
}

// Cenário C — 2023 sem nenhuma cobertura confirmada (0/12). QAAA3: 80,00 em todos os meses.
// Média anual indisponível ('—'), nunca zero. Total recebido conhecido = 960,00.
function scenarioC() {
  const rows = [];
  for (let m = 1; m <= 12; m++) rows.push(row(`C-${m}`, `2023-${pad(m)}-10`, 'QAAA3', 80));
  return { rows, coverage: {}, year: 2023 };
}

// Cenário D — 2022 com zero confirmado. Todos os meses COMPLETE; fevereiro sem recebimento (zero conhecido).
// QAAA3: 50,00 em todos os meses exceto fevereiro. Total = 550,00. Média = 550,00 / 12 = 45,83 (com 2 casas).
// Fevereiro é zero CONFIRMADO (total 0), distinto de mês desconhecido (total nulo).
function scenarioD() {
  const rows = [];
  for (let m = 1; m <= 12; m++) if (m !== 2) rows.push(row(`D-${m}`, `2022-${pad(m)}-10`, 'QAAA3', 50));
  const coverage = {};
  for (let m = 1; m <= 12; m++) coverage[`2022-${pad(m)}`] = { state: 'COMPLETE', fullMonthConfirmed: true, source: 'fixture-D' };
  return { rows, coverage, year: 2022 };
}

// Cenário E — 2021 com valores extensos e centavos. Jan: 9.876.543,21; demais meses: 0,01 cada (11 meses).
// Total = 9.876.543,21 + 0,11 = 9.876.543,32. Média (12 COMPLETE) = 823.045,28 (arredondado).
function scenarioE() {
  const rows = [row('E-1', '2021-01-10', 'QAAA3', 9876543.21)];
  for (let m = 2; m <= 12; m++) rows.push(row(`E-${m}`, `2021-${pad(m)}-10`, 'QAAA3', 0.01));
  const coverage = {};
  for (let m = 1; m <= 12; m++) coverage[`2021-${pad(m)}`] = { state: 'COMPLETE', fullMonthConfirmed: true, source: 'fixture-E' };
  return { rows, coverage, year: 2021 };
}

// Cenário F — múltiplos ativos no mesmo ano (2025 de A). A soma de todas as linhas deve bater com o total anual
// e com a soma dos totais mensais, e com a soma por ativo (QAAA3 = 1.200,00; QBBB4 = 201,00).
function scenarioF() {
  const a = scenarioA();
  return { rows: a.rows, coverage: a.coverage, year: a.year, byTicker: { QAAA3: 1200, QBBB4: 201 } };
}

module.exports = { scenarioA, scenarioB, scenarioC, scenarioD, scenarioE, scenarioF };
