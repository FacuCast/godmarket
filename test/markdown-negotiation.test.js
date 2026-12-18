const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.DATABASE_URL = '';
process.env.SUPABASE_DB_URL = '';

const app = require('../server');

test('serves Markdown only when the homepage is explicitly requested as Markdown', async t => {
  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(() => {
    httpServer.closeAllConnections();
    return new Promise(resolve => httpServer.close(resolve));
  });

  const homepage = `http://127.0.0.1:${httpServer.address().port}/`;
  const markdownResponse = await fetch(homepage, {
    headers: { Accept: 'text/markdown' }
  });
  assert.equal(markdownResponse.status, 200);
  assert.match(markdownResponse.headers.get('content-type'), /^text\/markdown\b/);
  assert.match(markdownResponse.headers.get('vary'), /Accept/i);
  assert.match(markdownResponse.headers.get('link'), /<https:\/\/somosgodmarket\.com\/llms\.txt>/);
  assert.match(markdownResponse.headers.get('link'), /rel="alternate"; type="text\/markdown"/);
  assert.match(await markdownResponse.text(), /# GOD MARKET/);

  const htmlResponse = await fetch(homepage, {
    headers: { Accept: 'text/html' }
  });
  assert.equal(htmlResponse.status, 200);
  assert.match(htmlResponse.headers.get('content-type'), /^text\/html\b/);
  assert.match(htmlResponse.headers.get('link'), /<https:\/\/somosgodmarket\.com\/llms\.txt>/);

  const weightedResponse = await fetch(homepage, {
    headers: { Accept: 'text/html, text/markdown;q=0.2' }
  });
  assert.match(weightedResponse.headers.get('content-type'), /^text\/html\b/);
});
