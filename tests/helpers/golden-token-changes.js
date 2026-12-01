'use strict';
// Diferenças intencionais de tokens do golden. Cada mudança declara a contagem EXATA de partida (from)
// e de chegada (to) de um token em um estado/rota. Se a contagem real de partida não bater com `from`,
// a diferença é recusada: nenhuma remoção acontece "por ocorrência" sem verificação.
function applyTokenChanges(tokens, changes, label) {
  const out = [...tokens];
  for (const change of changes) {
    const count = out.filter(token => token === change.token).length;
    if (count !== change.from) {
      throw new Error(`${label}: "${change.token}" tem ${count} ocorrência(s), mas a diferença ${change.id || ''} declara from=${change.from}`);
    }
    const delta = change.to - change.from;
    if (delta < 0) {
      for (let i = 0; i < -delta; i += 1) out.splice(out.indexOf(change.token), 1);
    } else {
      for (let i = 0; i < delta; i += 1) out.push(change.token);
    }
  }
  return out.sort();
}

// Constrói a lista esperada de uma rota: referência + acréscimos aprovados + mudanças declaradas (ordem do golden).
function expectedRouteTokens(golden, state, route) {
  const key = `${state}/${route}`;
  const additions = [];
  const changes = [];
  golden.intentionalDifferences.forEach(item => {
    (item.tokenAdditions || []).forEach(entry => {
      if (`${entry.state}/${entry.route}` === key) additions.push(...entry.tokens);
    });
    (item.tokenChanges || []).forEach(entry => {
      if (`${entry.state}/${entry.route}` === key) changes.push({ ...entry, id: item.id });
    });
  });
  const base = [...golden.expected[state].routeTokens[route], ...additions].sort();
  return applyTokenChanges(base, changes, key);
}

// SM189.77M: valores escalares (cx() e cartões do Dashboard) declarados como diferença intencional.
// Cada override declara state, section ('portfolio' | 'dashboardCards'), key e o valor esperado atual.
// Sem override, o valor vem da referência (origin/main). Nada é aceito implicitamente.
function scalarOverrides(golden, state, section) {
  const out = [];
  golden.intentionalDifferences.forEach(item => {
    (item.valueOverrides || []).forEach(entry => {
      if (entry.state === state && entry.section === section) out.push({ ...entry, id: item.id });
    });
  });
  return out;
}

function expectedPortfolio(golden, state) {
  const base = { ...golden.expected[state].portfolio };
  scalarOverrides(golden, state, 'portfolio').forEach(entry => { base[entry.key] = entry.value; });
  return base;
}

function expectedDashboardCard(golden, state, label) {
  let value = golden.expected[state].dashboardCards[label];
  scalarOverrides(golden, state, 'dashboardCards').forEach(entry => { if (entry.key === label) value = entry.value; });
  return value;
}

module.exports = { applyTokenChanges, expectedRouteTokens, expectedPortfolio, expectedDashboardCard };
