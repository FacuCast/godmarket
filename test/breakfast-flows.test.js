const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.ENABLE_DEMO_LOGIN = 'true';
process.env.DATABASE_URL = '';
process.env.SUPABASE_DB_URL = '';

const app = require('../server');
const db = require('../db');

const cartSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'cart.js'), 'utf8') +
  '\nwindow.CartManager = CartManager;';
const checkoutSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'checkout.js'), 'utf8') +
  '\nwindow.CheckoutHandler = CheckoutHandler;';

function createCart(businesses) {
  const storage = new Map();
  const businessById = new Map(businesses.map(b => [b.id, b]));
  const window = {
    productManager: {
      getBusinessById: id => businessById.get(id),
      getBusinessPromoState: bOrId => {
        const b = typeof bOrId === 'string' ? businessById.get(bOrId) : bOrId;
        return {
          isPromoActive: Boolean(b && b.isPromoActive),
          serviceFeeRate: b ? b.serviceFeeRate : 0.2,
          standardServiceFeeRate: b ? b.standardServiceFeeRate : 0.2
        };
      }
    }
  };
  vm.runInNewContext(cartSource, {
    window,
    localStorage: {
      getItem: k => storage.get(k) || null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: k => storage.delete(k)
    },
    console
  });
  return window.cartManager;
}

test('cart tracks product quantities, decrements, and calculates vendor free-shipping progress', () => {
  const cart = createCart([
    { id: 'cafe-a', name: 'Café A', deliveryFee: 1500, freeShippingFrom: 30000, serviceFeeRate: 0 }
  ]);
  const prod = { id: 'p-box', businessId: 'cafe-a', businessName: 'Café A', price: 12000 };

  cart.addItem(prod, 2);
  assert.equal(cart.getQuantityForProduct('p-box'), 2);

  let progress = cart.getVendorShippingProgress();
  assert.equal(progress.length, 1);
  assert.equal(progress[0].remaining, 6000);
  assert.equal(progress[0].unlocked, false);
  assert.equal(progress[0].progressPct, 80);

  cart.addItem(prod, 1);
  progress = cart.getVendorShippingProgress();
  assert.equal(progress[0].unlocked, true);
  assert.equal(progress[0].remaining, 0);
  assert.equal(progress[0].progressPct, 100);

  cart.decrementProduct('p-box');
  assert.equal(cart.getQuantityForProduct('p-box'), 2);

  cart.setDeliveryType('pickup');
  assert.equal(cart.getVendorShippingProgress().length, 0);
});

test('checkout WhatsApp message includes beverage, gift card signature, and surprise recipient block', () => {
  const window = {};
  vm.runInNewContext(checkoutSource, {
    window,
    localStorage: { getItem: () => null, setItem: () => {} },
    fetch: () => {},
    console
  });
  const checkout = new window.CheckoutHandler();
  const cart = {
    deliveryType: 'delivery',
    items: [
      {
        product: {
          id: 'p1',
          businessId: 'b1',
          businessName: 'Desayunos Sol',
          businessNeighborhood: 'Garín',
          name: 'Box Cumpleaños',
          price: 22000
        },
        quantity: 1,
        customization: {
          beverage: 'Café con leche',
          dedication: '¡Feliz cumple!',
          cardSignature: 'Tu familia',
          isAnonymous: false,
          candle: true,
          note: 'Sin frutos secos'
        }
      }
    ],
    getSubtotal: () => 22000,
    getServiceFee: () => 0,
    getWaivedServiceFee: () => 4400,
    getStandardServiceFeeRate: () => 0.2,
    getEffectiveDeliveryFee: () => 1500,
    getTotal: () => 23500,
    formatCurrency: n => `$ ${Number(n).toLocaleString('es-AR')}`
  };

  const msg = checkout.generateWhatsAppMessage({
    fullName: 'Mariana Pérez',
    phone: '1155443322',
    address: 'Belgrano 450',
    zone: 'Garín',
    deliveryTime: 'Mañana (22/12) · 09:00 a 10:30 hs',
    paymentMethod: 'cash',
    giftDetails: {
      isGift: true,
      recipientName: 'Sofía Gómez',
      recipientPhone: '1144223311',
      contactPreference: 'surprise_buyer',
      cardMessage: '¡Que tengas un día hermoso!',
      cardSignature: 'Mariana',
      isAnonymous: false
    }
  }, cart, 'ORD-9991');

  assert.match(msg, /Infusión \/ Opción:_ Café con leche/);
  assert.match(msg, /Tarjeta dedicatoria:_ "¡Feliz cumple!" — De: Tu familia/);
  assert.match(msg, /DESAYUNO REGALO SORPRESA/);
  assert.match(msg, /Recibe:\* Sofía Gómez/);
  assert.match(msg, /Sorpresa total/);
  assert.match(msg, /Que tengas un día hermoso/);
  assert.match(msg, /Mañana \(22\/12\) · 09:00 a 10:30 hs/);
});

test('cart calculates paid extras in subtotal, service fee, shipping progress, and catalog sync', () => {
  const cart = createCart([
    { id: 'cafe-a', name: 'Café A', deliveryFee: 1500, freeShippingFrom: 30000, serviceFeeRate: 0.1 }
  ]);
  const prod = {
    id: 'p-box',
    businessId: 'cafe-a',
    businessName: 'Café A',
    price: 20000,
    extras: [{ name: 'Taza cerámica', price: 4500 }, { name: 'Globo', price: 2500 }]
  };

  cart.addItem(prod, 1, { extras: [{ name: 'Taza cerámica', price: 4500 }, { name: 'Globo', price: 2500 }] });
  assert.equal(cart.getItemUnitPrice(cart.items[0]), 27000);
  assert.equal(cart.getSubtotal(), 27000);
  assert.equal(cart.getServiceFee(), 2700);
  assert.equal(cart.getVendorShippingProgress()[0].remaining, 3000);

  // Al sincronizar catálogo con un precio de extra actualizado, el carrito actualiza el precio del extra
  cart.syncWithCatalog([
    { ...prod, isAvailable: true, extras: [{ name: 'Taza cerámica', price: 5000 }] }
  ]);
  assert.equal(cart.items[0].customization.extras.length, 1);
  assert.equal(cart.items[0].customization.extras[0].price, 5000);
  assert.equal(cart.getSubtotal(), 25000);
});

test('seller and buyer breakfast flow APIs support store open/pause, product stock toggle, options, paid extras, capacity, gift orders, and verified reviews', async t => {
  const dataDir = path.join(__dirname, '..', 'data');
  const backupFiles = ['sellers.json', 'businesses.json', 'products.json', 'orders.json', 'reviews.json'];
  const backups = new Map(backupFiles.map(file => [file, fs.readFileSync(path.join(dataDir, file), 'utf8')]));

  const httpServer = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  const port = httpServer.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let createdProductId = null;
  let createdBusinessId = null;
  let createdSellerId = null;
  let createdOrderId = null;

  t.after(async () => {
    httpServer.closeAllConnections();
    await new Promise(resolve => httpServer.close(resolve));
    // Restaurar archivos locales y caches en memoria para no contaminar ./data
    for (const [file, content] of backups.entries()) {
      fs.writeFileSync(path.join(dataDir, file), content, 'utf8');
    }
    if (createdProductId) db.deleteProduct(createdProductId);
    const businesses = db.getBusinesses();
    const bIdx = businesses.findIndex(b => b.id === createdBusinessId);
    if (bIdx >= 0) businesses.splice(bIdx, 1);
    const sellers = db.getSellers();
    const sIdx = sellers.findIndex(s => s.id === createdSellerId);
    if (sIdx >= 0) sellers.splice(sIdx, 1);
    const orders = db.getOrders();
    const oIdx = orders.findIndex(o => o.id === createdOrderId);
    if (oIdx >= 0) orders.splice(oIdx, 1);
    const reviews = db.getReviews();
    const rIdx = reviews.findIndex(r => r.orderId === createdOrderId);
    if (rIdx >= 0) reviews.splice(rIdx, 1);
    for (const [file, content] of backups.entries()) {
      fs.writeFileSync(path.join(dataDir, file), content, 'utf8');
    }
  });

  // 1. Vendedor inicia sesión demo y registra su local con horario de corte y cupo diario
  const authRes = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      isDemo: true,
      demoUser: {
        id: 'test_breakfast_seller_01',
        email: 'desayunos.test@godmarket.com',
        name: 'Laura Desayunos'
      }
    })
  });
  assert.equal(authRes.status, 200);
  const authData = await authRes.json();
  assert.equal(authData.success, true);
  createdSellerId = authData.seller.id;

  const regRes = await fetch(`${baseUrl}/api/seller/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authData.token}`
    },
    body: JSON.stringify({
      businessName: 'Amanecer Desayunos Test',
      tagline: 'Boxes sorpresa y café de especialidad',
      neighborhood: 'Garín',
      address: 'Belgrano 210, Garín',
      phone: '5491155443322',
      schedule: '07:30 - 19:30 hs',
      deliveryFee: 1200,
      freeShippingFrom: 30000,
      acceptsScheduledOrders: true,
      orderCutoffHour: 20,
      dailyOrderLimit: 5,
      deliveryTime: '30-45 min',
      covers: ['assets/images/hero_breakfast.webp', 'assets/images/velvet_bakery.webp'],
      transferAlias: 'amanecer.desayunos.mp'
    })
  });
  assert.equal(regRes.status, 200);
  const regData = await regRes.json();
  createdBusinessId = regData.business.id;
  assert.equal(regData.business.freeShippingFrom, 30000);
  assert.equal(regData.business.acceptsScheduledOrders, true);
  assert.equal(regData.business.orderCutoffHour, 20);
  assert.equal(regData.business.dailyOrderLimit, 5);
  assert.equal(regData.business.dailySlotsRemaining, 5);
  assert.deepEqual(regData.business.covers, ['assets/images/hero_breakfast.webp', 'assets/images/velvet_bakery.webp']);
  assert.equal(regData.business.cover, 'assets/images/hero_breakfast.webp');

  const sellerHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${regData.token}`
  };

  // 2. Vendedor publica un desayuno con opciones de infusión, etiquetas dietarias y adicionales pagos
  const prodRes = await fetch(`${baseUrl}/api/seller/products`, {
    method: 'POST',
    headers: sellerHeaders,
    body: JSON.stringify({
      name: 'Box Amanecer Premium',
      category: 'boxes',
      categoryName: 'Boxes de Regalo',
      price: 21500,
      portion: 'Para 2 personas',
      description: 'Croissants, budín, jugo exprimido y taza cerámica.',
      options: ['Café con leche', 'Jugo natural', 'Té en hebras'],
      extras: [
        { name: 'Taza cerámica', price: 4500 },
        { name: 'Globo cumpleaños', price: 2500 }
      ],
      dietaryTags: ['Para regalar', 'Para compartir'],
      allowGiftCard: true
    })
  });
  assert.equal(prodRes.status, 200);
  const prodData = await prodRes.json();
  createdProductId = prodData.product.id;
  assert.deepEqual(prodData.product.options, ['Café con leche', 'Jugo natural', 'Té en hebras']);
  assert.deepEqual(prodData.product.extras, [
    { name: 'Taza cerámica', price: 4500 },
    { name: 'Globo cumpleaños', price: 2500 }
  ]);

  // 3. Vendedor pausa el producto (sin stock): desaparece del catálogo público pero sigue en su panel
  const pauseRes = await fetch(`${baseUrl}/api/seller/products/${encodeURIComponent(createdProductId)}`, {
    method: 'PUT',
    headers: sellerHeaders,
    body: JSON.stringify({ isAvailable: false })
  });
  assert.equal(pauseRes.status, 200);

  const publicAfterPause = await (await fetch(`${baseUrl}/api/products?businessId=${encodeURIComponent(createdBusinessId)}`)).json();
  assert.equal(publicAfterPause.some(p => p.id === createdProductId), false);

  const sellerAfterPause = await (await fetch(`${baseUrl}/api/seller/products?businessId=${encodeURIComponent(createdBusinessId)}`, {
    headers: sellerHeaders
  })).json();
  assert.equal(sellerAfterPause.some(p => p.id === createdProductId && p.isAvailable === false), true);

  // 4. Vendedor reactiva el producto y pausa temporalmente el local (isOpen: false)
  const resumeRes = await fetch(`${baseUrl}/api/seller/products/${encodeURIComponent(createdProductId)}`, {
    method: 'PUT',
    headers: sellerHeaders,
    body: JSON.stringify({ isAvailable: true })
  });
  assert.equal(resumeRes.status, 200);

  const closeStoreRes = await fetch(`${baseUrl}/api/seller/profile`, {
    method: 'PUT',
    headers: sellerHeaders,
    body: JSON.stringify({
      businessId: createdBusinessId,
      updates: { isOpen: false, freeShippingFrom: 25000 }
    })
  });
  assert.equal(closeStoreRes.status, 200);
  const closeStoreData = await closeStoreRes.json();
  assert.equal(closeStoreData.business.isOpen, false);
  assert.equal(closeStoreData.business.freeShippingFrom, 25000);

  // 5. Comprador realiza un pedido de Desayuno Regalo Sorpresa con extra pago (intentando manipular precio del extra -> servidor usa precio autoritativo $4.500 -> subtotal $26.000 -> envío bonificado por superar $25.000)
  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'ORD-GIFT901',
      customerName: 'Lucas Fernández',
      customerPhone: '1166778899',
      deliveryType: 'delivery',
      address: 'Belgrano 500',
      zone: 'Garín',
      deliveryTime: 'Mañana (22/12) · 09:00 a 10:30 hs',
      paymentMethod: 'cash',
      giftDetails: {
        isGift: true,
        recipientName: 'Camila Ruiz',
        recipientPhone: '1122334455',
        contactPreference: 'surprise_buyer',
        cardMessage: '¡Feliz cumpleaños Cami!',
        cardSignature: 'Lucas',
        isAnonymous: false
      },
      items: [
        {
          product: { id: createdProductId },
          quantity: 1,
          customization: {
            beverage: 'Café con leche',
            extras: [{ name: 'Taza cerámica', price: 1 }],
            dedication: '¡Feliz cumpleaños Cami!',
            cardSignature: 'Lucas',
            candle: true
          }
        }
      ]
    })
  });
  assert.equal(orderRes.status, 200);
  const orderData = await orderRes.json();
  createdOrderId = orderData.order.id;
  assert.equal(orderData.order.subtotal, 26000);
  assert.equal(orderData.order.deliveryFee, 0);
  assert.equal(orderData.order.items[0].customization.extras[0].price, 4500);
  assert.equal(orderData.order.giftDetails.isGift, true);
  assert.equal(orderData.order.giftDetails.recipientName, 'Camila Ruiz');

  // El cupo diario restante del local bajó automáticamente de 5 a 4
  const bizList = await (await fetch(`${baseUrl}/api/businesses`)).json();
  const updatedBizState = bizList.find(b => b.id === createdBusinessId);
  assert.equal(updatedBizState.todayOrdersCount, 1);
  assert.equal(updatedBizState.dailySlotsRemaining, 4);

  // 6. Vendedor recibe el pedido y avanza el estado; comprador NO puede reseñar antes de entregado
  const sellerOrders = await (await fetch(`${baseUrl}/api/seller/orders?businessId=${encodeURIComponent(createdBusinessId)}`, {
    headers: sellerHeaders
  })).json();
  const receivedOrder = sellerOrders.find(o => o.id === createdOrderId);
  assert.ok(receivedOrder);
  assert.equal(receivedOrder.giftDetails.recipientName, 'Camila Ruiz');

  const patchPrep = await fetch(`${baseUrl}/api/seller/orders/${encodeURIComponent(createdOrderId)}`, {
    method: 'PATCH',
    headers: sellerHeaders,
    body: JSON.stringify({ status: 'en_preparacion' })
  });
  assert.equal(patchPrep.status, 200);

  const earlyReviewRes = await fetch(`${baseUrl}/api/orders/${encodeURIComponent(createdOrderId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '1166778899', rating: 5, comment: 'Muy bueno' })
  });
  assert.equal(earlyReviewRes.status, 409);

  // 7. Vendedor marca como entregado -> comprador califica con 5 estrellas y se actualiza el promedio público
  const patchDelivered = await fetch(`${baseUrl}/api/seller/orders/${encodeURIComponent(createdOrderId)}`, {
    method: 'PATCH',
    headers: sellerHeaders,
    body: JSON.stringify({ status: 'entregado' })
  });
  assert.equal(patchDelivered.status, 200);

  const reviewRes = await fetch(`${baseUrl}/api/orders/${encodeURIComponent(createdOrderId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: '1166778899',
      rating: 5,
      tags: ['Llegó a horario', 'Ideal para regalar'],
      comment: 'Hermosa sorpresa, llegó perfecto.'
    })
  });
  assert.equal(reviewRes.status, 200);
  const reviewData = await reviewRes.json();
  assert.equal(reviewData.success, true);
  assert.equal(reviewData.business.rating, 5);
  assert.equal(reviewData.business.reviews, 1);

  const publicReviewsRes = await fetch(`${baseUrl}/api/businesses/${encodeURIComponent(createdBusinessId)}/reviews`);
  const publicReviewsData = await publicReviewsRes.json();
  assert.equal(publicReviewsData.count, 1);
  assert.equal(publicReviewsData.reviews[0].customerName, 'Lucas');

  const statusAfterReview = await (await fetch(`${baseUrl}/api/orders/${encodeURIComponent(createdOrderId)}/status?phone=1166778899`)).json();
  assert.equal(statusAfterReview.reviewed, true);

  // No permite duplicar reseña
  const dupReviewRes = await fetch(`${baseUrl}/api/orders/${encodeURIComponent(createdOrderId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '1166778899', rating: 4 })
  });
  assert.equal(dupReviewRes.status, 409);

  // 8. Horario cortado (2 turnos: 08:00-10:00 y 15:00-19:00) + validación de solapamiento
  const overlapRes = await fetch(`${baseUrl}/api/seller/profile`, {
    method: 'PUT',
    headers: sellerHeaders,
    body: JSON.stringify({
      businessId: createdBusinessId,
      updates: {
        scheduleMode: 'split',
        scheduleDays: 'Lun a sáb',
        scheduleSlots: [
          { open: '08:00', close: '16:00' },
          { open: '15:00', close: '19:00' }
        ]
      }
    })
  });
  assert.equal(overlapRes.status, 400);

  const splitRes = await fetch(`${baseUrl}/api/seller/profile`, {
    method: 'PUT',
    headers: sellerHeaders,
    body: JSON.stringify({
      businessId: createdBusinessId,
      updates: {
        scheduleMode: 'split',
        scheduleDays: 'Lun a sáb',
        scheduleSlots: [
          { open: '08:00', close: '10:00' },
          { open: '15:00', close: '19:00' }
        ]
      }
    })
  });
  assert.equal(splitRes.status, 200);
  const splitData = await splitRes.json();
  assert.equal(splitData.business.scheduleMode, 'split');
  assert.equal(splitData.business.scheduleSlots.length, 2);
  assert.equal(splitData.business.schedule, 'Lun a sáb · 08:00–10:00 y 15:00–19:00 hs');

  // 9. SEO SSR: sitemap dinámico incluye landings + la tienda creada, /tienda/:id y /?tienda=:id renderizan OG y JSON-LD del local
  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.match(sitemapXml, /\/desayunos-a-domicilio-garin<\/loc>/);
  assert.match(sitemapXml, /\/desayunos-a-domicilio-escobar<\/loc>/);
  assert.ok(sitemapXml.includes(`/tienda/${encodeURIComponent(createdBusinessId)}</loc>`));

  const landingRes = await fetch(`${baseUrl}/desayunos-a-domicilio-garin`);
  assert.equal(landingRes.status, 200);
  const landingHtml = await landingRes.text();
  assert.match(landingHtml, /Desayunos a domicilio y sorpresa en Garín/);
  assert.match(landingHtml, /"@type":"FAQPage"/);

  const storePageRes = await fetch(`${baseUrl}/tienda/${encodeURIComponent(createdBusinessId)}`);
  assert.equal(storePageRes.status, 200);
  const storePageHtml = await storePageRes.text();
  assert.ok(storePageHtml.includes('Café Sol de Mañana'));
  assert.match(storePageHtml, /"@type":"Bakery"/);
  assert.match(storePageHtml, /"@type":"AggregateRating"/);

  const missingStoreRes = await fetch(`${baseUrl}/tienda/local-inexistente-999`);
  assert.equal(missingStoreRes.status, 404);

  const sharedIndexRes = await fetch(`${baseUrl}/?tienda=${encodeURIComponent(createdBusinessId)}`);
  assert.equal(sharedIndexRes.status, 200);
  const sharedIndexHtml = await sharedIndexRes.text();
  assert.ok(sharedIndexHtml.includes('<title>Café Sol de Mañana'));
  assert.ok(sharedIndexHtml.includes(`/tienda/${encodeURIComponent(createdBusinessId)}`));
});

test('Horario cortado calcula apertura automática, pausa entre turnos y próxima apertura en hora AR', () => {
  const biz = {
    isOpen: true,
    scheduleMode: 'split',
    scheduleDays: 'Lun a sáb',
    scheduleSlots: [
      { open: '08:00', close: '10:00' },
      { open: '15:00', close: '19:00' }
    ]
  };

  // Miércoles 2026-12-30 en UTC-3 (Argentina):
  // 09:00 AR = 12:00 UTC -> Abierto turno mañana (cierra 10:00)
  const morning = db.computeBusinessScheduleStatus(biz, new Date('2026-12-30T12:00:00Z'));
  assert.equal(morning.isOpenNow, true);
  assert.equal(morning.scheduleStatus, 'open');
  assert.equal(morning.currentCloseLabel, '10:00');

  // 12:30 AR = 15:30 UTC -> Pausa entre turnos (reabre hoy 15:00 hs)
  const middayGap = db.computeBusinessScheduleStatus(biz, new Date('2026-12-30T15:30:00Z'));
  assert.equal(middayGap.isOpenNow, false);
  assert.equal(middayGap.scheduleStatus, 'between_shifts');
  assert.equal(middayGap.nextOpenLabel, 'hoy 15:00 hs');

  // 16:30 AR = 19:30 UTC -> Abierto turno tarde (cierra 19:00)
  const afternoon = db.computeBusinessScheduleStatus(biz, new Date('2026-12-30T19:30:00Z'));
  assert.equal(afternoon.isOpenNow, true);
  assert.equal(afternoon.currentCloseLabel, '19:00');

  // 20:30 AR = 23:30 UTC -> Cerrado por hoy (abre mañana 08:00 hs)
  const evening = db.computeBusinessScheduleStatus(biz, new Date('2026-12-30T23:30:00Z'));
  assert.equal(evening.isOpenNow, false);
  assert.equal(evening.scheduleStatus, 'closed_hours');
  assert.equal(evening.nextOpenLabel, 'mañana 08:00 hs');

  // Sábado 2027-01-02 20:00 AR (23:00 UTC) -> Domingo cerrado (Lun a sáb), abre lun 08:00 hs
  const satNight = db.computeBusinessScheduleStatus(biz, new Date('2027-01-02T23:00:00Z'));
  assert.equal(satNight.isOpenNow, false);
  assert.equal(satNight.nextOpenLabel, 'lun 08:00 hs');

  // Pausa manual del vendedor siempre prevalece incluso durante el turno mañana
  const paused = db.computeBusinessScheduleStatus({ ...biz, isOpen: false }, new Date('2026-12-30T12:00:00Z'));
  assert.equal(paused.isOpenNow, false);
  assert.equal(paused.scheduleStatus, 'manual_paused');
});
