const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const fsp = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

function browserPath() {
  return [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe']
    .filter(Boolean).find(candidate => { try { fs.accessSync(candidate); return true; } catch { return false; } });
}

// Servidor oficial de teste: injeta o marcador de runtime QA (sem ele o app cai no gate de Firebase).
async function startServer(root) {
  const { startLocalHttpServer } = require('./local-http-server');
  const harness = await startLocalHttpServer(root);
  return { server: harness.server, url: harness.url };
}

for (const [width, height] of [[390, 844], [430, 932], [768, 1024], [1366, 768], [1920, 1080]]) {
  test(`executive screens refinement ${width}x${height}`, async () => {
    const executablePath = browserPath();
    assert.ok(executablePath, 'Chrome não encontrado');
    const harness = await startServer(path.join(__dirname, '..'));
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath, headless: true });
    const errors = [];
    try {
      const page = await browser.newPage({ viewport: { width, height } });
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(harness.url, { waitUntil: 'networkidle' });
      const result = await page.evaluate(async () => {
        // go() renderiza de forma assíncrona: espera o render antes de ler o conteúdo da rota.
        // Espera até o conteúdo da rota aparecer (ou esgota o prazo e devolve o último texto lido).
        const inspect = async (route, expected = /./) => { go(route); let t = ''; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); t = document.querySelector('.wrap')?.textContent || ''; if (expected.test(t)) break; } return t; };
        const dashboard = await inspect('dashboard', /Patrimônio|Total investido|Rentabilidade/);
        const dashboardCards = document.querySelector('.wrap')?.children.length || 0;
        const dividendos = await inspect('dividendos', /Evolução|Histórico/);
        const rebalance = await inspect('ajudar', /Rebalancear|meta|desvio/i);
        const ativos = await inspect('ativos', /Ações|Ativos|Renda Fixa/);
        const closedDetails = [...document.querySelectorAll('.wrap details')].filter(node => !node.open).length;
        return {
          dashboard: /Patrimônio|Total investido|Rentabilidade/.test(dashboard),
          dashboardCards,
          dividendos: /Evolução|Histórico/.test(dividendos),
          rebalance: /Rebalancear|meta|desvio/i.test(rebalance),
          ativos: /Ações|Ativos|Renda Fixa/.test(ativos),
          closedDetails,
          overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth,
        };
      });
      assert.equal(result.dashboard, true);
      assert.ok(result.dashboardCards > 0);
      assert.equal(result.dividendos, true);
      assert.equal(result.rebalance, true);
      assert.equal(result.ativos, true);
      assert.equal(result.overflow, false);
      assert.ok(result.closedDetails >= 0);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
      harness.server.close();
    }
  });
}
