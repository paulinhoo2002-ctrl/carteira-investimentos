'use strict';
// SM189.79A.3 (Supermissão 34): o aviso Offline não pode interceptar cliques na navegação complementar.
// O aviso continua visível com a mensagem; apenas deixa de receber o ponteiro. Dados sintéticos; sem rede externa.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server.js');

test('aviso offline mantém a mensagem e não intercepta o botão de navegação complementar (390 px)', async () => {
  const { chromium } = await import('playwright-core');
  const fs = require('node:fs');
  const candidates = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  const executablePath = candidates.find(c => { try { fs.accessSync(c); return true; } catch { return false; } });
  assert.ok(executablePath, 'Chrome/Edge não encontrado');
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(harness.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof go === 'function', null, { timeout: 30000 });
    await ctx.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.waitForFunction(() => document.getElementById('v250-runtime-status')?.style.display === 'block', null, { timeout: 5000 });
    const result = await page.evaluate(() => {
      const banner = document.getElementById('v250-runtime-status');
      const btn = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Abrir navegação complementar');
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { bannerText: banner.textContent, hitIsButton: hit === btn || btn.contains(hit), pointerEvents: getComputedStyle(banner).pointerEvents };
    });
    assert.match(result.bannerText, /Offline/, 'mensagem offline visível');
    assert.equal(result.pointerEvents, 'none', 'aviso não recebe ponteiro');
    assert.equal(result.hitIsButton, true, 'o botão de navegação recebe o clique');
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.closeAllConnections();
    harness.server.close();
  }
});
