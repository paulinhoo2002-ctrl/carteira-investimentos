const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');

const repoRoot = path.join(__dirname, '..');

// Encerramento documental da Fase 208 (PR #212, merge em main). Commit imutável, verificável em origin/main.
const PHASE_208_CLOSURE_COMMIT = '454edf021b26de9aa819e6c82c46e5b33a5dd6a1';
const FORBIDDEN_IN_DOCUMENTARY_CLOSURE = ['index.html'];

function readUtf8WithoutBom(relativePath) {
  const filePath = path.join(repoRoot, relativePath);
  const buffer = fs.readFileSync(filePath);
  assert.equal(buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf, false, `${relativePath} nao pode ter BOM`);
  const text = buffer.toString('utf8');
  for (const token of ['\uFFFD', '\u00C3', '\u00C2', '\u0153']) {
    assert.equal(text.includes(token), false, `${relativePath} nao pode conter mojibake`);
  }
  return text;
}

// Arquivos alterados por UM commit (escopo delimitado; não usa a branch inteira nem HEAD como baseline).
function changedFilesOfCommit(commit, cwd = repoRoot) {
  const out = execFileSync('git', ['show', '--name-only', '--no-renames', '--format=', commit], { cwd, encoding: 'utf8' });
  return out.trim().split(/\r?\n/).filter(Boolean);
}

function documentaryViolations(commit, cwd = repoRoot) {
  const changed = changedFilesOfCommit(commit, cwd);
  return changed.filter(file => FORBIDDEN_IN_DOCUMENTARY_CLOSURE.includes(file));
}

test('fase 208 encerrada documentalmente no roadmap', () => {
  const roadmap = readUtf8WithoutBom('docs/project-phases-roadmap.md');
  const doc = readUtf8WithoutBom('docs/phase-208-data-quality.md');
  const indexedDist = execFileSync('git', ['ls-files', 'modern/dist'], { cwd: repoRoot, encoding: 'utf8' }).trim();

  assert.match(roadmap, /- fase atual: nenhuma;/);
  assert.match(roadmap, /- branch atual: main;/);
  assert.match(roadmap, /- PR atual: nenhuma;/);
  assert.match(roadmap, /- implementacao ativa: nenhuma;/);
  assert.match(roadmap, /- nenhuma alteracao funcional autorizada;/);
  assert.match(roadmap, /- PR `#211` merged e closed \(encerramento funcional da Fase 208\);/);
  assert.match(roadmap, /- SHA final da Fase 208: `4c73ed85f1f602b89fc3f7fe1a42e3d34d0a2575`;/);
  assert.match(roadmap, /- Fase 208 funcional e documentalmente encerrada;/);
  assert.match(roadmap, /- 204C, 210 e 212 nao autorizadas;/);
  assert.match(roadmap, /- Fases 208 e 214 concluidas e nao fazem parte desta sequencia planejada\./);

  assert.match(doc, /- status: concluida;/);
  assert.match(doc, /- PR funcional: `#211`;/);
  assert.match(doc, /- modo de merge: squash;/);
  assert.match(doc, /- SHA final na main: `4c73ed85f1f602b89fc3f7fe1a42e3d34d0a2575`;/);
  assert.match(doc, /auditoria readonly de qualidade dos dados concluida/i);
  assert.match(doc, /zero preservado/i);
  assert.match(doc, /ausencia diferenciada de zero/i);
  assert.match(doc, /sem snapshot persistido/i);
  assert.match(doc, /sem schema novo/i);
  assert.match(doc, /sem formula financeira concorrente/i);
  assert.match(doc, /sem alteracao de dados/i);
  assert.match(doc, /overflow de 768px corrigido/i);
  assert.match(doc, /git revert 4c73ed85f1f602b89fc3f7fe1a42e3d34d0a2575/);

  assert.deepEqual(documentaryViolations(PHASE_208_CLOSURE_COMMIT), [], 'encerramento documental da Fase 208 nao pode alterar index.html');
  assert.equal(indexedDist, '', 'modern/dist deve permanecer fora do indice');
});

// Testes do próprio guard: repositório temporário com histórico controlado.
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase208-guard-'));
  const git = args => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: dir, encoding: 'utf8' }).trim();
  git(['init', '-q']);
  const commitFiles = (files, msg) => {
    for (const [rel, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), content);
    }
    git(['add', '-A']);
    git(['commit', '-q', '-m', msg]);
    return git(['rev-parse', 'HEAD']);
  };
  return { dir, commitFiles };
}

test('guard positivo: commit documental sem index.html passa', () => {
  const r = makeRepo();
  r.commitFiles({ 'index.html': '<html></html>' }, 'base');
  const closure = r.commitFiles({ 'docs/phase.md': 'ok' }, 'docs');
  assert.deepEqual(documentaryViolations(closure, r.dir), []);
});

test('guard negativo: commit documental que altera index.html falha', () => {
  const r = makeRepo();
  r.commitFiles({ 'index.html': '<html></html>' }, 'base');
  const closure = r.commitFiles({ 'docs/phase.md': 'ok', 'index.html': '<html>x</html>' }, 'docs+index');
  assert.deepEqual(documentaryViolations(closure, r.dir), ['index.html']);
});

test('sem falso positivo: alteração legítima em index.html fora do commit documental não é reportada', () => {
  const r = makeRepo();
  r.commitFiles({ 'index.html': '<html></html>' }, 'base');
  const closure = r.commitFiles({ 'docs/phase.md': 'ok' }, 'docs');
  r.commitFiles({ 'index.html': '<html>feature</html>' }, 'feature posterior');
  assert.deepEqual(documentaryViolations(closure, r.dir), []);
});

test('baseline inválido ou ausente falha explicitamente', () => {
  assert.throws(() => documentaryViolations('0000000000000000000000000000000000000000'), /bad object|unknown revision|ambiguous|fatal/i);
});
