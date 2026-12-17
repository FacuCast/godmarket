const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const appSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
  .replace('window.app = new GodMarketApp();', 'window.GodMarketApp = GodMarketApp;');

function createAppHarness(businesses) {
  const targets = {
    'cafeterias-section': { id: 'cafeterias-section', scrollIntoView() { this.scrolled = true; } },
    'products-section-container': { id: 'products-section-container', scrollIntoView() { this.scrolled = true; } }
  };
  const window = { productManager: { getAllBusinesses: () => businesses } };
  vm.runInNewContext(appSource, {
    window,
    document: {
      addEventListener() {},
      getElementById: id => targets[id] || null,
      querySelector: () => null
    },
    localStorage: { getItem: () => null, removeItem() {} },
    console
  });
  const app = Object.create(window.GodMarketApp.prototype);
  app.setBusiness = () => {};
  return { app, targets };
}

test('explore cafeterias takes customers to the empty catalog when no businesses are published', () => {
  const { app, targets } = createAppHarness([]);

  app.showAllStores();

  assert.equal(targets['products-section-container'].scrolled, true);
  assert.equal(targets['cafeterias-section'].scrolled, undefined);
});

test('explore cafeterias takes customers to the store list when businesses are available', () => {
  const { app, targets } = createAppHarness([{ id: 'cafe-garin' }]);

  app.showAllStores();

  assert.equal(targets['cafeterias-section'].scrolled, true);
  assert.equal(targets['products-section-container'].scrolled, undefined);
});
