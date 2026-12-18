const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.DATABASE_URL = '';
process.env.SUPABASE_DB_URL = '';

const app = require('../server');

test('homepage links to the public information pages', async () => {
  const homepage = await readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const route of ['/sobre-nosotros.html', '/contacto.html', '/terminos.html']) {
    assert.match(homepage, new RegExp(`href="${route.replaceAll('.', '\\.')}"`));
  }
});

test('serves the about, contact, and terms pages as crawlable HTML', async t => {
  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(() => {
    httpServer.closeAllConnections();
    return new Promise(resolve => httpServer.close(resolve));
  });

  const port = httpServer.address().port;
  const expectedPages = [
    ['/sobre-nosotros.html', 'Sobre GOD MARKET', 'https://somosgodmarket.com/sobre-nosotros.html'],
    ['/contacto.html', 'Contacto', 'https://somosgodmarket.com/contacto.html'],
    ['/terminos.html', 'Términos y condiciones', 'https://somosgodmarket.com/terminos.html']
  ];

  for (const [route, heading, canonical] of expectedPages) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`);
    assert.equal(response.status, 200, `${route} should be publicly served`);
    assert.match(response.headers.get('content-type'), /text\/html/);
    const body = await response.text();
    assert.ok(body.includes(`<h1>${heading}</h1>`), `${route} should contain its page heading`);
    assert.ok(body.includes(`<link rel="canonical" href="${canonical}">`));
  }

  const sitemapResponse = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
  assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  for (const [route] of expectedPages) {
    assert.ok(sitemap.includes(`https://somosgodmarket.com${route}`));
  }
});
