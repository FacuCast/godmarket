const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.DATABASE_URL = '';
process.env.SUPABASE_DB_URL = '';

const app = require('../server');

test('returns real 404 responses for unknown pages and API routes', async t => {
  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(() => {
    httpServer.closeAllConnections();
    return new Promise(resolve => httpServer.close(resolve));
  });

  const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  const missingPage = await fetch(`${baseUrl}/this-page-does-not-exist`);
  assert.equal(missingPage.status, 404);
  assert.match(missingPage.headers.get('content-type'), /text\/html/);
  assert.match(await missingPage.text(), /Página no encontrada/);

  const missingApiRoute = await fetch(`${baseUrl}/api/this-route-does-not-exist`);
  assert.equal(missingApiRoute.status, 404);
  assert.match(missingApiRoute.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await missingApiRoute.json(), { error: 'Ruta no encontrada.' });

  const homepage = await fetch(`${baseUrl}/`);
  assert.equal(homepage.status, 200);
});
