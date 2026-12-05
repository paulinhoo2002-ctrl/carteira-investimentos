const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const indexPath = path.join(root, 'index.html');

test('index.html exists and loads with DOCTYPE html', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  assert.ok(index.includes('<!DOCTYPE html>'), 'index.html must start with DOCTYPE html');
  assert.ok(index.includes('<title>📈 Carteira de Investimentos</title>'));
});

test('index.html registers Service Worker with updateViaCache none', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  assert.ok(index.includes("navigator.serviceWorker.register('sw.js'"));
  assert.ok(index.includes("updateViaCache:'none'"));
});

test('index.html CSP restricts script sources', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  const cspMatch = index.match(/content="[^"]*script-src[^"]*"/);
  assert.ok(cspMatch, 'index.html must define script-src CSP');
  assert.ok(cspMatch[0].includes("'self'"), 'CSP script-src must allow self');
});

test('index.html has no 404-prone broken local script src', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  const srcs = [...index.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map(m => m[1]);
  const localSrcs = srcs.filter(s => !s.startsWith('http')).map(s => s.replace(/\?.*$/, ''));
  for (const src of localSrcs) {
    const fullPath = path.join(root, src);
    assert.ok(fs.existsSync(fullPath), `Local script missing: ${src}`);
  }
});

test('index.html has manifest.json link', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  assert.ok(index.includes('<link rel="manifest" href="manifest.json"'));
});

test('manifest.json exists and is valid JSON', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.ok(manifest.name);
  assert.ok(manifest.start_url);
  assert.ok(Array.isArray(manifest.icons));
});

test('manifest icons exist locally', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  for (const icon of manifest.icons) {
    const iconPath = path.join(root, icon.src);
    assert.ok(fs.existsSync(iconPath), `Manifest icon missing: ${icon.src}`);
  }
});

test('sw.js exists and defines SW_VERSION', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes('SW_VERSION'));
  assert.ok(sw.includes('v252'));
});

test('sw.js has APP_SHELL with index.html', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes('APP_SHELL'));
  assert.ok(sw.includes("'./index.html'"));
});

test('sw.js NEVER_CACHE_PATHS blocks /api/ and Firebase hosts', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes('/api/'));
  assert.ok(sw.includes('/firestore'));
  assert.ok(sw.includes('/identitytoolkit'));
  assert.ok(sw.includes('/securetoken'));
});

test('service worker can be served and returns 200', () => {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = req.url === '/' ? '/index.html' : req.url;
      const filePath = path.join(root, urlPath);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
      res.writeHead(200, { 'content-type': types[ext] || 'text/plain' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      http.get(`http://127.0.0.1:${port}/sw.js`, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => {
          server.close();
          assert.equal(res.statusCode, 200);
          assert.ok(body.includes('SW_VERSION'));
          resolve();
        });
      }).on('error', (err) => { server.close(); reject(err); });
    });
  });
});

test('index.html can be served and returns 200', () => {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = req.url === '/' ? '/index.html' : req.url;
      const filePath = path.join(root, urlPath);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
      res.writeHead(200, { 'content-type': types[ext] || 'text/plain' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      http.get(`http://127.0.0.1:${port}/`, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => {
          server.close();
          assert.equal(res.statusCode, 200);
          assert.ok(body.includes('<!DOCTYPE html>'));
          resolve();
        });
      }).on('error', (err) => { server.close(); reject(err); });
    });
  });
});

test('no local script src is missing (404 check)', () => {
  const index = fs.readFileSync(indexPath, 'utf8');
  const srcs = [...index.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map(m => m[1]);
  const localSrcs = srcs.filter(s => !s.startsWith('http')).map(s => s.replace(/\?.*$/, ''));
  const missing = [];
  for (const src of localSrcs) {
    if (!fs.existsSync(path.join(root, src))) missing.push(src);
  }
  assert.equal(missing.length, 0, `Missing local scripts: ${missing.join(', ')}`);
});
