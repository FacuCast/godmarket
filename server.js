const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const db = require('./db');
const uploadHandler = require('./api/upload');
const { registerMcpRoutes } = require('./mcp-server');
const seo = require('./seo');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.');
}
if (process.env.NODE_ENV === 'production') {
  const missingProductionConfig = [
    'DATABASE_URL',
    'GOOGLE_CLIENT_ID',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
    'ADMIN_TOKEN'
  ].filter(name => !process.env[name]);
  if (process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.length < 32) {
    missingProductionConfig.push('ADMIN_TOKEN (must contain at least 32 characters)');
  }
  if (missingProductionConfig.length) {
    throw new Error(`Missing production configuration: ${missingProductionConfig.join(', ')}.`);
  }
}

const allowedOrigins = new Set(
  (process.env.APP_ORIGINS || 'https://somosgodmarket.com,https://www.somosgodmarket.com')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.add('http://localhost:3000');
  allowedOrigins.add('http://localhost:3001');
}

// ============================================================================
// 1. CABECERAS DE SEGURIDAD Y PROTECCIONES GLOBALES (HELMET + CORS)
// ============================================================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://apis.google.com', 'https://www.gstatic.com', 'https://unpkg.com', 'https://cdn.jsdelivr.net'],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com', 'https://fonts.googleapis.com', 'https://unpkg.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://oauth2.googleapis.com', 'https://api.cloudinary.com', 'https://res.cloudinary.com', 'https://nominatim.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://images.unsplash.com', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com', 'https://lh3.googleusercontent.com', 'https://unpkg.com', 'https://cdn.jsdelivr.net'],
      workerSrc: ["'self'", 'blob:'],
      frameSrc: ["'self'", 'https://accounts.google.com'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false, // No bloquear comunicación con popup de Google
  crossOriginResourcePolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' } // Requerido por Google Identity Services
}));

app.use((req, res, next) => {
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use((req, res, next) => {
  if (req.path !== '/mcp' && req.path !== '/.well-known/mcp/server-card.json') {
    return next();
  }
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-Id',
    'Access-Control-Expose-Headers': 'MCP-Protocol-Version, MCP-Session-Id'
  });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-token'],
  maxAge: 600
}));

// ============================================================================
// 2. RATE LIMITING (DEFENSA CONTRA BRUTE-FORCE, SPAM Y DOS)
// ============================================================================
// Límite general para la API: 180 peticiones por minuto por IP
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes desde esta dirección IP. Intenta en un minuto.' }
});
app.use('/api/', apiLimiter);

// Asegurar que la base de datos esté inicializada antes de atender rutas API
app.use('/api/', async (req, res, next) => {
  try {
    await db.ready;
    next();
  } catch (err) {
    next(err);
  }
});

// Límite estricto para creación de pedidos: máximo 30 pedidos en 10 min por IP
const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Límite temporal de pedidos alcanzado. Por favor aguarda unos minutos.' }
});

// Límite estricto para subida de fotos: máximo 40 subidas en 10 min por IP (protege Cloudinary)
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Límite de subida de imágenes alcanzado. Aguarda unos minutos.' }
});

// Límite para autenticación: máximo 30 intentos en 5 min por IP
const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de acceso. Por favor intenta más tarde.' }
});

// ============================================================================
// 3. PARSERS DE CUERPO (LIMITACIÓN ESTRICTA DE PAYLOADS CONTRA DOS)
// ============================================================================
// Límite de 1MB para endpoints comunes; carga de perfiles/portadas hasta 4MB; /api/upload usa 12MB.
app.use((req, res, next) => {
  if (req.path === '/api/upload') return next();
  const limit = (req.path === '/api/seller/register' || req.path === '/api/seller/profile') ? '4mb' : '1mb';
  return express.json({ limit })(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
registerMcpRoutes(app, db, apiLimiter);

// Helper: Sanitizar texto para mitigar inyecciones XSS
function sanitizeInput(str, maxLen = 300) {
  if (typeof str !== 'string') return '';
  return str
    .slice(0, maxLen)
    .replace(/[<>]/g, '')
    .trim();
}

function sanitizeCoverList(coversInput, fallbackCover = 'assets/images/hero_breakfast.webp') {
  const safeFallback = sanitizeImageUrl(fallbackCover, 'assets/images/hero_breakfast.webp');
  if (!Array.isArray(coversInput)) return [safeFallback];
  const seen = new Set();
  const list = [];
  for (const raw of coversInput) {
    if (typeof raw !== 'string') continue;
    const clean = sanitizeImageUrl(raw, '');
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    list.push(clean);
    if (list.length >= 6) break;
  }
  return list.length > 0 ? list : [safeFallback];
}

function sanitizeProductExtras(extrasInput) {
  if (!Array.isArray(extrasInput)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of extrasInput) {
    if (!item || typeof item !== 'object') continue;
    const name = sanitizeInput(String(item.name || ''), 60);
    const price = Number(item.price);
    if (!name || !Number.isFinite(price) || price < 0 || price > 500000) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ name, price: Math.round(price) });
    if (clean.length >= 10) break;
  }
  return clean;
}

function sanitizeScheduleSlots(rawSlots) {
  if (rawSlots === undefined || rawSlots === null) {
    return { valid: true, slots: [] };
  }
  if (!Array.isArray(rawSlots) || rawSlots.length > 2) {
    return { valid: false, error: 'Podés configurar 1 turno corrido o 2 turnos (horario cortado).' };
  }
  const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const parsed = [];
  for (const slot of rawSlots) {
    if (!slot || typeof slot !== 'object') {
      return { valid: false, error: 'Formato de turno horario no válido.' };
    }
    const open = String(slot.open || '').trim();
    const close = String(slot.close || '').trim();
    const mOpen = timeRe.exec(open);
    const mClose = timeRe.exec(close);
    if (!mOpen || !mClose) {
      return { valid: false, error: 'Ingresá horas válidas en formato HH:MM para tus turnos.' };
    }
    const openMin = parseInt(mOpen[1], 10) * 60 + parseInt(mOpen[2], 10);
    const closeMin = parseInt(mClose[1], 10) * 60 + parseInt(mClose[2], 10);
    if (openMin >= closeMin) {
      return { valid: false, error: 'La hora de cierre de cada turno debe ser posterior a la de apertura.' };
    }
    parsed.push({ open, close, openMin, closeMin });
  }
  parsed.sort((a, b) => a.openMin - b.openMin);
  if (parsed.length === 2 && parsed[1].openMin <= parsed[0].closeMin) {
    return { valid: false, error: 'El turno tarde debe comenzar después de que cierre el turno mañana.' };
  }
  return {
    valid: true,
    slots: parsed.map(s => ({ open: s.open, close: s.close }))
  };
}

function formatScheduleText(slots, daysLabel = '') {
  if (!Array.isArray(slots) || slots.length === 0) return '';
  const ranges = slots.map(s => `${s.open}–${s.close}`).join(' y ');
  const prefix = daysLabel ? `${daysLabel} · ` : '';
  return `${prefix}${ranges} hs`;
}

function sanitizeImageUrl(value, fallback) {
  if (typeof value !== 'string' || value.length > 1_400_000) return fallback;
  const trimmed = value.trim();
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/?assets\/images\/[a-zA-Z0-9._-]+\.(?:webp|jpg|jpeg|png|svg)$/i.test(trimmed)) {
    return trimmed.replace(/^\//, '');
  }

  try {
    const url = new URL(trimmed);
    const allowedHosts = ['images.unsplash.com', 'res.cloudinary.com', 'lh3.googleusercontent.com'];
    if (url.protocol !== 'https:' || url.username || url.password ||
        !allowedHosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
      return fallback;
    }
    return url.href;
  } catch {
    return fallback;
  }
}

// Helper: Slugify para IDs de negocios
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

// Helper: Generar JWT firmado criptográficamente para vendedores
function generateSellerToken(seller, businessId) {
  return jwt.sign(
    {
      sellerId: seller.id,
      googleId: seller.googleId,
      email: seller.email,
      businessId: businessId || seller.businessId || null
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

// Middleware: Autenticación y Autorización de Vendedor
function verifySellerAuth(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Acceso no autorizado. Inicia sesión como vendedor.' });
    }

    const decoded = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET, { algorithms: ['HS256'] });
    const seller = db.getSellerById(decoded.sellerId);
    if (!seller) {
      return res.status(401).json({ error: 'La cuenta de vendedor asociada a esta sesión ya no existe.' });
    }

    req.seller = {
      sellerId: seller.id,
      googleId: seller.googleId,
      email: seller.email,
      businessId: seller.businessId || null
    };
    return next();
  } catch (err) {
    return res.status(403).json({ error: 'Sesión no válida o expirada. Por favor vuelve a ingresar.' });
  }
}

async function verifyGoogleCredential(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('Google Identity no está configurado en el servidor.');
  if (typeof credential !== 'string' || credential.length > 10_000) return null;

  let response;
  try {
    response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      signal: AbortSignal.timeout(5000)
    });
  } catch (err) {
    err.code = 'GOOGLE_AUTH_UNAVAILABLE';
    throw err;
  }
  if (!response.ok) return null;

  const payload = await response.json();
  const validIssuers = ['accounts.google.com', 'https://accounts.google.com'];
  if (payload.aud !== clientId || !validIssuers.includes(payload.iss) ||
      payload.email_verified !== 'true' || !payload.sub || !payload.email ||
      Number(payload.exp) <= Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
}

// ============================================================================
// RUTAS DE LA API
// ============================================================================

// 1. Configuración pública del cliente
app.get('/api/config', (req, res) => {
  const promoSettings = db.getPromoSettings();
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    demoLoginEnabled: process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_LOGIN === 'true',
    paymentDetails: {
      mercadoPagoAlias: process.env.MERCADOPAGO_ALIAS || '',
      mercadoPagoCvu: process.env.MERCADOPAGO_CVU || '',
      mercadoPagoAccountHolder: process.env.MERCADOPAGO_ACCOUNT_HOLDER || ''
    },
    promoProgram: {
      enabled: promoSettings.enabled,
      maxPromoBusinesses: promoSettings.maxPromoBusinesses,
      usedSlots: db.getPromoBusinessesCount(),
      remainingSlots: db.getRemainingPromoSlots(),
      promoDurationDays: promoSettings.promoDurationDays,
      standardServiceFeeRate: promoSettings.standardServiceFeeRate
    },
    visits: db.getVisitStats()
  });
});

// 1-B. Contador de Visitas en Tiempo Real
app.get('/api/visits', (req, res) => {
  try {
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : null;
    res.json({
      success: true,
      ...db.getVisitStats(businessId)
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener contador de visitas.' });
  }
});

app.post('/api/visits', async (req, res) => {
  try {
    const isNewVisitor = Boolean(req.body && req.body.isNewVisitor);
    const businessId = req.body && typeof req.body.businessId === 'string'
      ? req.body.businessId.trim()
      : null;
    const stats = db.recordVisit({ isNewVisitor, businessId });
    await db.flush();
    res.json({
      success: true,
      ...stats
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al registrar visita.' });
  }
});

// 2. Autenticación con Google (GIS) para Vendedores
app.post('/api/auth/google', authLimiter, async (req, res) => {
  try {
    const { credential, isDemo, demoUser } = req.body;

    let googleData = null;

    if (isDemo && process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'El acceso demo no está disponible en producción.' });
    }

    if (isDemo && demoUser &&
        process.env.NODE_ENV !== 'production' &&
        process.env.ENABLE_DEMO_LOGIN === 'true') {
      googleData = {
        sub: sanitizeInput(demoUser.id || 'demo_google_12345', 60),
        email: sanitizeInput(demoUser.email || 'vendedor.demo@godmarket.com', 100),
        name: sanitizeInput(demoUser.name || 'Pastelero Profesional Demo', 100),
        picture: demoUser.picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
      };
    } else if (credential) {
      const payload = await verifyGoogleCredential(credential);
      if (!payload) {
        return res.status(400).json({ error: 'Token de Google inválido o malformado.' });
      }

      googleData = {
        sub: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        picture: payload.picture || ''
      };
    } else {
      return res.status(400).json({ error: 'No se envió credencial de autenticación.' });
    }

    let seller = db.getSellerByGoogleId(googleData.sub) || db.getSellerByEmail(googleData.email);

    if (!seller) {
      seller = db.saveSeller({
        id: 'seller_' + Date.now(),
        googleId: googleData.sub,
        email: googleData.email,
        name: googleData.name,
        picture: googleData.picture,
        hasCompletedProfile: false,
        businessId: null
      });
      await db.flush();

      const token = generateSellerToken(seller, null);

      return res.json({
        success: true,
        token,
        isNewSeller: true,
        seller,
        business: null,
        message: 'Bienvenido. Por favor completa los datos de tu pastelería/negocio.'
      });
    }

    if (!seller.hasCompletedProfile || !seller.businessId) {
      const token = generateSellerToken(seller, null);
      return res.json({
        success: true,
        token,
        isNewSeller: true,
        seller,
        business: null,
        message: 'Perfil de vendedor pendiente de completar.'
      });
    }

    const rawBusiness = db.getBusinessById(seller.businessId);
    const business = rawBusiness ? db.enrichBusinessWithPromo(rawBusiness) : null;
    const token = generateSellerToken(seller, business ? business.id : seller.businessId);

    return res.json({
      success: true,
      token,
      isNewSeller: false,
      seller,
      business,
      message: `¡Bienvenido de nuevo, ${seller.name}!`
    });

  } catch (err) {
    console.error('Error en /api/auth/google:', err);
    const status = err.code === 'GOOGLE_AUTH_UNAVAILABLE' ||
      err.name === 'TimeoutError' || String(err.message || '').includes('no está configurado') ? 503 : 500;
    res.status(status).json({ error: status === 503 ? 'El servicio de autenticación no está disponible temporalmente.' : 'Error procesando autenticación con Google.' });
  }
});

// 3. Registro y Onboarding de Vendedor
app.post('/api/seller/register', verifySellerAuth, async (req, res) => {
  try {
    const {
      businessName,
      tagline,
      neighborhood,
      address,
      phone,
      schedule,
      scheduleMode,
      scheduleDays,
      scheduleSlots,
      deliveryTime,
      deliveryFee,
      freeShippingFrom,
      acceptsScheduledOrders,
      minLeadTimeHours,
      orderCutoffHour,
      dailyOrderLimit,
      avatar,
      cover,
      covers,
      description,
      transferAlias,
      transferAccountHolder
    } = req.body;

    const seller = db.getSellerById(req.seller.sellerId);
    if (!seller) {
      return res.status(401).json({ error: 'La cuenta de vendedor asociada a esta sesión ya no existe.' });
    }
    if (seller.hasCompletedProfile || seller.businessId) {
      return res.status(409).json({ error: 'Esta cuenta ya tiene un negocio registrado.' });
    }

    if (typeof businessName !== 'string' || businessName.trim().length < 2) {
      return res.status(400).json({ error: 'El nombre del negocio es obligatorio.' });
    }
    if (typeof phone !== 'string' || phone.trim().length < 6) {
      return res.status(400).json({ error: 'El número de WhatsApp es obligatorio para recibir pedidos.' });
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 8 || cleanPhone.length > 20) {
      return res.status(400).json({ error: 'El número de WhatsApp debe contener entre 8 y 20 dígitos.' });
    }

    const slotsResult = sanitizeScheduleSlots(scheduleSlots);
    if (!slotsResult.valid) {
      return res.status(400).json({ error: slotsResult.error });
    }
    const cleanScheduleDays = sanitizeInput(scheduleDays || '', 40);
    const derivedSchedule = slotsResult.slots.length > 0
      ? formatScheduleText(slotsResult.slots, cleanScheduleDays)
      : '';
    const effectiveScheduleInput = (typeof schedule === 'string' && schedule.trim()) ? schedule : derivedSchedule;

    if (!effectiveScheduleInput ||
        typeof deliveryTime !== 'string' || !deliveryTime.trim() ||
        deliveryFee === undefined || deliveryFee === null || String(deliveryFee).trim() === '') {
      return res.status(400).json({ error: 'Completá el horario, la demora estimada y el costo base de envío.' });
    }

    const parsedDeliveryFee = Number(deliveryFee);
    const parsedFreeShippingFrom = freeShippingFrom === undefined || freeShippingFrom === null || String(freeShippingFrom).trim() === ''
      ? 45000
      : Number(freeShippingFrom);
    const parsedMinLeadTimeHours = minLeadTimeHours === undefined || minLeadTimeHours === null || String(minLeadTimeHours).trim() === ''
      ? 0
      : Number(minLeadTimeHours);
    const parsedOrderCutoffHour = orderCutoffHour === undefined || orderCutoffHour === null || String(orderCutoffHour).trim() === ''
      ? null
      : Number(orderCutoffHour);
    const parsedDailyOrderLimit = dailyOrderLimit === undefined || dailyOrderLimit === null || String(dailyOrderLimit).trim() === ''
      ? 0
      : Number(dailyOrderLimit);
    const lat = req.body.lat === undefined ? -34.42157 : Number(req.body.lat);
    const lng = req.body.lng === undefined ? -58.73665 : Number(req.body.lng);
    const deliveryRadiusKm = req.body.deliveryRadiusKm === undefined ? 5 : Number(req.body.deliveryRadiusKm);
    if (!Number.isFinite(parsedDeliveryFee) || parsedDeliveryFee < 0 ||
        !Number.isFinite(parsedFreeShippingFrom) || parsedFreeShippingFrom < 0 || parsedFreeShippingFrom > 10_000_000 ||
        !Number.isFinite(parsedMinLeadTimeHours) || parsedMinLeadTimeHours < 0 || parsedMinLeadTimeHours > 168 ||
        (parsedOrderCutoffHour !== null && (!Number.isInteger(parsedOrderCutoffHour) || parsedOrderCutoffHour < 0 || parsedOrderCutoffHour > 23)) ||
        !Number.isFinite(parsedDailyOrderLimit) || parsedDailyOrderLimit < 0 || parsedDailyOrderLimit > 500 ||
        !Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lng) || lng < -180 || lng > 180 ||
        !Number.isFinite(deliveryRadiusKm) || deliveryRadiusKm < 1 || deliveryRadiusKm > 15) {
      return res.status(400).json({ error: 'El costo, la ubicación o el radio de entrega no son válidos.' });
    }

    const sellerId = seller.id;

    let baseSlug = slugify(businessName) || 'local';
    let businessId = baseSlug;
    let counter = 1;
    while (db.getBusinessById(businessId) && (!seller || seller.businessId !== businessId)) {
      businessId = `${baseSlug}-${counter++}`;
    }

    const cleanBizName = sanitizeInput(businessName, 80);
    if (cleanBizName.length < 2) {
      return res.status(400).json({ error: 'El nombre del negocio debe tener al menos 2 caracteres válidos.' });
    }
    const cleanTagline = sanitizeInput(tagline || 'Pastelería & Cafetería Artesanal', 120);
    const cleanNeighborhood = sanitizeInput(neighborhood || 'Garín', 80);
    const cleanAddress = sanitizeInput(address || 'Garín', 120);
    const cleanSchedule = sanitizeInput(effectiveScheduleInput, 90);
    const cleanScheduleMode = scheduleMode === 'split' || slotsResult.slots.length === 2 ? 'split' : 'continuous';
    const cleanDesc = sanitizeInput(description || 'Elaboración artesanal con los mejores ingredientes.', 500);
    const cleanDeliveryTime = sanitizeInput(deliveryTime, 40);
    if (!cleanSchedule || !cleanDeliveryTime) {
      return res.status(400).json({ error: 'El horario y la demora estimada deben contener texto válido.' });
    }

    const promoSettings = db.getPromoSettings();
    const remainingPromoSlots = db.getRemainingPromoSlots();
    const grantFoundingPromo = Boolean(promoSettings.enabled && remainingPromoSlots > 0);
    const promoSlotNumber = grantFoundingPromo ? (db.getPromoBusinessesCount() + 1) : null;

    const businessData = {
      id: businessId,
      sellerId: sellerId,
      name: cleanBizName,
      tagline: cleanTagline,
      neighborhood: cleanNeighborhood,
      rating: 0,
      reviews: 0,
      deliveryTime: cleanDeliveryTime,
      deliveryFee: parsedDeliveryFee,
      freeShippingFrom: parsedFreeShippingFrom,
      acceptsScheduledOrders: acceptsScheduledOrders !== false,
      minLeadTimeHours: parsedMinLeadTimeHours,
      orderCutoffHour: parsedOrderCutoffHour,
      dailyOrderLimit: Math.floor(parsedDailyOrderLimit),
      shippingType: 'Coordinado por el local',
      shippingNote: 'El local coordina la entrega.',
      distance: '1.0 km',
      isOpen: true,
      schedule: cleanSchedule,
      scheduleMode: cleanScheduleMode,
      scheduleDays: cleanScheduleDays,
      scheduleSlots: slotsResult.slots,
      avatar: ['🍰', '☕', '🥐', '🥑', '🎁', '🍪'].includes(avatar) ? avatar : '🍰',
      badge: grantFoundingPromo ? '🎁 Precio de Local · 0% Servicio' : '✨ Nuevo en GOD MARKET',
      cover: sanitizeCoverList(covers, cover || seller.picture)[0],
      covers: sanitizeCoverList(covers, cover || seller.picture),
      phone: cleanPhone,
      transferAlias: sanitizeInput(transferAlias, 100),
      transferAccountHolder: sanitizeInput(transferAccountHolder, 100),
      address: cleanAddress,
      lat,
      lng,
      deliveryRadiusKm,
      verified: true,
      description: cleanDesc,
      createdAt: new Date().toISOString(),
      promoEligible: grantFoundingPromo,
      promoGrantedEver: grantFoundingPromo,
      promoDurationDays: Number(promoSettings.promoDurationDays) || 30,
      promoStartedAt: null,
      promoExpiresAt: null,
      promoSlotNumber
    };

    const savedBusiness = db.enrichBusinessWithPromo(db.saveBusiness(businessData));

    const updatedSeller = db.saveSeller({
      id: sellerId,
      googleId: seller.googleId,
      email: seller.email,
      name: seller.name,
      picture: seller.picture,
      hasCompletedProfile: true,
      businessId: savedBusiness.id
    });
    await db.flush();

    const token = generateSellerToken(updatedSeller, savedBusiness.id);

    return res.json({
      success: true,
      token,
      seller: updatedSeller,
      business: savedBusiness,
      message: '¡Perfil de negocio creado con éxito! Ya puedes publicar productos y recibir pedidos.'
    });

  } catch (err) {
    console.error('Error en /api/seller/register:', err);
    res.status(500).json({ error: 'Error al registrar perfil de vendedor.' });
  }
});

// 4. Obtener información del vendedor autenticado
app.get('/api/seller/me', verifySellerAuth, (req, res) => {
  try {
    const sellerId = req.seller.sellerId;
    const seller = db.getSellerById(sellerId);

    if (!seller) {
      return res.status(404).json({ error: 'Vendedor no encontrado.' });
    }

    const rawBusiness = seller.businessId ? db.getBusinessById(seller.businessId) : null;
    const business = rawBusiness ? db.enrichBusinessWithPromo(rawBusiness) : null;
    const products = seller.businessId ? db.getProductsByBusiness(seller.businessId) : [];
    const orders = seller.businessId ? db.getOrdersByBusiness(seller.businessId) : [];

    res.json({
      seller,
      business,
      productsCount: products.length,
      ordersCount: orders.length
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener datos del vendedor.' });
  }
});

// 5. Actualizar perfil del negocio (Solo por el vendedor propietario)
app.put('/api/seller/profile', verifySellerAuth, async (req, res) => {
  try {
    const { businessId, updates } = req.body;
    if (!req.seller.businessId) {
      return res.status(403).json({ error: 'Completa el registro del negocio antes de actualizar el perfil.' });
    }
    if (businessId && businessId !== req.seller.businessId) {
      return res.status(403).json({ error: 'Acceso denegado: no tienes permiso para modificar este negocio.' });
    }
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return res.status(400).json({ error: 'Los datos de actualización no son válidos.' });
    }

    const existing = db.getBusinessById(req.seller.businessId);
    if (!existing) {
      return res.status(404).json({ error: 'Negocio no encontrado.' });
    }

    const allowedFields = new Set([
      'name', 'tagline', 'neighborhood', 'address', 'phone', 'schedule', 'scheduleMode',
      'scheduleDays', 'scheduleSlots', 'deliveryTime',
      'deliveryFee', 'freeShippingFrom', 'isOpen', 'acceptsScheduledOrders', 'minLeadTimeHours',
      'orderCutoffHour', 'dailyOrderLimit',
      'avatar', 'cover', 'covers', 'lat', 'lng', 'deliveryRadiusKm', 'description',
      'transferAlias', 'transferAccountHolder'
    ]);
    const cleanUpdates = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.has(key)) cleanUpdates[key] = value;
    }
    for (const field of ['isOpen', 'acceptsScheduledOrders']) {
      if (cleanUpdates[field] !== undefined && typeof cleanUpdates[field] !== 'boolean') {
        return res.status(400).json({ error: `El valor de ${field} no es válido.` });
      }
    }
    for (const field of ['name', 'tagline', 'neighborhood', 'address', 'phone', 'schedule', 'scheduleMode', 'scheduleDays', 'deliveryTime', 'description', 'avatar', 'cover', 'transferAlias', 'transferAccountHolder']) {
      if (cleanUpdates[field] !== undefined && typeof cleanUpdates[field] !== 'string') {
        return res.status(400).json({ error: `El valor de ${field} no es válido.` });
      }
    }
    if (cleanUpdates.name !== undefined) {
      cleanUpdates.name = sanitizeInput(cleanUpdates.name, 80);
      if (cleanUpdates.name.length < 2) {
        return res.status(400).json({ error: 'El nombre del negocio debe tener al menos 2 caracteres.' });
      }
    }
    if (cleanUpdates.tagline !== undefined) cleanUpdates.tagline = sanitizeInput(cleanUpdates.tagline, 120);
    if (cleanUpdates.neighborhood !== undefined) cleanUpdates.neighborhood = sanitizeInput(cleanUpdates.neighborhood, 80);
    if (cleanUpdates.address !== undefined) cleanUpdates.address = sanitizeInput(cleanUpdates.address, 120);
    if (cleanUpdates.phone !== undefined) {
      cleanUpdates.phone = cleanUpdates.phone.replace(/\D/g, '').slice(0, 20);
      if (cleanUpdates.phone.length < 8) {
        return res.status(400).json({ error: 'El número de WhatsApp debe contener al menos 8 dígitos.' });
      }
    }
    if (cleanUpdates.schedule !== undefined) cleanUpdates.schedule = sanitizeInput(cleanUpdates.schedule, 90);
    if (cleanUpdates.scheduleDays !== undefined) cleanUpdates.scheduleDays = sanitizeInput(cleanUpdates.scheduleDays, 40);
    if (cleanUpdates.scheduleMode !== undefined) {
      cleanUpdates.scheduleMode = cleanUpdates.scheduleMode === 'split' ? 'split' : 'continuous';
    }
    if (cleanUpdates.scheduleSlots !== undefined) {
      const slotsResult = sanitizeScheduleSlots(cleanUpdates.scheduleSlots);
      if (!slotsResult.valid) {
        return res.status(400).json({ error: slotsResult.error });
      }
      cleanUpdates.scheduleSlots = slotsResult.slots;
      if (cleanUpdates.scheduleMode === undefined) {
        cleanUpdates.scheduleMode = slotsResult.slots.length === 2 ? 'split' : 'continuous';
      }
      if (!cleanUpdates.schedule && slotsResult.slots.length > 0) {
        const daysLbl = cleanUpdates.scheduleDays !== undefined ? cleanUpdates.scheduleDays : (existing.scheduleDays || '');
        cleanUpdates.schedule = sanitizeInput(formatScheduleText(slotsResult.slots, daysLbl), 90);
      }
    }
    if (cleanUpdates.deliveryTime !== undefined) cleanUpdates.deliveryTime = sanitizeInput(cleanUpdates.deliveryTime, 40);
    if (cleanUpdates.description !== undefined) cleanUpdates.description = sanitizeInput(cleanUpdates.description, 500);
    if (cleanUpdates.transferAlias !== undefined) cleanUpdates.transferAlias = sanitizeInput(cleanUpdates.transferAlias, 100);
    if (cleanUpdates.transferAccountHolder !== undefined) cleanUpdates.transferAccountHolder = sanitizeInput(cleanUpdates.transferAccountHolder, 100);
    if (cleanUpdates.avatar !== undefined) {
      cleanUpdates.avatar = ['🍰', '☕', '🥐', '🥑', '🎁', '🍪'].includes(cleanUpdates.avatar) ? cleanUpdates.avatar : existing.avatar;
    }
    if (cleanUpdates.cover !== undefined) {
      cleanUpdates.cover = sanitizeImageUrl(cleanUpdates.cover, existing.cover);
    }
    if (cleanUpdates.covers !== undefined) {
      if (!Array.isArray(cleanUpdates.covers)) {
        return res.status(400).json({ error: 'La galería de portadas no es válida.' });
      }
      cleanUpdates.covers = sanitizeCoverList(cleanUpdates.covers, cleanUpdates.cover || existing.cover);
      cleanUpdates.cover = cleanUpdates.covers[0];
    }
    if (cleanUpdates.orderCutoffHour !== undefined) {
      if (cleanUpdates.orderCutoffHour === null || String(cleanUpdates.orderCutoffHour).trim() === '') {
        cleanUpdates.orderCutoffHour = null;
      } else {
        const cutoff = Number(cleanUpdates.orderCutoffHour);
        if (!Number.isInteger(cutoff) || cutoff < 0 || cutoff > 23) {
          return res.status(400).json({ error: 'El horario de corte debe ser una hora válida entre 0 y 23.' });
        }
        cleanUpdates.orderCutoffHour = cutoff;
      }
    }
    for (const field of ['deliveryFee', 'freeShippingFrom', 'minLeadTimeHours', 'dailyOrderLimit', 'lat', 'lng', 'deliveryRadiusKm']) {
      if (cleanUpdates[field] !== undefined) {
        const numericValue = Number(cleanUpdates[field]);
        if (!Number.isFinite(numericValue)) {
          return res.status(400).json({ error: `El valor de ${field} no es válido.` });
        }
        cleanUpdates[field] = numericValue;
      }
    }
    if (cleanUpdates.dailyOrderLimit !== undefined) {
      if (cleanUpdates.dailyOrderLimit < 0 || cleanUpdates.dailyOrderLimit > 500) {
        return res.status(400).json({ error: 'El cupo diario debe estar entre 0 y 500.' });
      }
      cleanUpdates.dailyOrderLimit = Math.floor(cleanUpdates.dailyOrderLimit);
    }
    if (cleanUpdates.lat !== undefined && (cleanUpdates.lat < -90 || cleanUpdates.lat > 90)) {
      return res.status(400).json({ error: 'La latitud no es válida.' });
    }
    if (cleanUpdates.lng !== undefined && (cleanUpdates.lng < -180 || cleanUpdates.lng > 180)) {
      return res.status(400).json({ error: 'La longitud no es válida.' });
    }
    if (cleanUpdates.deliveryRadiusKm !== undefined && (cleanUpdates.deliveryRadiusKm < 1 || cleanUpdates.deliveryRadiusKm > 15)) {
      return res.status(400).json({ error: 'El radio de entrega debe estar entre 1 y 15 km.' });
    }
    if (cleanUpdates.deliveryFee !== undefined && cleanUpdates.deliveryFee < 0) {
      return res.status(400).json({ error: 'El costo de envío no puede ser negativo.' });
    }
    if (cleanUpdates.freeShippingFrom !== undefined && (cleanUpdates.freeShippingFrom < 0 || cleanUpdates.freeShippingFrom > 10_000_000)) {
      return res.status(400).json({ error: 'El monto de envío bonificado no es válido.' });
    }
    if (cleanUpdates.minLeadTimeHours !== undefined && (cleanUpdates.minLeadTimeHours < 0 || cleanUpdates.minLeadTimeHours > 168)) {
      return res.status(400).json({ error: 'La anticipación mínima no es válida.' });
    }

    const updated = db.saveBusiness({
      ...existing,
      ...cleanUpdates,
      id: req.seller.businessId,
      sellerId: req.seller.sellerId
    });
    await db.flush();

    res.json({ success: true, business: db.enrichBusinessWithPromo(updated) });
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar negocio.' });
  }
});

// 6. Productos del Vendedor (CRUD aislado y verificado)
app.get('/api/seller/products', verifySellerAuth, (req, res) => {
  try {
    const targetBusinessId = req.seller.businessId;
    if (!targetBusinessId) {
      return res.status(403).json({ error: 'Completa el registro del negocio para acceder a sus productos.' });
    }
    if (req.query.businessId && req.query.businessId !== targetBusinessId) {
      return res.status(403).json({ error: 'Acceso denegado: no tienes permiso para ver productos de otro comercio.' });
    }
    const products = db.getProductsByBusiness(targetBusinessId);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener productos del vendedor.' });
  }
});

app.post('/api/seller/products', verifySellerAuth, async (req, res) => {
  try {
    const businessId = req.seller.businessId;
    const {
      name,
      category,
      categoryName,
      price,
      tag,
      portion,
      description,
      image,
      options,
      extras,
      dietaryTags,
      allowGiftCard,
      isAvailable
    } = req.body;

    const numericPrice = Number(price);
    if (!businessId || typeof name !== 'string' || name.trim().length < 3 ||
        !Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 99_999_999.99) {
      return res.status(400).json({ error: 'Nombre, precio y negocio son obligatorios.' });
    }

    const business = db.getBusinessById(businessId);
    if (!business) {
      return res.status(404).json({ error: 'Negocio no registrado.' });
    }
    const cleanProductName = sanitizeInput(name, 100);
    if (cleanProductName.length < 3) {
      return res.status(400).json({ error: 'El nombre del producto debe tener al menos 3 caracteres válidos.' });
    }

    const cleanOptions = Array.isArray(options)
      ? options.map(opt => sanitizeInput(String(opt || ''), 50)).filter(Boolean).slice(0, 10)
      : [];
    const cleanDietaryTags = Array.isArray(dietaryTags)
      ? dietaryTags.map(t => sanitizeInput(String(t || ''), 30)).filter(Boolean).slice(0, 6)
      : [];
    const cleanExtras = sanitizeProductExtras(extras);

    const newProduct = db.addProduct({
      businessId,
      businessName: business.name,
      businessNeighborhood: business.neighborhood,
      businessAvatar: business.avatar,
      name: cleanProductName,
      category: ['desayunos', 'meriendas', 'brunch', 'boxes'].includes(category) ? category : 'desayunos',
      categoryName: sanitizeInput(categoryName || 'Desayunos & Meriendas', 60),
      price: numericPrice,
      tag: sanitizeInput(tag || '✨ Nuevo en GOD MARKET', 50),
      portion: sanitizeInput(portion || 'Para 1 o 2 personas', 50),
      description: sanitizeInput(description || '', 500),
      image: sanitizeImageUrl(image, 'assets/images/hero_breakfast.webp'),
      options: cleanOptions,
      extras: cleanExtras,
      dietaryTags: cleanDietaryTags,
      allowGiftCard: allowGiftCard !== false,
      isAvailable: isAvailable !== false
    });

    // Activar el contador de 30 días (0% cargo de servicio) recién al publicar el primer producto con foto
    const promoActivation = db.activateBusinessPromoTimerIfNeeded(businessId);
    const enrichedBusiness = promoActivation.business || db.enrichBusinessWithPromo(business);
    await db.flush();

    res.json({
      success: true,
      product: {
        ...newProduct,
        isPromoActive: Boolean(enrichedBusiness && enrichedBusiness.isPromoActive),
        serviceFeeRate: enrichedBusiness ? enrichedBusiness.serviceFeeRate : 0.20
      },
      promoActivatedNow: promoActivation.activated,
      business: enrichedBusiness
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al crear producto.' });
  }
});

app.put('/api/seller/products/:id', verifySellerAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.getProductById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Producto no encontrado.' });
    }

    if (!req.seller.businessId || existing.businessId !== req.seller.businessId) {
      return res.status(403).json({ error: 'Acceso denegado: no tienes permiso para modificar un producto de otro comercio.' });
    }

    const updates = {};
    for (const key of ['name', 'description', 'price', 'tag', 'portion', 'image', 'category', 'categoryName', 'isAvailable', 'options', 'extras', 'dietaryTags', 'allowGiftCard']) {
      if (Object.hasOwn(req.body, key)) updates[key] = req.body[key];
    }
    if (updates.extras !== undefined) {
      updates.extras = sanitizeProductExtras(updates.extras);
    }
    if (updates.isAvailable !== undefined && typeof updates.isAvailable !== 'boolean') {
      return res.status(400).json({ error: 'El estado de disponibilidad no es válido.' });
    }
    if (updates.allowGiftCard !== undefined && typeof updates.allowGiftCard !== 'boolean') {
      return res.status(400).json({ error: 'La configuración de tarjeta no es válida.' });
    }
    if (updates.options !== undefined) {
      updates.options = Array.isArray(updates.options)
        ? updates.options.map(opt => sanitizeInput(String(opt || ''), 50)).filter(Boolean).slice(0, 10)
        : [];
    }
    if (updates.dietaryTags !== undefined) {
      updates.dietaryTags = Array.isArray(updates.dietaryTags)
        ? updates.dietaryTags.map(t => sanitizeInput(String(t || ''), 30)).filter(Boolean).slice(0, 6)
        : [];
    }
    if (updates.name !== undefined) {
      if (typeof updates.name !== 'string' || updates.name.trim().length < 3) {
        return res.status(400).json({ error: 'El nombre del producto debe tener al menos 3 caracteres.' });
      }
      updates.name = sanitizeInput(updates.name, 100);
      if (updates.name.length < 3) {
        return res.status(400).json({ error: 'El nombre del producto debe tener al menos 3 caracteres válidos.' });
      }
    }
    if (updates.description !== undefined) updates.description = sanitizeInput(updates.description, 500);
    if (updates.price !== undefined) {
      updates.price = Number(updates.price);
      if (      !Number.isFinite(updates.price) || updates.price <= 0 || updates.price > 99_999_999.99) {
        return res.status(400).json({ error: 'El precio no es válido.' });
      }
    }
    if (updates.tag !== undefined) updates.tag = sanitizeInput(updates.tag, 50);
    if (updates.portion !== undefined) updates.portion = sanitizeInput(updates.portion, 50);
    if (updates.category !== undefined) {
      updates.category = ['desayunos', 'meriendas', 'brunch', 'boxes'].includes(updates.category) ? updates.category : existing.category;
    }
    if (updates.categoryName !== undefined) updates.categoryName = sanitizeInput(updates.categoryName, 60);
    if (updates.image !== undefined) {
      updates.image = sanitizeImageUrl(updates.image, existing.image);
    }

    const updated = db.updateProduct(id, updates);
    await db.flush();
    res.json({ success: true, product: updated });
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar producto.' });
  }
});

app.delete('/api/seller/products/:id', verifySellerAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.getProductById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Producto no encontrado.' });
    }

    if (!req.seller.businessId || existing.businessId !== req.seller.businessId) {
      return res.status(403).json({ error: 'Acceso denegado: no tienes permiso para eliminar un producto de otro comercio.' });
    }

    const ok = db.deleteProduct(id);
    if (!ok) {
      return res.status(409).json({ error: 'El producto ya no está disponible para eliminar.' });
    }
    await db.flush();
    res.json({ success: true, message: 'Producto eliminado con éxito.' });
  } catch (err) {
    res.status(500).json({ error: 'Error al eliminar producto.' });
  }
});

// 7. Pedidos del Vendedor (Aislados por negocio)
app.get('/api/seller/orders', verifySellerAuth, (req, res) => {
  try {
    const targetBusinessId = req.seller.businessId;
    if (!targetBusinessId) {
      return res.status(403).json({ error: 'Completa el registro del negocio para acceder a sus pedidos.' });
    }

    if (req.seller.businessId && req.query.businessId && req.seller.businessId !== req.query.businessId) {
      return res.status(403).json({ error: 'Acceso denegado: no tienes permiso para ver pedidos de otro comercio.' });
    }

    const orders = db.getOrdersByBusiness(targetBusinessId);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener pedidos.' });
  }
});

app.patch('/api/seller/orders/:id', verifySellerAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!req.seller.businessId) {
      return res.status(403).json({ error: 'Completa el registro del negocio antes de gestionar pedidos.' });
    }
    const authorizedOrder = db.getOrdersByBusiness(req.seller.businessId).find(order => order.id === id);
    if (!authorizedOrder) {
      return res.status(403).json({ error: 'Acceso denegado: este pedido no pertenece a tu comercio.' });
    }

    const validStatuses = ['pendiente', 'en_preparacion', 'despachado', 'entregado', 'en_disputa', 'reembolsado', 'disputa_cerrada'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Estado de pedido no válido.' });
    }
    const updated = db.updateOrderStatus(id, status);
    if (!updated) {
      return res.status(404).json({ error: 'Pedido no encontrado.' });
    }
    await db.flush();
    res.json({ success: true, order: updated });
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar estado del pedido.' });
  }
});

// 8. Rutas Públicas de Marketplace para Clientes
app.get('/api/products', (req, res) => {
  try {
    const { category, businessId } = req.query;
    let products = db.getProducts().filter(product => product.isAvailable !== false);

    if (category && category !== 'todos') {
      products = products.filter(p => p.category === category);
    }
    if (businessId && businessId !== 'todos') {
      products = products.filter(p => p.businessId === businessId);
    }

    const enrichedProducts = products.map(p => {
      const biz = p.businessId ? db.getBusinessById(p.businessId) : null;
      const promoState = db.computeBusinessPromoState(biz);
      return {
        ...p,
        businessName: (biz && biz.name) || p.businessName || 'Dulce Café',
        businessNeighborhood: (biz && biz.neighborhood) || p.businessNeighborhood || 'Centro',
        businessAvatar: (biz && biz.avatar) || p.businessAvatar || '☕',
        isPromoActive: promoState.isPromoActive,
        serviceFeeRate: promoState.serviceFeeRate
      };
    });

    res.json(enrichedProducts);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener productos.' });
  }
});

app.get('/api/businesses', (req, res) => {
  try {
    const businesses = db.getBusinesses().map(b => db.enrichBusinessWithPromo(b));
    res.json(businesses);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener negocios.' });
  }
});

// 9. Registrar Pedido Realizado por Cliente (Con Rate Limiting y Sanitización)
app.post('/api/orders', orderLimiter, async (req, res) => {
  try {
    const orderData = req.body;
    const customerName = sanitizeInput(orderData && orderData.customerName, 80);
    const customerPhone = typeof (orderData && orderData.customerPhone) === 'string'
      ? orderData.customerPhone.replace(/\D/g, '').slice(0, 20)
      : '';
    if (!orderData || !Array.isArray(orderData.items) ||
        orderData.items.length === 0 || orderData.items.length > 30) {
      return res.status(400).json({ error: 'El pedido no contiene ítems.' });
    }
    if (customerName.length < 3 || customerPhone.length < 8) {
      return res.status(400).json({ error: 'El nombre y teléfono de contacto del cliente son obligatorios.' });
    }
    if (!['delivery', 'pickup'].includes(orderData.deliveryType)) {
      return res.status(400).json({ error: 'La modalidad de entrega no es válida.' });
    }
    if (orderData.deliveryType === 'delivery' &&
        (typeof orderData.address !== 'string' || !orderData.address.trim())) {
      return res.status(400).json({ error: 'La dirección de entrega es obligatoria.' });
    }
    if (!['cash', 'transfer', 'mercadopago'].includes(orderData.paymentMethod)) {
      return res.status(400).json({ error: 'La forma de pago no es válida.' });
    }
    if (orderData.paymentMethod === 'mercadopago' &&
        !(process.env.MERCADOPAGO_ALIAS && process.env.MERCADOPAGO_CVU && process.env.MERCADOPAGO_ACCOUNT_HOLDER)) {
      return res.status(400).json({ error: 'Mercado Pago no está disponible por el momento.' });
    }
    const cashAmount = orderData.cashAmount === undefined || orderData.cashAmount === ''
      ? ''
      : Number(orderData.cashAmount);
    if (cashAmount !== '' && (!Number.isFinite(cashAmount) || cashAmount < 0)) {
        return res.status(400).json({ error: 'El monto de efectivo no es válido.' });
    }

    const items = [];
    for (const item of orderData.items) {
      const productId = item && ((item.product && item.product.id) || item.id);
      const quantity = Number(item && item.quantity);
      const product = typeof productId === 'string' ? db.getProductById(productId) : null;
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 25 ||
          !Number.isFinite(Number(product.price)) || Number(product.price) < 0 ||
          product.isAvailable === false ||
          !product.businessId || !db.getBusinessById(product.businessId)) {
        return res.status(400).json({ error: 'El pedido contiene un producto o una cantidad no válida.' });
      }

      const customization = item.customization && typeof item.customization === 'object'
        ? item.customization
        : {};
      // Validar extras pagos contra la lista autoritativa del producto en el servidor (nunca confiar en precios del cliente)
      const catalogExtrasMap = new Map(
        (Array.isArray(product.extras) ? product.extras : []).map(ex => [String(ex.name || '').toLowerCase(), ex])
      );
      const validatedExtras = [];
      if (Array.isArray(customization.extras)) {
        const seenExtraNames = new Set();
        for (const reqExtra of customization.extras) {
          const reqName = sanitizeInput(String((reqExtra && reqExtra.name) || reqExtra || ''), 60);
          const key = reqName.toLowerCase();
          if (!key || seenExtraNames.has(key)) continue;
          const authoritativeExtra = catalogExtrasMap.get(key);
          if (authoritativeExtra) {
            seenExtraNames.add(key);
            validatedExtras.push({
              name: authoritativeExtra.name,
              price: Number(authoritativeExtra.price) || 0
            });
          }
        }
      }
      const extrasUnitPrice = validatedExtras.reduce((sum, ex) => sum + Number(ex.price || 0), 0);

      items.push({
        product: {
          id: product.id,
          name: product.name,
          price: Number(product.price),
          image: sanitizeImageUrl(product.image, ''),
          businessId: product.businessId,
          businessName: product.businessName,
          businessNeighborhood: product.businessNeighborhood,
          businessAvatar: product.businessAvatar
        },
        quantity,
        extrasUnitPrice,
        unitPrice: Number(product.price) + extrasUnitPrice,
        customization: {
          flavor: sanitizeInput(customization.flavor, 80),
          beverage: sanitizeInput(customization.beverage, 80),
          dedication: sanitizeInput(customization.dedication, 200),
          cardSignature: sanitizeInput(customization.cardSignature, 80),
          isAnonymous: customization.isAnonymous === true,
          candle: customization.candle === true,
          note: sanitizeInput(customization.note, 200),
          ...(validatedExtras.length > 0 ? { extras: validatedExtras } : {})
        }
      });
    }
    const deliveryType = orderData.deliveryType;
    const paymentMethod = orderData.paymentMethod;
    const itemsByBusiness = new Map();
    for (const item of items) {
      const businessId = item.product.businessId;
      if (!itemsByBusiness.has(businessId)) itemsByBusiness.set(businessId, []);
      itemsByBusiness.get(businessId).push(item);
    }
    if (paymentMethod === 'transfer') {
      const missingAlias = [...itemsByBusiness.keys()]
        .some(businessId => !String(db.getBusinessById(businessId).transferAlias || '').trim());
      if (missingAlias) {
        return res.status(400).json({
          error: 'La transferencia no está disponible: uno o más comercios del pedido aún no configuraron su alias.'
        });
      }
    }

    const orderPlans = [];
    const rawOrderId = orderData.id || orderData.orderId;
    const clientOrderId = typeof rawOrderId === 'string' && /^ORD-[A-Za-z0-9_-]{3,20}$/.test(rawOrderId)
      ? rawOrderId
      : null;
    const customerAddress = deliveryType === 'delivery'
      ? sanitizeInput([
        orderData.address,
        orderData.apartment ? `Piso/Depto: ${orderData.apartment}` : '',
        orderData.zone ? `Zona: ${orderData.zone}` : ''
      ].filter(Boolean).join(' · '), 255)
      : 'Retiro en Tienda';
    const deliveryTime = sanitizeInput(orderData.deliveryTime, 100);
    const comments = sanitizeInput(orderData.comments, 500);
    const cashAmountText = sanitizeInput(String(orderData.cashAmount || ''), 30);
    const rawGift = orderData.giftDetails && typeof orderData.giftDetails === 'object' ? orderData.giftDetails : null;
    const giftDetails = rawGift && rawGift.isGift === true ? {
      isGift: true,
      recipientName: sanitizeInput(rawGift.recipientName, 80),
      recipientPhone: typeof rawGift.recipientPhone === 'string' ? rawGift.recipientPhone.replace(/\D/g, '').slice(0, 20) : '',
      contactPreference: rawGift.contactPreference === 'notify_recipient' ? 'notify_recipient' : 'surprise_buyer',
      cardMessage: sanitizeInput(rawGift.cardMessage, 220),
      cardSignature: sanitizeInput(rawGift.cardSignature, 80),
      isAnonymous: rawGift.isAnonymous === true
    } : null;
    let bizIndex = 0;

    for (const [businessId, businessItems] of itemsByBusiness) {
      bizIndex += 1;
      const business = db.getBusinessById(businessId);
      const promoState = db.computeBusinessPromoState(business);
      const subtotal = businessItems.reduce((sum, item) => sum + (Number(item.unitPrice ?? item.product.price) * item.quantity), 0);
      const serviceFee = Math.round(subtotal * promoState.serviceFeeRate);
      const waivedServiceFee = promoState.isPromoActive
        ? Math.round(subtotal * promoState.standardServiceFeeRate)
        : 0;
      const configuredFreeShippingFrom = Number(business.freeShippingFrom);
      const freeShippingFrom = Number.isFinite(configuredFreeShippingFrom) && configuredFreeShippingFrom >= 0
        ? configuredFreeShippingFrom
        : 45000;
      const deliveryFee = Number(business.deliveryFee) >= 0 ? Number(business.deliveryFee) : 1500;
      const effectiveDeliveryFee = deliveryType === 'delivery' && subtotal < freeShippingFrom ? deliveryFee : 0;
      const merchantPayout = subtotal + effectiveDeliveryFee;
      const total = subtotal + serviceFee + effectiveDeliveryFee;
      if (!Number.isFinite(total) || total > 99_999_999.99) {
        return res.status(400).json({ error: 'El total del pedido supera el límite permitido.' });
      }

      const desiredId = clientOrderId
        ? (itemsByBusiness.size === 1 ? clientOrderId : `${clientOrderId}-${bizIndex}`)
        : undefined;
      orderPlans.push({
        ...(desiredId ? { id: desiredId } : {}),
        customerName,
        customerPhone,
        deliveryType,
        customerAddress,
        deliveryTime,
        comments,
        cashAmount: cashAmountText,
        ...(giftDetails ? { giftDetails } : {}),
        paymentMethod,
        ...(paymentMethod === 'transfer' ? {
          transferAlias: sanitizeInput(business.transferAlias, 100),
          transferAccountHolder: sanitizeInput(business.transferAccountHolder, 100)
        } : {}),
        subtotal,
        serviceFee,
        serviceFeeRate: promoState.serviceFeeRate,
        standardServiceFeeRate: promoState.standardServiceFeeRate,
        waivedServiceFee,
        isPromoOrder: promoState.isPromoActive,
        deliveryFee: effectiveDeliveryFee,
        merchantPayout,
        total,
        items: businessItems,
        businessId
      });
    }

    const existingOrders = new Map();
    if (clientOrderId) {
      const plannedIds = new Set(orderPlans.map(order => order.id));
      const existingClientOrders = db.getOrders().filter(order =>
        order.id === clientOrderId || String(order.id).startsWith(`${clientOrderId}-`)
      );
      if (existingClientOrders.some(order => !plannedIds.has(order.id))) {
        return res.status(409).json({ error: 'El identificador del pedido ya fue utilizado con otro contenido.' });
      }

      const getItemSignature = orderItems => JSON.stringify(orderItems.map(item => ({
        productId: item.product && item.product.id,
        quantity: item.quantity,
        customization: item.customization || {}
      })));
      for (const plannedOrder of orderPlans) {
        const existingOrder = db.getOrderById(plannedOrder.id);
        if (!existingOrder) continue;

        const isSameRequest =
          existingOrder.customerName === plannedOrder.customerName &&
          existingOrder.customerPhone === plannedOrder.customerPhone &&
          existingOrder.deliveryType === plannedOrder.deliveryType &&
          existingOrder.customerAddress === plannedOrder.customerAddress &&
          existingOrder.deliveryTime === plannedOrder.deliveryTime &&
          existingOrder.comments === plannedOrder.comments &&
          existingOrder.cashAmount === plannedOrder.cashAmount &&
          existingOrder.paymentMethod === plannedOrder.paymentMethod &&
          existingOrder.businessId === plannedOrder.businessId &&
          getItemSignature(existingOrder.items || []) === getItemSignature(plannedOrder.items);
        if (!isSameRequest) {
          return res.status(409).json({ error: 'El identificador del pedido ya fue utilizado con otro contenido.' });
        }
        existingOrders.set(plannedOrder.id, existingOrder);
      }
    }

    const orderGrandTotal = orderPlans.reduce(
      (sum, order) => sum + Number((existingOrders.get(order.id) || order).total),
      0
    );
    if (orderData.total !== undefined) {
      const submittedTotal = Number(orderData.total);
      if (!Number.isFinite(submittedTotal) || submittedTotal < 0) {
        return res.status(400).json({ error: 'El total enviado no es válido.' });
      }
      if (Math.abs(submittedTotal - orderGrandTotal) > 0.01) {
        return res.status(409).json({
          code: 'ORDER_TOTAL_CHANGED',
          error: 'El catálogo o las condiciones del pedido cambiaron.',
          total: orderGrandTotal
        });
      }
    }
    if (paymentMethod === 'transfer' &&
        orderPlans.some(order => order.serviceFee > 0) &&
        !(process.env.MERCADOPAGO_ALIAS && process.env.MERCADOPAGO_CVU && process.env.MERCADOPAGO_ACCOUNT_HOLDER)) {
      return res.status(400).json({
        error: 'La transferencia no está disponible hasta configurar la cuenta de GOD MARKET para el cargo de servicio.'
      });
    }
    if (paymentMethod === 'cash' && cashAmount !== '' && cashAmount < orderGrandTotal) {
      return res.status(400).json({ error: 'El efectivo indicado no alcanza para cubrir el total del pedido.' });
    }
    const newOrders = orderPlans.map(order => existingOrders.get(order.id) || db.addOrder(order));
    await db.flush();
    res.json({ success: true, order: newOrders[0], orders: newOrders });
  } catch (err) {
    console.error('Error al registrar pedido:', err);
    res.status(500).json({ error: 'Error al registrar pedido.' });
  }
});

// GET /api/orders/:id/status — Consulta pública segura del estado del pedido validando teléfono del comprador
app.get('/api/orders/:id/status', (req, res) => {
  try {
    const { id } = req.params;
    const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '').slice(0, 20) : '';
    const order = db.getOrderById(id) || db.getOrders().find(o => o.id === id || String(o.id).startsWith(`${id}-`));
    if (!order) {
      return res.status(404).json({ error: 'Pedido no encontrado.' });
    }
    const orderPhone = String(order.customerPhone || '').replace(/\D/g, '');
    if (!phone || phone !== orderPhone) {
      return res.status(403).json({ error: 'El teléfono no coincide con los datos del pedido.' });
    }
    const dispute = db.getDisputeByOrderId(order.id);
    const orderGroupId = String(order.id).replace(/-\d+$/, '');
    const relatedOrders = db.getOrders().filter(candidate => {
      const candidateId = String(candidate.id);
      return (candidateId === orderGroupId || candidateId.startsWith(`${orderGroupId}-`)) &&
        String(candidate.customerPhone || '').replace(/\D/g, '') === phone;
    });
    res.json({
      success: true,
      orderId: order.id,
      status: order.status || 'pendiente',
      reviewed: Boolean(db.getReviewByOrderId(order.id)),
      updatedAt: order.updatedAt || order.createdAt || null,
      dispute: dispute ? {
        id: dispute.id,
        status: dispute.status,
        resolution: dispute.resolution,
        resolutionNote: dispute.resolutionNote
      } : null,
      orders: relatedOrders.map(relatedOrder => {
        const relatedDispute = db.getDisputeByOrderId(relatedOrder.id);
        return {
          orderId: relatedOrder.id,
          status: relatedOrder.status || 'pendiente',
          reviewed: Boolean(db.getReviewByOrderId(relatedOrder.id)),
          updatedAt: relatedOrder.updatedAt || relatedOrder.createdAt || null,
          dispute: relatedDispute ? {
            id: relatedDispute.id,
            status: relatedDispute.status,
            resolution: relatedDispute.resolution,
            resolutionNote: relatedDispute.resolutionNote
          } : null
        };
      })
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar estado del pedido.' });
  }
});

// ============================================================================
// 10-A. RESEÑAS VERIFICADAS POST-ENTREGA
// ============================================================================

const reviewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas reseñas enviadas. Intenta más tarde.' }
});

app.get('/api/businesses/:id/reviews', (req, res) => {
  try {
    const businessId = sanitizeInput(req.params.id, 100);
    const business = db.getBusinessById(businessId);
    if (!business) {
      return res.status(404).json({ error: 'Comercio no encontrado.' });
    }
    const reviews = db.getReviewsByBusiness(businessId).slice(0, 20).map(r => ({
      id: r.id,
      customerName: r.customerName,
      rating: r.rating,
      tags: Array.isArray(r.tags) ? r.tags : [],
      comment: r.comment || '',
      createdAt: r.createdAt
    }));
    res.json({
      success: true,
      rating: Number(business.rating) || 0,
      count: Number(business.reviews) || reviews.length,
      reviews
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener reseñas.' });
  }
});

app.post('/api/orders/:id/review', reviewLimiter, async (req, res) => {
  try {
    const { id } = req.params;
    const { phone, rating, comment, tags } = req.body || {};
    const normalizedPhone = typeof phone === 'string' ? phone.replace(/\D/g, '').slice(0, 20) : '';
    const order = db.getOrderById(id) || db.getOrders().find(o => o.id === id || String(o.id).startsWith(`${id}-`));
    if (!order) {
      return res.status(404).json({ error: 'Pedido no encontrado.' });
    }
    if (!normalizedPhone || normalizedPhone !== String(order.customerPhone || '').replace(/\D/g, '')) {
      return res.status(403).json({ error: 'El teléfono no coincide con los datos del pedido.' });
    }
    if (order.status !== 'entregado') {
      return res.status(409).json({ error: 'Podés calificar el pedido una vez que figure como entregado.' });
    }
    const existing = db.getReviewByOrderId(order.id);
    if (existing) {
      return res.status(409).json({ error: 'Este pedido ya fue calificado.', review: existing });
    }
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'La calificación debe estar entre 1 y 5 estrellas.' });
    }
    const cleanComment = sanitizeInput(typeof comment === 'string' ? comment : '', 300);
    const allowedTags = new Set([
      'Llegó a horario',
      'Hermosa presentación',
      'Riquísimo',
      'Excelente atención',
      'Ideal para regalar'
    ]);
    const cleanTags = Array.isArray(tags)
      ? tags.map(t => sanitizeInput(String(t || ''), 40)).filter(t => allowedTags.has(t)).slice(0, 5)
      : [];

    const firstName = String(order.customerName || 'Cliente').trim().split(/\s+/)[0] || 'Cliente';
    const review = db.addReview({
      orderId: order.id,
      businessId: order.businessId,
      customerName: firstName,
      rating: numericRating,
      tags: cleanTags,
      comment: cleanComment
    });
    await db.flush();
    const updatedBiz = db.enrichBusinessWithPromo(db.getBusinessById(order.businessId));
    res.json({ success: true, review, business: updatedBiz });
  } catch (err) {
    console.error('Error al registrar reseña:', err);
    res.status(500).json({ error: 'Error al registrar la calificación.' });
  }
});



// ============================================================================
// 10-B. SISTEMA DE DISPUTAS Y REEMBOLSOS
// ============================================================================

// Rate limiter especifico para disputas (5 por hora por IP)
const disputeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas disputas enviadas. Intenta en una hora.' }
});

// POST /api/orders/:id/dispute — El comprador reporta que el local no respondio
app.post('/api/orders/:id/dispute', disputeLimiter, async (req, res) => {
  try {
    const { id } = req.params;
    const { customerName, customerPhone, reason, relatedOrderIds } = req.body;
    const normalizedPhone = typeof customerPhone === 'string' ? customerPhone.replace(/\D/g, '').slice(0, 20) : '';
    const getBaseOrderId = val => String(val || '').replace(/^(ORD-[^-]+)-\d+$/, '$1');
    const baseOrderId = getBaseOrderId(id);
    const orderIds = Array.isArray(relatedOrderIds)
      ? [...new Set([
        id,
        ...relatedOrderIds.filter(value =>
          typeof value === 'string' &&
          /^ORD-[A-Za-z0-9_-]{3,30}$/.test(value) &&
          getBaseOrderId(value) === baseOrderId
        )
      ])].slice(0, 30)
      : [id];
    const orders = orderIds.map(orderId => db.getOrderById(orderId));
    const order = orders[0];
    if (!order) {
      return res.status(404).json({ error: 'Pedido no encontrado.' });
    }
    if (!normalizedPhone || normalizedPhone !== String(order.customerPhone || '').replace(/\D/g, '')) {
      return res.status(403).json({ error: 'El teléfono no coincide con los datos del pedido.' });
    }
    const validReasons = ['no_response', 'wrong_order', 'quality_issue', 'cancellation_revocation', 'arrepentimiento', 'other'];
    if (!validReasons.includes(reason)) {
      return res.status(400).json({ error: 'El motivo del reclamo no es válido.' });
    }
    const safeReason = reason;
    const matchesCustomerPhone = relatedOrder =>
      relatedOrder &&
      String(relatedOrder.customerPhone || '').replace(/\D/g, '') === normalizedPhone;
    const validRelatedOrderIds = orders
      .filter(matchesCustomerPhone)
      .map(relatedOrder => relatedOrder.id);
    if (safeReason === 'no_response') {
      const eligibleOrders = orders
        .filter(matchesCustomerPhone)
        .every(relatedOrder => {
          const createdAt = Date.parse(relatedOrder.createdAt || '');
          return relatedOrder.status === 'pendiente' &&
            Number.isFinite(createdAt) &&
            Date.now() - createdAt >= 30 * 60 * 1000;
        });
      if (!eligibleOrders) {
        return res.status(409).json({
          error: 'La falta de respuesta se puede reportar cuando el pedido sigue pendiente después de 30 minutos.'
        });
      }
    }
    const disputes = [];
    for (const relatedOrder of orders) {
      if (!matchesCustomerPhone(relatedOrder)) continue;
      const existingDispute = db.getDisputeByOrderId(relatedOrder.id);
      const dispute = existingDispute || db.createDispute({
        orderId: relatedOrder.id,
        relatedOrderIds: validRelatedOrderIds,
        customerName: sanitizeInput(customerName || relatedOrder.customerName, 80),
        customerPhone: normalizedPhone,
        businessId: relatedOrder.businessId || '',
        total: relatedOrder.total || 0,
        reason: safeReason
      });
      if (!existingDispute) {
        db.updateOrderStatus(relatedOrder.id, 'en_disputa');
      }
      disputes.push(dispute);
    }
    if (disputes.length === 0) {
      return res.status(403).json({ error: 'No se pudieron validar los pedidos relacionados.' });
    }
    await db.flush();
    console.log('Disputa creada para pedido ' + id);
    res.json({ success: true, dispute: disputes[0], disputes });
  } catch (err) {
    console.error('Error al crear disputa:', err);
    res.status(500).json({ error: 'Error al procesar la disputa.' });
  }
});

// GET /api/admin/disputes — Faku ve todas las disputas
app.get('/api/admin/disputes', (req, res) => {
  try {
    const adminToken = req.headers['x-admin-token'];
    const expectedToken = process.env.ADMIN_TOKEN;
    if (!expectedToken || !adminToken || adminToken !== expectedToken) {
      return res.status(403).json({ error: 'Acceso denegado.' });
    }
    const disputes = db.getDisputes();
    res.json(disputes);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener disputas.' });
  }
});

// PATCH /api/admin/disputes/:id — Faku resuelve la disputa
app.patch('/api/admin/disputes/:id', async (req, res) => {
  try {
    const adminToken = req.headers['x-admin-token'];
    const expectedToken = process.env.ADMIN_TOKEN;
    if (!expectedToken || !adminToken || adminToken !== expectedToken) {
      return res.status(403).json({ error: 'Acceso denegado.' });
    }
    const { id } = req.params;
    const { resolution, resolutionNote } = req.body;
    const validResolutions = ['reembolso', 'rechazo', 'en_revision'];
    if (!validResolutions.includes(resolution)) {
      return res.status(400).json({ error: 'Resolucion no valida.' });
    }
    const disputes = db.getDisputes();
    const dispute = disputes.find(d => d.id === id);
    if (!dispute) {
      return res.status(404).json({ error: 'Disputa no encontrada.' });
    }
    const resolved = db.resolveDispute(id, resolution, sanitizeInput(resolutionNote, 300));
    if (resolution === 'reembolso') {
      for (const orderId of dispute.relatedOrderIds || [dispute.orderId]) {
        db.updateOrderStatus(orderId, 'reembolsado');
      }
    } else if (resolution === 'rechazo') {
      for (const orderId of dispute.relatedOrderIds || [dispute.orderId]) {
        db.updateOrderStatus(orderId, 'disputa_cerrada');
      }
    }
    await db.flush();
    res.json({ success: true, dispute: resolved });
  } catch (err) {
    console.error('Error al resolver disputa:', err);
    res.status(500).json({ error: 'Error al resolver la disputa.' });
  }
});

// ============================================================================
// 10-C. PROGRAMA COMERCIOS FUNDADORES (1ER MES 0% SERVICIO / 20% BONIFICADO)
// ============================================================================

function verifyAdminTokenHeader(req, res) {
  const adminToken = req.headers['x-admin-token'];
  const expectedToken = process.env.ADMIN_TOKEN;
  if (!expectedToken || !adminToken || adminToken !== expectedToken) {
    res.status(403).json({ error: 'Acceso denegado.' });
    return false;
  }
  return true;
}

// GET /api/admin/promo — Estado general de cupos (3 o 5 cafeterías) y contadores de 30 días
app.get('/api/admin/promo', (req, res) => {
  try {
    if (!verifyAdminTokenHeader(req, res)) return;
    const settings = db.getPromoSettings();
    const businesses = db.getBusinesses().map(b => {
      const enriched = db.enrichBusinessWithPromo(b);
      const productsCount = db.getProductsByBusiness(b.id).length;
      const orders = db.getOrdersByBusiness(b.id);
      const revenueTotal = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      return {
        ...enriched,
        productsCount,
        ordersCount: orders.length,
        revenueTotal
      };
    });

    res.json({
      settings,
      usedSlots: db.getPromoBusinessesCount(),
      remainingSlots: db.getRemainingPromoSlots(),
      businesses
    });
  } catch (err) {
    console.error('Error en GET /api/admin/promo:', err);
    res.status(500).json({ error: 'Error al obtener estado de promociones.' });
  }
});

// PATCH /api/admin/promo/settings — Configurar cantidad de cafeterías fundadoras (ej: 3 o 5) y días
app.patch('/api/admin/promo/settings', async (req, res) => {
  try {
    if (!verifyAdminTokenHeader(req, res)) return;
    const updated = db.savePromoSettings(req.body || {});
    await db.flush();
    res.json({
      success: true,
      settings: updated,
      usedSlots: db.getPromoBusinessesCount(),
      remainingSlots: db.getRemainingPromoSlots()
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al guardar configuración de promoción.' });
  }
});

// PATCH /api/admin/promo/business/:id — Activar / reiniciar 30 días / extender / finalizar promo de una cafetería
app.patch('/api/admin/promo/business/:id', async (req, res) => {
  try {
    if (!verifyAdminTokenHeader(req, res)) return;
    const { id } = req.params;
    const { action } = req.body || {};
    const validActions = ['start_30d', 'pending_first_product', 'extend_15d', 'end_promo'];
    if (!validActions.includes(action)) {
      return res.status(400).json({ error: 'Acción no válida.' });
    }
    const updated = db.adminUpdateBusinessPromo(id, action);
    if (!updated) {
      return res.status(404).json({ error: 'Comercio no encontrado.' });
    }
    await db.flush();
    res.json({ success: true, business: updated });
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar promoción del comercio.' });
  }
});

// 10. Subida Segura a Cloudinary (Con Rate Limiting y límite 12MB solo para imágenes)
app.post('/api/upload', uploadLimiter, express.json({ limit: '12mb' }), (req, res) => {
  uploadHandler(req, res);
});

// ============================================================================
// 11. FILTRADO ESTRICTO DE SEGURIDAD Y ARCHIVOS ESTÁTICOS
// ============================================================================

// A. Prohibir acceso directo a archivos confidenciales, bases de datos y scripts de backend
app.use((req, res, next) => {
  const reqPath = decodeURI(req.path).toLowerCase();

  const forbiddenPatterns = [
    /^\/data(\/|$)/i,
    /^\/scratch(\/|$)/i,
    /^\/node_modules(\/|$)/i,
    /^\/\.git(\/|$)/i,
    /\.env/i,
    /\.json$/i,     // Bloquea todos los .json excepto manifest.json
    /\.lock$/i,
    /\.(md|log|yml|yaml|bak|backup|config)$/i,
    /(server|db|seo|mcp-server|package|package-lock)\.js$/i
  ];

  if (reqPath === '/manifest.json') {
    return next();
  }

  for (const pattern of forbiddenPatterns) {
    if (pattern.test(reqPath)) {
      return res.status(403).json({ error: 'Acceso denegado: recurso protegido por directiva de seguridad.' });
    }
  }

  next();
});

// B. Servir únicamente carpetas públicas autorizadas
app.use('/css', express.static(path.join(__dirname, 'css'), { dotfiles: 'ignore', maxAge: '1d' }));
app.use('/js', express.static(path.join(__dirname, 'js'), { dotfiles: 'ignore', maxAge: '1d' }));
app.use('/assets', express.static(path.join(__dirname, 'assets'), { dotfiles: 'ignore', maxAge: '1d' }));

// C. Archivos estáticos puntuales del cliente web y SEO (soporta / y // accidentales)
app.get('/manifest.json', (req, res) => res.sendFile(path.join(__dirname, 'manifest.json')));
app.get(/^\/+robots\.txt$/, (req, res) => res.type('text/plain').sendFile(path.join(__dirname, 'robots.txt')));
app.get('/llms.txt', (req, res) => res.type('text/plain').sendFile(path.join(__dirname, 'llms.txt')));
app.get(/^\/+sitemap\.xml$/, (req, res) => {
  res.set('Cache-Control', 'public, max-age=1800');
  return res.type('application/xml; charset=utf-8').send(seo.buildDynamicSitemapXml(db));
});
app.get(/^\/+google6a93c74b42453c48\.html$/, (req, res) => res.sendFile(path.join(__dirname, 'google6a93c74b42453c48.html')));
app.get('/sw.js', (req, res) => res.sendFile(path.join(__dirname, 'sw.js')));
app.get('/favicon.ico', (req, res) => res.sendFile(path.join(__dirname, 'favicon.ico')));
app.get('/flyer.html', (req, res) => res.sendFile(path.join(__dirname, 'flyer.html')));
app.get('/godmarket-qr.html', (req, res) => res.sendFile(path.join(__dirname, 'godmarket-qr.html')));
app.get('/sobre-nosotros.html', (req, res) => res.sendFile(path.join(__dirname, 'sobre-nosotros.html')));
app.get('/contacto.html', (req, res) => res.sendFile(path.join(__dirname, 'contacto.html')));
app.get('/terminos.html', (req, res) => res.sendFile(path.join(__dirname, 'terminos.html')));

// C2. Páginas SSR de SEO local y fichas indexables por comercio (/tienda/:id)
seo.SEO_LANDING_PAGES.forEach(page => {
  app.get(`/${page.slug}`, (req, res) => {
    res.set('Cache-Control', 'public, max-age=900');
    return res.type('text/html; charset=utf-8').send(seo.renderLandingPageHtml(page, db));
  });
});

app.get('/tienda/:id', (req, res) => {
  const businessId = String(req.params.id || '').trim();
  const business = businessId ? db.getBusinessById(businessId) : null;
  if (!business) {
    return res.status(404).sendFile(path.join(__dirname, '404.html'));
  }
  res.set('Cache-Control', 'public, max-age=600');
  return res.type('text/html; charset=utf-8').send(seo.renderStorePageHtml(business, db));
});

app.get(['/', '/index.html'], (req, res, next) => {
  res.vary('Accept');
  res.set('Link', [
    '<https://somosgodmarket.com/llms.txt>; rel="describedby"; type="text/plain"',
    '<https://somosgodmarket.com/>; rel="alternate"; type="text/markdown"'
  ].join(', '));
  const acceptHeader = req.get('Accept') || '';
  const explicitlyAcceptsMarkdown = /(?:^|,)\s*text\/markdown(?:\s*;|,|$)/i.test(acceptHeader);
  if (explicitlyAcceptsMarkdown &&
      req.accepts(['text/markdown', 'text/html']) === 'text/markdown') {
    return res.sendFile(path.join(__dirname, 'index.md'), {
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
    });
  }
  try {
    const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    const enhancedHtml = seo.enhanceIndexHtml(rawHtml, req.query, db);
    return res.type('text/html; charset=utf-8').send(enhancedHtml);
  } catch (err) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
});

// D. Responder 404 cuando no coincide ninguna ruta pública
app.get('*', (req, res) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Ruta no encontrada.' });
  }
  if (req.path.includes('.')) {
    return res.status(404).json({ error: 'Recurso no encontrado.' });
  }
  return res.status(404).sendFile(path.join(__dirname, '404.html'));
});

// Iniciar Servidor
async function startServer() {
  await db.ready;
  app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🛡️ GOD MARKET Backend Protegido activo en puerto ${PORT}`);
  console.log(`🔒 Blindaje activo: Helmet + Rate Limiter + JWT + Whitelist`);
  console.log(`🌐 Listo para Hostinger (Node.js en Producción)`);
  console.log(`=======================================================`);
  });
}

if (require.main === module) {
  startServer().catch(error => {
    console.error('No se pudo iniciar GOD MARKET:', error.message);
    process.exitCode = 1;
  });
}

module.exports = app;
