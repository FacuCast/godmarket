/**
 * GOD MARKET - GESTOR DE PRODUCTOS Y NEGOCIOS DEL MARKETPLACE
 * Sincronización en tiempo real con el Backend y Base de Datos (MongoDB Atlas / JSON)
 * Cálculo geométrico de distancias esféricas (Fórmula de Haversine) y cobertura de envíos
 */

const INITIAL_BUSINESSES = [];
const INITIAL_PRODUCTS = [];

// Claves de almacenamiento local de producción
const STORAGE_KEY_PRODUCTS = 'godmarket_products_v2026_prod';
const STORAGE_KEY_BUSINESSES = 'godmarket_businesses_v2026_prod';

/**
 * Calcula la distancia ortodrómica en kilómetros entre dos coordenadas GPS (Haversine)
 */
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) return 999;
  const R = 6371; // Radio medio de la Tierra en km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(1));
}
window.calculateDistanceKm = calculateDistanceKm;

class ProductManager {
  constructor() {
    this.businesses = this.loadBusinesses();
    this.products = this.loadProducts();
    this.syncRetryAttempt = 0;
    this.syncRetryTimer = null;
    this.syncInProgress = false;
    window.addEventListener('online', () => {
      if (this.syncRetryTimer) {
        clearTimeout(this.syncRetryTimer);
        this.syncRetryTimer = null;
      }
      this.syncWithBackend();
    });
    this.syncWithBackend();
  }

  async syncWithBackend() {
    if (this.syncInProgress) return;
    this.syncInProgress = true;

    try {
      const [bizRes, prodRes] = await Promise.all([
        fetch('/api/businesses'),
        fetch('/api/products')
      ]);
      if (!bizRes.ok || !prodRes.ok) {
        throw new Error(`API no disponible (negocios: ${bizRes.status}, productos: ${prodRes.status}).`);
      }

      const [backendBiz, backendProd] = await Promise.all([bizRes.json(), prodRes.json()]);
      if (!Array.isArray(backendBiz) || !Array.isArray(backendProd)) {
        throw new Error('La API devolvió un catálogo con formato no válido.');
      }

      this.businesses = backendBiz;
      this.saveBusinesses(this.businesses);
      this.products = backendProd;
      this.saveProducts(this.products);
      this.syncRetryAttempt = 0;
      if (this.syncRetryTimer) {
        clearTimeout(this.syncRetryTimer);
        this.syncRetryTimer = null;
      }

      if (window.cartManager && typeof window.cartManager.syncWithCatalog === 'function') {
        window.cartManager.syncWithCatalog(this.products);
      }

      if (window.app) {
        window.app.updateTransferPaymentOption?.();
        window.app.renderBusinessesSlider?.();
        window.app.renderStoresCards?.();
        window.app.renderBusinessSpotlight?.();
        window.app.applyUrlQueryParams?.();
        window.app.renderProducts?.();
        window.app.updateCartUI?.();
      }
    } catch (e) {
      console.warn('Sincronización con backend:', e.message);
      this.syncRetryAttempt = Math.min(this.syncRetryAttempt + 1, 6);
      const delay = Math.min(30000, 1000 * (2 ** (this.syncRetryAttempt - 1)));
      if (!this.syncRetryTimer) {
        this.syncRetryTimer = setTimeout(() => {
          this.syncRetryTimer = null;
          this.syncWithBackend();
        }, delay);
      }
    } finally {
      this.syncInProgress = false;
    }
  }

  loadBusinesses() {
    const saved = localStorage.getItem(STORAGE_KEY_BUSINESSES);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) { }
    }
    return [];
  }

  saveBusinesses(businesses) {
    this.businesses = businesses;
    localStorage.setItem(STORAGE_KEY_BUSINESSES, JSON.stringify(businesses));
  }

  getAllBusinesses() {
    return this.businesses;
  }

  getBusinessesFiltered(filter = 'all', userCoords = null, onlyInRange = false) {
    let list = this.businesses.map(b => {
      const bLat = b.lat !== undefined ? b.lat : -34.42157;
      const bLng = b.lng !== undefined ? b.lng : -58.73665;
      const radius = b.deliveryRadiusKm !== undefined ? b.deliveryRadiusKm : 5.0;

      let computedDist = null;
      let inDeliveryRange = true;

      if (userCoords && userCoords.lat !== undefined && userCoords.lng !== undefined) {
        computedDist = calculateDistanceKm(userCoords.lat, userCoords.lng, bLat, bLng);
        inDeliveryRange = computedDist <= radius;
      }

      return {
        ...b,
        lat: bLat,
        lng: bLng,
        deliveryRadiusKm: radius,
        computedDistanceKm: computedDist,
        inDeliveryRange: inDeliveryRange,
        distance: computedDist !== null ? `${computedDist} km` : (b.distance || '1.5 km')
      };
    });

    if (onlyInRange && userCoords) {
      list = list.filter(b => b.inDeliveryRange);
    }

    if (filter === 'open') {
      return list.filter(b => this.getBusinessOpenStatus(b).isOpenNow);
    }
    if (filter === 'promo') {
      return list.filter(b => this.isBusinessPromoActive(b));
    }
    if (filter === 'inRange') {
      return list.filter(b => b.inDeliveryRange);
    }
    if (filter === 'freeShipping') {
      return list.filter(b =>
        Number(b.deliveryFee) === 0 ||
        (Number.isFinite(Number(b.freeShippingFrom)) && Number(b.freeShippingFrom) <= 45000)
      );
    }
    if (filter === 'topRated') {
      return list.filter(b => b.rating >= 4.9);
    }
    if (filter === 'near') {
      return [...list].sort((a, b) => parseFloat(a.computedDistanceKm || a.distance || 99) - parseFloat(b.computedDistanceKm || b.distance || 99));
    }
    return list;
  }

  getBusinessById(id) {
    return this.businesses.find(b => b.id === id);
  }

  getBusinessOpenStatus(businessOrId, nowDate = new Date()) {
    const biz = typeof businessOrId === 'string' ? this.getBusinessById(businessOrId) : businessOrId;
    if (!biz || biz.isOpen === false) {
      return {
        isOpenNow: false,
        scheduleStatus: 'manual_paused',
        currentCloseLabel: null,
        nextOpenLabel: null
      };
    }

    const rawSlots = Array.isArray(biz.scheduleSlots) ? biz.scheduleSlots : [];
    const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
    const validSlots = rawSlots
      .map(s => {
        if (!s || typeof s !== 'object') return null;
        const open = String(s.open || '').trim();
        const close = String(s.close || '').trim();
        const mo = timeRe.exec(open);
        const mc = timeRe.exec(close);
        if (!mo || !mc) return null;
        const openMin = parseInt(mo[1], 10) * 60 + parseInt(mo[2], 10);
        const closeMin = parseInt(mc[1], 10) * 60 + parseInt(mc[2], 10);
        if (openMin >= closeMin) return null;
        return { open, close, openMin, closeMin };
      })
      .filter(Boolean)
      .sort((a, b) => a.openMin - b.openMin);

    if (validSlots.length === 0) {
      return {
        isOpenNow: biz.isOpenNow !== undefined ? Boolean(biz.isOpenNow) : true,
        scheduleStatus: biz.scheduleStatus || 'open',
        currentCloseLabel: biz.currentCloseLabel || null,
        nextOpenLabel: biz.nextOpenLabel || null
      };
    }

    let dayIndex = nowDate.getDay();
    let minutes = nowDate.getHours() * 60 + nowDate.getMinutes();
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Buenos_Aires',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(nowDate);
      const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const wd = parts.find(p => p.type === 'weekday')?.value;
      const hh = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10);
      const mm = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
      if (wd && dayMap[wd] !== undefined) dayIndex = dayMap[wd];
      if (Number.isFinite(hh) && Number.isFinite(mm)) minutes = hh * 60 + mm;
    } catch (_) {}

    const normDays = String(biz.scheduleDays || '').trim().toLowerCase();
    let activeDays = [0, 1, 2, 3, 4, 5, 6];
    if (normDays === 'lun a sáb' || normDays === 'lun a sab') activeDays = [1, 2, 3, 4, 5, 6];
    else if (normDays === 'lun a vie') activeDays = [1, 2, 3, 4, 5];
    else if (normDays === 'mar a dom') activeDays = [0, 2, 3, 4, 5, 6];
    else if (normDays === 'sáb y dom' || normDays === 'sab y dom') activeDays = [0, 6];

    if (activeDays.includes(dayIndex)) {
      const currentSlot = validSlots.find(s => minutes >= s.openMin && minutes < s.closeMin);
      if (currentSlot) {
        return {
          isOpenNow: true,
          scheduleStatus: 'open',
          currentCloseLabel: currentSlot.close,
          nextOpenLabel: null
        };
      }
      const laterToday = validSlots.find(s => s.openMin > minutes);
      if (laterToday) {
        return {
          isOpenNow: false,
          scheduleStatus: minutes > validSlots[0].openMin ? 'between_shifts' : 'closed_hours',
          currentCloseLabel: null,
          nextOpenLabel: `hoy ${laterToday.open} hs`
        };
      }
    }

    const shortDays = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    for (let offset = 1; offset <= 7; offset++) {
      const nextDay = (dayIndex + offset) % 7;
      if (activeDays.includes(nextDay)) {
        const prefix = offset === 1 ? 'mañana' : shortDays[nextDay];
        return {
          isOpenNow: false,
          scheduleStatus: 'closed_hours',
          currentCloseLabel: null,
          nextOpenLabel: `${prefix} ${validSlots[0].open} hs`
        };
      }
    }

    return { isOpenNow: false, scheduleStatus: 'closed_hours', currentCloseLabel: null, nextOpenLabel: null };
  }

  getBusinessPromoState(businessOrId) {
    const biz = typeof businessOrId === 'string' ? this.getBusinessById(businessOrId) : businessOrId;
    const standardRate = (biz && Number.isFinite(Number(biz.standardServiceFeeRate)))
      ? Number(biz.standardServiceFeeRate)
      : 0.20;
    const durationDays = (biz && Number(biz.promoDurationDays)) || 30;
    const fullDurationMs = durationDays * 24 * 60 * 60 * 1000;

    if (!biz || !biz.promoEligible) {
      return {
        promoEligible: false,
        promoState: biz && biz.promoGrantedEver ? 'expired' : 'standard',
        isPromoActive: false,
        serviceFeeRate: standardRate,
        standardServiceFeeRate: standardRate,
        promoDurationDays: durationDays,
        promoStartedAt: (biz && biz.promoStartedAt) || null,
        promoExpiresAt: (biz && biz.promoExpiresAt) || null,
        promoMsRemaining: 0
      };
    }

    if (!biz.promoStartedAt || !biz.promoExpiresAt) {
      return {
        promoEligible: true,
        promoState: 'pending_first_product',
        isPromoActive: true,
        serviceFeeRate: 0,
        standardServiceFeeRate: standardRate,
        promoDurationDays: durationDays,
        promoStartedAt: null,
        promoExpiresAt: null,
        promoMsRemaining: fullDurationMs
      };
    }

    const expMs = new Date(biz.promoExpiresAt).getTime();
    const msRemaining = Number.isFinite(expMs) ? Math.max(0, expMs - Date.now()) : 0;

    if (msRemaining > 0) {
      return {
        promoEligible: true,
        promoState: 'active',
        isPromoActive: true,
        serviceFeeRate: 0,
        standardServiceFeeRate: standardRate,
        promoDurationDays: durationDays,
        promoStartedAt: biz.promoStartedAt,
        promoExpiresAt: biz.promoExpiresAt,
        promoMsRemaining: msRemaining
      };
    }

    return {
      promoEligible: true,
      promoState: 'expired',
      isPromoActive: false,
      serviceFeeRate: standardRate,
      standardServiceFeeRate: standardRate,
      promoDurationDays: durationDays,
      promoStartedAt: biz.promoStartedAt,
      promoExpiresAt: biz.promoExpiresAt,
      promoMsRemaining: 0
    };
  }

  isBusinessPromoActive(businessOrId) {
    return this.getBusinessPromoState(businessOrId).isPromoActive;
  }

  addBusiness(newBusiness) {
    const business = {
      id: 'biz-' + Date.now(),
      rating: 5.0,
      reviews: 1,
      deliveryTime: "30-45 min",
      deliveryFee: 1500,
      lat: newBusiness.lat || -34.42157,
      lng: newBusiness.lng || -58.73665,
      deliveryRadiusKm: newBusiness.deliveryRadiusKm || 5.0,
      avatar: "store",
      badge: "Nuevo en GOD MARKET",
      phone: "",
      ...newBusiness
    };
    const existingIdx = this.businesses.findIndex(b => b.id === business.id);
    if (existingIdx >= 0) {
      this.businesses[existingIdx] = { ...this.businesses[existingIdx], ...business };
    } else {
      this.businesses.unshift(business);
    }
    this.saveBusinesses(this.businesses);
    return business;
  }

  loadProducts() {
    const saved = localStorage.getItem(STORAGE_KEY_PRODUCTS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) { }
    }
    return [];
  }

  saveProducts(products) {
    this.products = products;
    localStorage.setItem(STORAGE_KEY_PRODUCTS, JSON.stringify(products));
  }

  getAll() {
    return this.products;
  }

  getAllProducts() {
    return this.products;
  }

  getById(id) {
    return this.products.find(p => p.id === id);
  }

  getByCategory(category) {
    if (category === 'todos' || !category) return this.products;
    return this.products.filter(p => p.category === category);
  }

  getByBusiness(businessId) {
    if (businessId === 'todos' || !businessId) return this.products;
    return this.products.filter(p => p.businessId === businessId);
  }

  filter(businessId = 'todos', category = 'todos') {
    return this.products.filter(p => {
      const matchBiz = (businessId === 'todos' || !businessId) ? true : p.businessId === businessId;
      const matchCat = (category === 'todos' || !category) ? true : p.category === category;
      return matchBiz && matchCat;
    });
  }

  search(query, businessId = 'todos', category = 'todos') {
    let list = this.filter(businessId, category);
    if (!query) return list;

    const q = query.toLowerCase().trim();
    return list.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.tag && p.tag.toLowerCase().includes(q)) ||
      (p.businessName && p.businessName.toLowerCase().includes(q)) ||
      (p.businessNeighborhood && p.businessNeighborhood.toLowerCase().includes(q))
    );
  }

  addProduct(newProduct) {
    const product = {
      id: 'prod-' + Date.now(),
      rating: 5.0,
      reviews: 1,
      featured: true,
      ...newProduct
    };
    const updated = [product, ...this.products];
    this.saveProducts(updated);
    return product;
  }

  deleteProduct(id) {
    const updated = this.products.filter(p => p.id !== id);
    this.saveProducts(updated);
    return updated;
  }

  updateProduct(id, updates) {
    const index = this.products.findIndex(p => p.id === id);
    if (index >= 0) {
      this.products[index] = { ...this.products[index], ...updates };
      this.saveProducts(this.products);
      return this.products[index];
    }
    return null;
  }
}

// Instancia global accesible
window.productManager = new ProductManager();
