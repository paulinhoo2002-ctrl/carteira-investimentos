'use strict';
// SM189.77M: controles negativos do guard sobre mutações reais do index.html (cópia descartável em repositório temporário).
// Cada mutação representa uma regressão proibida: a linha alterada não está aprovada e o guard deve falhar.
// Nenhuma alteração é feita no index.html do repositório; nenhum dado real, rede ou Firebase é usado.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const { runGuard } = require('./helpers/financial-scope-guard');

const repo = path.join(__dirname, '..');
const approval = JSON.parse(fs.readFileSync(path.join(repo, 'tests/fixtures/financial-scope-approvals.json'), 'utf8'));
const real = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

function git(dir, args) {
  const r = spawnSync('git', ['--no-optional-locks', ...args], { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

function repoWithIndex(indexContent) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-77m-neg-'));
  git(dir, ['init', '-q']);
  fs.writeFileSync(path.join(dir, 'index.html'), indexContent);
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'user.email=qa@local', '-c', 'user.name=qa', 'commit', '-q', '-m', 'base']);
  git(dir, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return dir;
}

function mutate(from, to) {
  assert.ok(real.includes(from), `trecho de controle ausente no index.html: ${from.slice(0, 60)}`);
  return real.replace(from, to);
}

const indexViolations = result => result.violations.filter(v => v.file === 'index.html');

test('controle positivo: cópia sem mutação não gera violação no index.html', () => {
  const dir = repoWithIndex(real);
  assert.deepEqual(indexViolations(runGuard(dir, approval)), []);
});

const CONTROLS = [
  {
    id: 'N1 beforeunload persiste após falha',
    from: "if(persistenceFailure){ e.preventDefault(); e.returnValue=''; }",
    to: 'if(false){ e.preventDefault(); e.returnValue=\'\'; }'
  },
  {
    id: 'N2 gravação sem leitura de volta',
    from: 'writeStoredStateChecked(STOR, serializedState);',
    to: 'localStorage.setItem(STOR, serializedState);'
  },
  {
    id: 'N3 harness passa a usar a chave de produção',
    from: "return isLocalTestStorageHarness() ? STOR+'__localtest' : STOR; }",
    to: 'return STOR; }'
  },
  {
    id: 'N4 custo tratado como valor de mercado',
    from: 'marketValue: current>0 ? p.qty*current : null,',
    to: 'marketValue: current>0 ? p.qty*current : p.cost,'
  },
  {
    id: 'N5 cotação desconhecida convertida em zero',
    from: 'const totalCurrent=marketUnknownCount ? null :',
    to: 'const totalCurrent=marketUnknownCount ? 0 :'
  },
  {
    id: 'N6 falha de proteção reclassificada como recuperável',
    from: "return /PROTECTED_/.test(String(error?.message||'')) ? 'PROTECTED' : 'OTHER';",
    to: "return 'STORAGE_WRITE';"
  },
  {
    id: 'N7 sincronização pendente reportada como confirmada',
    from: "if(FB.pendingCloudSave===true) return {local:'LOCAL_SAVE_SUCCESS',cloud:'CLOUD_SYNC_PENDING'",
    to: "if(false) return {local:'LOCAL_SAVE_SUCCESS',cloud:'CLOUD_SYNC_PENDING'"
  },
  {
    id: 'N8 quarentena removida após falha não recuperável',
    from: "if(!RECOVERABLE_SAVE_FAILURES.has(kind)){ try{ S._financialWriteQuarantined=true; }catch(quarantineError){} }",
    to: '// quarentena removida'
  }
];

for (const control of CONTROLS) {
  test(`controle negativo ${control.id}: mutação não aprovada é detectada pelo guard`, () => {
    const mutated = mutate(control.from, control.to);
    assert.notEqual(mutated, real);
    // A base do repositório temporário é o index.html real (origin/main de referência); a mutação fica no working tree.
    const dir = repoWithIndex(real);
    fs.writeFileSync(path.join(dir, 'index.html'), mutated);
    const found = indexViolations(runGuard(dir, approval)).map(v => v.code);
    assert.ok(found.length > 0, `${control.id} não foi detectada`);
    assert.ok(found.some(code => code === 'UNAPPROVED_FINANCIAL_LINE' || code === 'UNAPPROVED_FINANCIAL_REMOVAL'), `código: ${found}`);
  });
}
