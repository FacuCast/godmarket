const assert = require('node:assert/strict');
const express = require('express');
const { test } = require('node:test');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { registerMcpRoutes } = require('../mcp-server');

test('publishes the MCP card and serves its advertised read-only tools', async t => {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const businesses = [{
    id: 'cafe-central',
    name: 'Café Central',
    neighborhood: 'Garín',
    sellerId: 'private-seller-id'
  }];
  const products = [
    { id: 'cake', name: 'Torta', price: 12000, businessId: 'cafe-central' },
    { id: 'paused', name: 'Producto pausado', price: 9000, isAvailable: false }
  ];
  registerMcpRoutes(app, {
    getBusinesses: () => businesses,
    getProducts: () => products,
    getBusinessById: id => businesses.find(business => business.id === id) || null
  });

  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  let client = null;
  t.after(async () => {
    if (client) await client.close();
    httpServer.closeAllConnections();
    await new Promise(resolve => httpServer.close(resolve));
  });

  const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  const cardResponse = await fetch(`${baseUrl}/.well-known/mcp/server-card.json`, {
    headers: { Origin: 'https://mcp-client.example' }
  });
  assert.equal(cardResponse.status, 200);
  assert.match(cardResponse.headers.get('content-type'), /application\/json/);
  assert.equal(cardResponse.headers.get('access-control-allow-origin'), '*');
  const preflightResponse = await fetch(`${baseUrl}/.well-known/mcp/server-card.json`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://mcp-client.example',
      'Access-Control-Request-Method': 'GET'
    }
  });
  assert.equal(preflightResponse.status, 204);
  assert.equal(preflightResponse.headers.get('access-control-allow-origin'), '*');

  const card = await cardResponse.json();
  assert.equal(card.serverInfo.name, 'godmarket');
  assert.equal(card.serverInfo.version, '1.0.0');
  assert.equal(card.transport.endpoint, 'https://somosgodmarket.com/mcp');
  assert.deepEqual(card.tools.map(tool => tool.name), ['list_businesses', 'list_products']);

  client = new Client({ name: 'godmarket-test-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));
  await client.connect(transport);

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name), ['list_businesses', 'list_products']);

  const productResult = await client.callTool({ name: 'list_products', arguments: {} });
  const returnedProducts = JSON.parse(productResult.content[0].text);
  assert.deepEqual(returnedProducts.map(product => product.id), ['cake']);
  assert.equal(returnedProducts[0].businessName, 'Café Central');

  const businessResult = await client.callTool({ name: 'list_businesses', arguments: {} });
  const returnedBusinesses = JSON.parse(businessResult.content[0].text);
  assert.equal(returnedBusinesses[0].name, 'Café Central');
  assert.equal('sellerId' in returnedBusinesses[0], false);
});
