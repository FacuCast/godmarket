const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const appSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
  .replace('window.app = new GodMarketApp();', 'window.aggregateOrderStatus = aggregateOrderStatus;');

function getAggregateStatus(statuses) {
  const window = {};
  vm.runInNewContext(appSource, {
    window,
    document: { addEventListener() {} },
    localStorage: { getItem: () => null, removeItem() {} },
    console
  });
  return window.aggregateOrderStatus(statuses);
}

test('aggregates multi-business orders by the least advanced fulfillment state', () => {
  assert.equal(getAggregateStatus(['despachado', 'pendiente']), 'pendiente');
  assert.equal(getAggregateStatus(['en_preparacion', 'despachado']), 'en_preparacion');
  assert.equal(getAggregateStatus(['entregado', 'entregado']), 'entregado');
});

test('prioritizes open support and refund states over normal progress', () => {
  assert.equal(getAggregateStatus(['en_preparacion', 'en_disputa']), 'en_disputa');
  assert.equal(getAggregateStatus(['reembolsado', 'entregado']), 'reembolsado');
});
