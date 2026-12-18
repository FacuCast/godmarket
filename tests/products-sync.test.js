const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const productsScript = fs.readFileSync(
  path.join(__dirname, '..', 'js', 'products.js'),
  'utf8'
);

test('keeps the cached catalog and retries when the API recovers', async () => {
  const storage = new Map([
    ['godmarket_products_v2026_prod', JSON.stringify([{ id: 'cached-product' }])],
    ['godmarket_businesses_v2026_prod', JSON.stringify([{ id: 'cached-business' }])]
  ]);
  const listeners = {};
  const timers = new Map();
  let nextTimerId = 0;
  let apiAvailable = false;

  const context = {
    console: { warn() {} },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value)
    },
    window: {
      addEventListener: (name, listener) => { listeners[name] = listener; }
    },
    fetch: async url => {
      if (!apiAvailable) return { ok: false, status: 403 };
      return {
        ok: true,
        status: 200,
        json: async () => url === '/api/products'
          ? [{ id: 'live-product' }]
          : [{ id: 'live-business' }]
      };
    },
    setTimeout: callback => {
      const id = ++nextTimerId;
      timers.set(id, callback);
      return id;
    },
    clearTimeout: id => timers.delete(id),
    setImmediate
  };
  vm.runInNewContext(productsScript, context, { filename: 'products.js' });

  const manager = context.window.productManager;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.products[0].id, 'cached-product');
  assert.equal(manager.businesses[0].id, 'cached-business');
  assert.equal(timers.size, 1);

  apiAvailable = true;
  listeners.online();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(manager.products[0].id, 'live-product');
  assert.equal(manager.businesses[0].id, 'live-business');
  assert.equal(timers.size, 0);
});
