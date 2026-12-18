const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

test('describes the site, organization, service, and main sections in JSON-LD', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(script, 'homepage JSON-LD script should exist');

  const structuredData = JSON.parse(script[1]);
  const website = structuredData['@graph'].find(node => node['@type'] === 'WebSite');
  const webpage = structuredData['@graph'].find(node => node['@type'] === 'WebPage');
  const organization = structuredData['@graph'].find(node => node['@type'] === 'Organization');
  const service = structuredData['@graph'].find(node => node['@type'] === 'Service');
  const mainSections = structuredData['@graph'].find(node => node['@type'] === 'ItemList');

  assert.ok(organization, 'GOD MARKET should have an Organization node');
  assert.ok(webpage, 'homepage should have a WebPage node');
  assert.ok(service, 'marketplace should have a Service node');
  assert.ok(mainSections, 'homepage sections should have an ItemList node');
  assert.equal(new Set(structuredData['@graph'].map(node => node['@type'])).size, 5);
  assert.equal(organization['@id'], 'https://somosgodmarket.com/#organization');
  assert.equal(organization.name, 'GOD MARKET');
  assert.equal(organization.url, 'https://somosgodmarket.com/');
  assert.match(organization.logo, /^https:\/\/somosgodmarket\.com\//);
  assert.deepEqual(organization.sameAs, ['https://wa.me/5491169567843']);
  assert.equal(organization.contactPoint.url, 'https://wa.me/5491169567843');
  assert.ok(organization.areaServed.length > 0);
  assert.equal(website.publisher['@id'], organization['@id']);
  assert.equal(webpage.isPartOf['@id'], website['@id']);
  assert.equal(service.provider['@id'], organization['@id']);
  assert.equal(webpage.mainEntity['@id'], service['@id']);
  assert.deepEqual(mainSections.itemListElement.map(item => item.name), [
    'Catálogo de productos',
    'Comercios',
    'Portal de comercios'
  ]);
  assert.equal(structuredData['@graph'].some(node => node['@type'] === 'FoodEstablishment'), false);
});
