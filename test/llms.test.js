const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.DATABASE_URL = '';
process.env.SUPABASE_DB_URL = '';

const app = require('../server');

test('serves llms.txt as plain text with the site summary and key links', async t => {
  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(() => {
    httpServer.closeAllConnections();
    return new Promise(resolve => httpServer.close(resolve));
  });

  const response = await fetch(`http://127.0.0.1:${httpServer.address().port}/llms.txt`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/plain/);

  const body = await response.text();
  assert.match(body, /# GOD MARKET/);
  assert.match(body, /https:\/\/somosgodmarket\.com\/#products-section-container/);
  assert.match(body, /https:\/\/somosgodmarket\.com\/#vendedor/);
  assert.match(body, /https:\/\/somosgodmarket\.com\/api\/products/);
});
