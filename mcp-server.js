const path = require('path');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');

const CARD_PATH = path.join(__dirname, '.well-known', 'mcp', 'server-card.json');

function createMcpServer(db) {
  const server = new McpServer({
    name: 'godmarket',
    version: '1.0.0',
    title: 'GOD MARKET'
  });

  server.registerTool('list_businesses', {
    title: 'Listar comercios',
    description: 'Devuelve los comercios publicados en GOD MARKET.',
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, async () => {
    const businesses = db.getBusinesses().map(business => ({
      id: business.id,
      name: business.name,
      tagline: business.tagline,
      neighborhood: business.neighborhood,
      address: business.address,
      phone: business.phone,
      deliveryTime: business.deliveryTime,
      deliveryFee: business.deliveryFee,
      isOpen: business.isOpen,
      description: business.description
    }));
    return { content: [{ type: 'text', text: JSON.stringify(businesses) }] };
  });

  server.registerTool('list_products', {
    title: 'Listar productos',
    description: 'Devuelve los productos disponibles publicados en GOD MARKET.',
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, async () => {
    const products = db.getProducts()
      .filter(product => product.isAvailable !== false)
      .map(product => {
        const business = product.businessId ? db.getBusinessById(product.businessId) : null;
        return {
          id: product.id,
          name: product.name,
          description: product.description,
          price: Number(product.price),
          category: product.category,
          image: product.image,
          businessId: product.businessId,
          businessName: business?.name || product.businessName || '',
          businessNeighborhood: business?.neighborhood || product.businessNeighborhood || ''
        };
      });
    return { content: [{ type: 'text', text: JSON.stringify(products) }] };
  });

  return server;
}

function registerMcpRoutes(app, db, rateLimiter) {
  app.options('/.well-known/mcp/server-card.json', (req, res) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.sendStatus(204);
  });

  app.get('/.well-known/mcp/server-card.json', (req, res) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'public, max-age=3600'
    });
    res.type('application/json').sendFile(CARD_PATH);
  });

  const middleware = rateLimiter ? [rateLimiter] : [];
  app.all('/mcp', ...middleware, async (req, res) => {
    const server = createMcpServer(db);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('Error procesando solicitud MCP:', error.message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Error interno del servidor MCP.' });
      }
    } finally {
      await server.close().catch(error => {
        console.error('Error cerrando sesión MCP:', error.message);
      });
    }
  });
}

module.exports = { createMcpServer, registerMcpRoutes };
