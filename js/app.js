/**
 * GOD MARKET - APLICACIÓN PRINCIPAL (APP COORDINATOR)
 */

function aggregateOrderStatus(statuses) {
  const validStatuses = statuses.filter(status =>
    ['pendiente', 'en_preparacion', 'despachado', 'entregado', 'en_disputa', 'reembolsado', 'disputa_cerrada'].includes(status)
  );
  if (validStatuses.length === 0) return 'pendiente';
  if (validStatuses.includes('en_disputa')) return 'en_disputa';

  const terminalStatuses = ['entregado', 'reembolsado', 'disputa_cerrada'];
  if (validStatuses.every(status => terminalStatuses.includes(status))) {
    if (validStatuses.includes('reembolsado')) return 'reembolsado';
    return validStatuses.every(status => status === 'entregado') ? 'entregado' : 'disputa_cerrada';
  }

  const progress = { pendiente: 0, en_preparacion: 1, despachado: 2, entregado: 3 };
  return validStatuses
    .filter(status => Object.prototype.hasOwnProperty.call(progress, status))
    .sort((left, right) => progress[left] - progress[right])[0] || 'pendiente';
}

class GodMarketApp {
  constructor() {
    this.selectedBusiness = 'todos';
    this.currentCategory = 'todos';
    this.currentFilter = 'all';
    this.currentSort = 'featured';
    this.activeStoryId = 'cafeterias';
    this._appliedInitialUrlParams = false;
    try {
      localStorage.removeItem('dulce_user_address');
    } catch(e) {}
    let storedAddr = localStorage.getItem('godmarket_user_address') || '';
    if (storedAddr === 'Palermo Hollywood, CABA' || storedAddr === 'Palermo Hollywood' || storedAddr === 'Palermo') {
      localStorage.removeItem('godmarket_user_address');
      storedAddr = '';
    }
    this.currentAddress = storedAddr;
    this.userCoords = this.loadUserCoords();
    this.locationCoordsAddress = localStorage.getItem('godmarket_user_coords_address') || '';
    this.onlyInRange = localStorage.getItem('godmarket_only_in_range') === 'true';
    this.searchQuery = '';
    this.selectedProductForModal = null;
    this.favorites = this.loadFavorites();
    this.deferredPrompt = null;
    this.deliveryMap = null;
    this.deliveryMarker = null;
    this.paymentConfig = {};

    document.addEventListener('DOMContentLoaded', () => this.init());
  }

  loadUserCoords() {
    try {
      const saved = localStorage.getItem('godmarket_user_coords');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
          if (parsed.lat === -34.5885 && parsed.lng === -58.4285) {
            return { lat: -34.42157, lng: -58.73665 };
          }
          return parsed;
        }
      }
    } catch (e) {}
    return { lat: -34.42157, lng: -58.73665 };
  }

  saveUserCoords(coords, address = '') {
    this.userCoords = coords;
    localStorage.setItem('godmarket_user_coords', JSON.stringify(coords));
    this.locationCoordsAddress = address;
    if (address) {
      localStorage.setItem('godmarket_user_coords_address', address);
    } else {
      localStorage.removeItem('godmarket_user_coords_address');
    }
  }

  async init() {
    await this.loadPaymentConfig();
    this.setupPWA();
    this.setupEventListeners();
    this.renderLocationBar();
    this.renderStories();
    this.renderFilterChips();
    this.renderStoresCards();
    this.renderBusinessesSlider();
    this.renderBusinessSpotlight();
    this.renderCategories();
    this.applyUrlQueryParams();
    this.renderProducts();
    this.updateCartUI();
    this.updateOrdersBadges();
    this.updateDeliveryUI(window.cartManager.deliveryType);
    this.initVisitCounter();
    const inRangeToggle = document.getElementById('toggle-filter-in-range');
    if (inRangeToggle) inRangeToggle.checked = this.onlyInRange;
    this.refreshIcons();

    // Suscribirse a cambios en el carrito
    window.cartManager.subscribe(() => {
      this.updateCartUI();
      this.renderProducts();
      this.updateTransferPaymentOption();
      this.refreshIcons();
    });
  }

  applyUrlQueryParams() {
    if (this._appliedInitialUrlParams) return;
    try {
      const params = new URLSearchParams(window.location.search || '');
      const tienda = (params.get('tienda') || params.get('local') || '').trim();
      const producto = (params.get('producto') || '').trim();
      const categoria = (params.get('categoria') || '').trim().toLowerCase();
      const searchParam = (params.get('s') || params.get('q') || '').trim();

      if (searchParam) {
        this.searchQuery = searchParam;
        const input = document.getElementById('main-search-input');
        const clearBtn = document.getElementById('search-clear-btn');
        if (input) input.value = searchParam;
        if (clearBtn) clearBtn.style.display = 'block';
        this._appliedInitialUrlParams = true;
      }

      if (['desayunos', 'meriendas', 'brunch', 'boxes'].includes(categoria)) {
        this.currentCategory = categoria;
        this._appliedInitialUrlParams = true;
      }

      if (tienda && window.productManager.getBusinessById(tienda)) {
        this._appliedInitialUrlParams = true;
        this.setBusiness(tienda);
      }

      if (producto && window.productManager.getById(producto)) {
        this._appliedInitialUrlParams = true;
        this.openProductModal(producto);
      }
    } catch (_) {}
  }

  async loadPaymentConfig() {
    try {
      const response = await fetch('/api/config', { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`Configuración no disponible (${response.status}).`);
      const config = await response.json();
      this.paymentConfig = config.paymentDetails || {};
      if (config.visits) {
        this.renderVisitCounter(config.visits);
      }
    } catch (error) {
      console.warn('No se pudieron cargar los medios de pago configurados:', error.message);
    }

    const details = this.paymentConfig;
    if (window.checkoutHandler) {
      window.checkoutHandler.bankDetails = {
        mercadoPagoAlias: details.mercadoPagoAlias || '',
        mercadoPagoCvu: details.mercadoPagoCvu || '',
        mercadoPagoHolder: details.mercadoPagoAccountHolder || ''
      };
    }
    const mercadoPagoEnabled = Boolean(details.mercadoPagoAlias && details.mercadoPagoCvu && details.mercadoPagoAccountHolder);
    const mercadoPagoCard = document.querySelector('.payment-card[data-payment="mercadopago"]');
    if (mercadoPagoCard) mercadoPagoCard.hidden = !mercadoPagoEnabled;
    this.updateTransferPaymentOption();

    const configuredValues = {
      'mp-alias': details.mercadoPagoAlias,
      'mp-cvu': details.mercadoPagoCvu,
      'mp-account-holder': details.mercadoPagoAccountHolder,
      'ticket-mp-alias-code': details.mercadoPagoAlias,
      'ticket-mp-cvu-code': details.mercadoPagoCvu,
      'ticket-mp-account-holder': details.mercadoPagoAccountHolder
    };
    Object.entries(configuredValues).forEach(([id, value]) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value || '';
    });

    const method = mercadoPagoEnabled ? 'mercadopago' : 'cash';
    const methodInput = document.getElementById('checkout-payment-method');
    if (methodInput) methodInput.value = method;
    document.querySelectorAll('.payment-card').forEach(card => {
      card.classList.toggle('active', card.dataset.payment === method);
    });
    const bankInfo = document.getElementById('bank-transfer-info');
    const mpInfo = document.getElementById('mercadopago-info');
    const cashInfo = document.getElementById('cash-payment-info');
    if (bankInfo) bankInfo.style.display = method === 'transfer' ? 'block' : 'none';
    if (mpInfo) mpInfo.style.display = method === 'mercadopago' ? 'block' : 'none';
    if (cashInfo) cashInfo.style.display = method === 'cash' ? 'block' : 'none';
    this.updateTransferPaymentOption();
  }

  renderVisitCounter(stats = {}) {
    const total = Math.max(0, Number(stats.total) || 0);
    const today = Math.max(0, Number(stats.today) || 0);
    const formattedTotal = total.toLocaleString('es-AR');
    const formattedToday = today.toLocaleString('es-AR');

    const totalEl = document.getElementById('visit-counter-total');
    const todayEl = document.getElementById('visit-counter-today');
    const topTotalEl = document.getElementById('visit-counter-total-top');
    const topTodayEl = document.getElementById('visit-counter-today-top');
    const sideTotalEl = document.getElementById('side-visit-counter-total');
    const sellerVisitsEl = document.getElementById('stat-total-visits');

    if (totalEl) totalEl.textContent = formattedTotal;
    if (todayEl) todayEl.textContent = formattedToday;
    if (topTotalEl) topTotalEl.textContent = formattedTotal;
    if (topTodayEl) topTodayEl.textContent = formattedToday;
    if (sideTotalEl) sideTotalEl.textContent = formattedTotal;
    if (sellerVisitsEl && !sellerVisitsEl.dataset.hasBusinessSpecific) {
      sellerVisitsEl.textContent = formattedTotal;
    }
  }

  async initVisitCounter() {
    try {
      const sessionKey = 'godmarket_visit_recorded';
      const visitorKey = 'godmarket_visitor_seen';
      const alreadyRecorded = sessionStorage.getItem(sessionKey) === '1';

      if (!alreadyRecorded) {
        const isNewVisitor = localStorage.getItem(visitorKey) !== '1';
        const res = await fetch('/api/visits', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isNewVisitor })
        });
        if (res.ok) {
          const data = await res.json();
          sessionStorage.setItem(sessionKey, '1');
          localStorage.setItem(visitorKey, '1');
          this.renderVisitCounter(data);
          return;
        }
      }

      const res = await fetch('/api/visits');
      if (res.ok) {
        const data = await res.json();
        this.renderVisitCounter(data);
      }
    } catch (err) {
      // Silencioso en caso de modo offline
    }
  }

  updateTransferPaymentOption() {
    const checkout = window.checkoutHandler;
    const cart = window.cartManager;
    if (!checkout || !cart) return;

    const payments = checkout.getTransferPayments(cart);
    const platformFeeEnabled = cart.getServiceFee() === 0 || checkout.hasPlatformTransferDetails();
    const transferEnabled = payments.length > 0 &&
      payments.every(payment => Boolean(payment.transferAlias.trim())) &&
      platformFeeEnabled;
    const transferCard = document.querySelector('.payment-card[data-payment="transfer"]');
    if (transferCard) transferCard.hidden = !transferEnabled;

    const bankInfo = document.getElementById('bank-transfer-info');
    if (bankInfo) bankInfo.innerHTML = `
      <div class="bank-title">${this.icon('bank', 16)} Datos para transferencia</div>
      <p class="bank-subtitle">Transferí por separado el neto de cada local y el cargo de servicio de GOD MARKET:</p>
      ${checkout.renderTransferDetails(payments, cart.getServiceFee())}
    `;

    const methodInput = document.getElementById('checkout-payment-method');
    if (methodInput?.value === 'transfer' && !transferEnabled) {
      const fallbackMethod = !document.querySelector('.payment-card[data-payment="mercadopago"]')?.hidden
        ? 'mercadopago'
        : 'cash';
      methodInput.value = fallbackMethod;
      document.querySelectorAll('.payment-card').forEach(card => {
        card.classList.toggle('active', card.dataset.payment === fallbackMethod);
      });
      if (bankInfo) bankInfo.style.display = 'none';
      const mpInfo = document.getElementById('mercadopago-info');
      const cashInfo = document.getElementById('cash-payment-info');
      if (mpInfo) mpInfo.style.display = fallbackMethod === 'mercadopago' ? 'block' : 'none';
      if (cashInfo) cashInfo.style.display = fallbackMethod === 'cash' ? 'block' : 'none';
    }
  }

  loadFavorites() {
    try {
      const saved = localStorage.getItem('dulce_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  saveFavorites() {
    localStorage.setItem('dulce_favorites', JSON.stringify(this.favorites));
  }

  playSound(name) {
    if (window.gmSound) window.gmSound(name);
  }

  toggleFavorite(productId, event) {
    if (event) event.stopPropagation();
    const index = this.favorites.indexOf(productId);
    if (index > -1) {
      this.favorites.splice(index, 1);
      this.playSound('remove');
      this.showToast("Eliminado de favoritos");
    } else {
      this.favorites.push(productId);
      this.playSound('favorite');
      this.showToast("Agregado a favoritos", 'success');
    }
    this.saveFavorites();
    this.renderProducts();
  }

  // Configuración de PWA y Service Worker
  setupPWA() {
    this.initAppLaunchSplash();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
          .then(reg => {
            console.log('ServiceWorker registrado:', reg.scope);
            reg.update();
          })
          .catch(err => console.log('Error al registrar ServiceWorker:', err));
      });

      const hadController = Boolean(navigator.serviceWorker.controller);
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      if (!sessionStorage.getItem('godmarket_pwa_dismissed')) {
        const installBanner = document.getElementById('pwa-install-pill');
        if (installBanner) installBanner.style.display = 'flex';
      }
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      const installBanner = document.getElementById('pwa-install-pill');
      if (installBanner) installBanner.style.display = 'none';
      this.playSound('orderSuccess');
      this.playAppLaunchAnimation({ subtitle: 'App instalada · Bienvenido', duration: 1800 });
      this.showToast("App instalada en tu pantalla de inicio", 'success');
    });

  }

  initAppLaunchSplash() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isMobileViewport = window.innerWidth <= 768;
    const alreadyShown = sessionStorage.getItem('godmarket_splash_shown') === '1';

    // Mostrar animación cinematográfica del logo al abrir la app instalada en el celu (o primera apertura móvil de la sesión)
    if (isStandalone || (isMobileViewport && !alreadyShown)) {
      try { sessionStorage.setItem('godmarket_splash_shown', '1'); } catch (e) {}
      this.playAppLaunchAnimation({
        subtitle: isStandalone ? 'Bienvenido a GOD MARKET' : 'Garín y alrededores · Café y Pastelería',
        duration: isStandalone ? 1650 : 1400
      });
    }
  }

  playAppLaunchAnimation({ subtitle = 'Garín y alrededores · Café y Pastelería', duration = 1550 } = {}) {
    const splash = document.getElementById('gm-app-splash');
    if (!splash) return;

    const subEl = document.getElementById('gm-splash-subtitle');
    if (subEl) subEl.textContent = subtitle;

    clearTimeout(this._splashHideTimer);
    clearTimeout(this._splashCleanTimer);

    splash.classList.remove('is-leaving');
    splash.classList.add('is-visible');
    splash.setAttribute('aria-hidden', 'false');

    // Permitir cerrar tocando la pantalla si el usuario quiere entrar antes
    const dismissNow = () => {
      clearTimeout(this._splashHideTimer);
      splash.classList.add('is-leaving');
      this._splashCleanTimer = setTimeout(() => {
        splash.classList.remove('is-visible', 'is-leaving');
        splash.setAttribute('aria-hidden', 'true');
      }, 460);
    };
    splash.onclick = dismissNow;

    this._splashHideTimer = setTimeout(dismissNow, duration);
  }

  installPWA() {
    this.playSound('tap');
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) {
      this.playAppLaunchAnimation({ subtitle: 'Ya estás en la app de GOD MARKET', duration: 1450 });
      return;
    }

    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      this.deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          this.playSound('orderSuccess');
          this.playAppLaunchAnimation({ subtitle: 'App instalada · Bienvenido', duration: 1800 });
          this.showToast("App instalada con éxito", 'success');
        }
        this.deferredPrompt = null;
        const installBanner = document.getElementById('pwa-install-pill');
        if (installBanner) installBanner.style.display = 'none';
      });
      return;
    }

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    if (isIOS) {
      this.openModal('ios-install-modal');
      return;
    }

    this.showToast("Para instalar: abrí el menú del navegador y elegí 'Instalar aplicación'.", 'info');
  }

  dismissPWA() {
    const installBanner = document.getElementById('pwa-install-pill');
    if (installBanner) installBanner.style.display = 'none';
    sessionStorage.setItem('godmarket_pwa_dismissed', 'true');
  }

  setupEventListeners() {
    // Buscador
    const searchInput = document.getElementById('main-search-input');
    const searchClear = document.getElementById('search-clear-btn');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        if (searchClear) searchClear.style.display = this.searchQuery ? 'block' : 'none';
        this.renderProducts();
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        this.searchQuery = '';
        searchClear.style.display = 'none';
        this.renderProducts();
      });
    }

    // Modal de Producto: Modificadores de cantidad dinámicos
    const qtyMinus = document.getElementById('modal-qty-minus');
    const qtyPlus = document.getElementById('modal-qty-plus');
    const qtyVal = document.getElementById('modal-qty-val');

    if (qtyMinus && qtyPlus && qtyVal) {
      qtyMinus.addEventListener('click', () => {
        let current = parseInt(qtyVal.textContent, 10);
        if (current > 1) {
          qtyVal.textContent = current - 1;
          this.updateModalAddButton(current - 1);
          this.playSound('stepDown');
        }
      });

      qtyPlus.addEventListener('click', () => {
        let current = parseInt(qtyVal.textContent, 10);
        qtyVal.textContent = current + 1;
        this.updateModalAddButton(current + 1);
        this.playSound('stepUp');
      });
    }

    // Modal de Producto: Añadir al carrito
    const btnAddModal = document.getElementById('btn-add-modal-cart');
    if (btnAddModal) {
      btnAddModal.addEventListener('click', () => {
        if (this.selectedProductForModal) {
          const qty = parseInt(document.getElementById('modal-qty-val').textContent, 10);
          const giftBlock = document.getElementById('modal-gift-card-block');
          const hasGiftCard = giftBlock && giftBlock.style.display !== 'none';
          const dedication = hasGiftCard ? (document.getElementById('modal-dedication')?.value.trim() || '') : '';
          const isAnonymous = hasGiftCard ? (document.getElementById('modal-card-anonymous')?.checked || false) : false;
          const cardSignature = hasGiftCard && !isAnonymous
            ? (document.getElementById('modal-card-signature')?.value.trim() || '')
            : '';
          const candle = hasGiftCard ? (document.getElementById('modal-candle-checkbox')?.checked || false) : false;
          const note = document.getElementById('modal-note')?.value.trim() || '';
          const flavorGroup = document.getElementById('modal-flavor-group');
          const hasOption = flavorGroup && flavorGroup.style.display !== 'none';
          const rawOpt = hasOption ? (document.getElementById('modal-selected-flavor')?.value || '') : '';
          const beverage = (rawOpt && !rawOpt.toLowerCase().startsWith('según descripción')) ? rawOpt : '';
          const extras = this.getSelectedModalExtras();

          window.cartManager.addItem(this.selectedProductForModal, qty, {
            beverage,
            dedication,
            cardSignature,
            isAnonymous,
            candle,
            note,
            ...(extras.length > 0 ? { extras } : {})
          });
          this.playSound('addToCart');
          this.showToast(`${qty}x ${this.selectedProductForModal.name} agregado al pedido`, 'success');
          this.closeModal('product-detail-modal');
        }
      });
    }

    // Vista previa en vivo de tarjeta con dedicatoria dentro del modal de producto
    const modalDedication = document.getElementById('modal-dedication');
    const modalSignature = document.getElementById('modal-card-signature');
    const modalAnon = document.getElementById('modal-card-anonymous');
    [modalDedication, modalSignature, modalAnon].forEach(el => {
      if (el) {
        el.addEventListener('input', () => this.updateModalGiftCardPreview());
        el.addEventListener('change', () => this.updateModalGiftCardPreview());
      }
    });

    // Switcher de Entrega (Delivery / Retiro)
    document.querySelectorAll('.delivery-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        document.querySelectorAll('.delivery-tab').forEach(t => t.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const type = e.currentTarget.dataset.type;
        window.cartManager.setDeliveryType(type);
        this.updateDeliveryUI(type);
        this.playSound('tap');
      });
    });

    // Checkout: Formulario y opciones de pago
    document.querySelectorAll('.payment-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.currentTarget.hidden) return;
        document.querySelectorAll('.payment-card').forEach(c => c.classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.playSound('tap');
        const method = e.currentTarget.dataset.payment;
        document.getElementById('checkout-payment-method').value = method;

        // Mostrar u ocultar datos bancarios / mercado pago / efectivo
        const bankInfo = document.getElementById('bank-transfer-info');
        const mpInfo = document.getElementById('mercadopago-info');
        const cashInfo = document.getElementById('cash-payment-info');
        if (bankInfo) bankInfo.style.display = (method === 'transfer') ? 'block' : 'none';
        if (mpInfo) mpInfo.style.display = (method === 'mercadopago') ? 'block' : 'none';
        if (cashInfo) cashInfo.style.display = (method === 'cash') ? 'block' : 'none';
      });
    });

    // Limpiar errores visuales en tiempo real mientras el usuario escribe
    const checkoutInputs = ['cust-name', 'cust-phone', 'cust-address', 'cust-time', 'cust-cash-amount', 'gift-recipient-name'];
    checkoutInputs.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => el.classList.remove('is-invalid'));
      }
    });

    ['gift-card-message', 'gift-card-signature', 'gift-card-anonymous'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => this.updateCheckoutGiftCardPreview());
        el.addEventListener('change', () => this.updateCheckoutGiftCardPreview());
      }
    });

    const custTimeInput = document.getElementById('cust-time');
    if (custTimeInput) {
      custTimeInput.addEventListener('input', () => {
        document.querySelectorAll('.time-chip').forEach(c => c.classList.remove('active'));
      });
    }

    // Botón Continuar / Proceder del Carrito al Checkout (Soporta btn-proceed-checkout y btn-to-checkout)
    ['btn-proceed-checkout', 'btn-to-checkout'].forEach(btnId => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener('click', () => {
          if (window.cartManager.getItemCount() === 0) {
            this.showToast("Tu carrito está vacío. Elegí un producto primero.", 'warn');
            this.closeModal('cart-drawer-modal');
            return;
          }
          this.closeModal('cart-drawer-modal');
          this.openModal('checkout-modal');
        });
      }
    });

    // Enviar Checkout a WhatsApp con Validaciones Robustas
    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        // 1. Validar que el carrito no esté vacío
        if (window.cartManager.getItemCount() === 0) {
          this.showToast("Tu carrito está vacío. Elegí algún producto primero.", 'warn');
          this.closeModal('checkout-modal');
          return;
        }

        let isValid = true;
        let firstInvalidField = null;

        const nameInput = document.getElementById('cust-name');
        const phoneInput = document.getElementById('cust-phone');
        const addressInput = document.getElementById('cust-address');
        const timeInput = document.getElementById('cust-time');
        const paymentMethod = document.getElementById('checkout-payment-method').value;
        const cashAmountInput = document.getElementById('cust-cash-amount');

        // Validación de Nombre (mínimo 3 caracteres, letras y espacios)
        const nameVal = nameInput.value.trim();
        if (!nameVal || nameVal.length < 3) {
          nameInput.classList.add('is-invalid');
          isValid = false;
          if (!firstInvalidField) firstInvalidField = nameInput;
        } else {
          nameInput.classList.remove('is-invalid');
        }

        // Validación de Teléfono (mínimo 8 dígitos numéricos)
        const phoneVal = phoneInput.value.trim();
        const digitsOnly = phoneVal.replace(/\D/g, '');
        if (!phoneVal || digitsOnly.length < 8 || digitsOnly.length > 20) {
          phoneInput.classList.add('is-invalid');
          isValid = false;
          if (!firstInvalidField) firstInvalidField = phoneInput;
        } else {
          phoneInput.classList.remove('is-invalid');
        }

        // Validación de Destinatario si es Regalo Sorpresa
        const isGift = document.getElementById('checkout-is-gift')?.value === 'true';
        const giftRecipientInput = document.getElementById('gift-recipient-name');
        const giftRecipientName = giftRecipientInput ? giftRecipientInput.value.trim() : '';
        if (isGift) {
          if (!giftRecipientName || giftRecipientName.length < 2) {
            if (giftRecipientInput) giftRecipientInput.classList.add('is-invalid');
            isValid = false;
            if (!firstInvalidField) firstInvalidField = giftRecipientInput;
          } else if (giftRecipientInput) {
            giftRecipientInput.classList.remove('is-invalid');
          }
        }

        // Validación de Dirección (Obligatoria solo si es Envío a Domicilio)
        const isDelivery = window.cartManager.deliveryType === 'delivery';
        if (isDelivery) {
          const addressVal = addressInput ? addressInput.value.trim() : '';
          const zoneVal = document.getElementById('cust-zone')?.value.trim() || '';
          let addressVerifiedOnMap = false;
          if (!addressVal || addressVal.length < 4) {
            if (addressInput) addressInput.classList.add('is-invalid');
            isValid = false;
            if (!firstInvalidField) firstInvalidField = addressInput;
          } else {
            if (addressInput) addressInput.classList.remove('is-invalid');
            addressVerifiedOnMap = await this.resolveDeliveryAddress(addressVal, zoneVal);
          }

          // Validación de Radio de Entrega del Vendedor solo cuando tenemos ubicación verificada
          if (addressVerifiedOnMap) {
            const outOfRange = [];
            window.cartManager.items.forEach(item => {
              const b = window.productManager.getBusinessById(item.product.businessId);
              if (b) {
                const bLat = b.lat !== undefined ? b.lat : -34.42157;
                const bLng = b.lng !== undefined ? b.lng : -58.73665;
                const dist = calculateDistanceKm(this.userCoords.lat, this.userCoords.lng, bLat, bLng);
                const maxRadius = b.deliveryRadiusKm || 5.0;
                if (dist > maxRadius) {
                  if (!outOfRange.some(o => o.name === b.name)) {
                    outOfRange.push({ name: b.name, dist, maxRadius });
                  }
                }
              }
            });

            if (outOfRange.length > 0) {
              const listStr = outOfRange.map(o => `• ${o.name}: estás a ${o.dist} km (su radio máximo de envío es ${o.maxRadius} km)`).join('\n');
              const switchPickup = confirm(`Atención de cobertura:\nTu dirección está fuera del radio de entrega a domicilio para:\n${listStr}\n\n¿Deseás cambiar tu pedido a 'Retiro en local' sin cargo?`);
              if (switchPickup) {
                window.cartManager.setDeliveryType('pickup');
                this.switchDeliveryType('pickup');
              } else {
                this.showToast("Cambiá tu dirección o seleccioná retiro en local", 'warn');
                return;
              }
            }
          }
        }

        // Validación de Horario / Fecha preferida
        const timeVal = timeInput.value.trim();
        if (!timeVal || timeVal.length < 2) {
          timeInput.classList.add('is-invalid');
          isValid = false;
          if (!firstInvalidField) firstInvalidField = timeInput;
        } else {
          timeInput.classList.remove('is-invalid');
        }

        // Validación de Efectivo (si paga en efectivo con billete mayor)
        if (paymentMethod === 'cash' && cashAmountInput) {
          const cashVal = parseFloat(cashAmountInput.value);
          const totalOrder = window.cartManager.getTotal();
          if (cashVal && cashVal < totalOrder) {
            cashAmountInput.classList.add('is-invalid');
            isValid = false;
            if (!firstInvalidField) firstInvalidField = cashAmountInput;
          } else {
            cashAmountInput.classList.remove('is-invalid');
          }
        }

        // Si hay errores, animar el formulario y hacer foco en el primer error
        if (!isValid) {
          this.playSound('error');
          checkoutForm.classList.add('shake');
          setTimeout(() => checkoutForm.classList.remove('shake'), 400);
          this.showToast("Revisá los campos resaltados en rojo", 'warn');
          if (firstInvalidField) firstInvalidField.focus();
          return;
        }

        // Si todo es válido, preparar datos y procesar la orden
        const giftPrefChecked = document.querySelector('input[name="gift-contact-pref"]:checked');
        const giftAnon = Boolean(document.getElementById('gift-card-anonymous')?.checked);
        const giftDetails = isGift ? {
          isGift: true,
          recipientName: giftRecipientName,
          recipientPhone: document.getElementById('gift-recipient-phone')?.value.trim() || '',
          contactPreference: giftPrefChecked ? giftPrefChecked.value : 'surprise_buyer',
          cardMessage: document.getElementById('gift-card-message')?.value.trim() || '',
          cardSignature: giftAnon ? '' : (document.getElementById('gift-card-signature')?.value.trim() || ''),
          isAnonymous: giftAnon
        } : null;

        const formData = {
          fullName: nameVal,
          phone: phoneVal,
          address: isDelivery && addressInput ? addressInput.value.trim() : 'Retiro en Tienda',
          apartment: document.getElementById('cust-apt')?.value.trim() || '',
          zone: document.getElementById('cust-zone')?.value.trim() || '',
          deliveryTime: timeVal,
          paymentMethod: paymentMethod,
          cashAmount: cashAmountInput?.value.trim() || '',
          comments: document.getElementById('cust-comments')?.value.trim() || '',
          ...(giftDetails ? { giftDetails } : {})
        };

        // Guardar automáticamente datos del cliente en su teléfono para futuras compras
        try {
          if (nameVal) localStorage.setItem('godmarket_user_name', nameVal);
          if (phoneVal) localStorage.setItem('godmarket_user_phone', phoneVal);
          if (formData.apartment) localStorage.setItem('godmarket_user_apt', formData.apartment);
          if (formData.zone) localStorage.setItem('godmarket_user_zone', formData.zone);
          if (isDelivery && addressInput && addressInput.value.trim()) {
            localStorage.setItem('godmarket_user_address', addressInput.value.trim());
          }
        } catch (e) {}

        // Procesar orden generando Número de Orden único y enviando a WhatsApp
        const submitButton = checkoutForm.querySelector('[type="submit"]');
        if (submitButton) submitButton.disabled = true;
        try {
          const order = await window.checkoutHandler.processOrder(formData, window.cartManager);
          this.closeModal('checkout-modal');
          this.updateOrdersBadges();
          this.renderOrderTicket(order);
          this.playSound('orderSuccess');
          this.openModal('order-success-modal');
        } catch (error) {
          console.error('No se pudo confirmar el pedido:', error);
          this.playSound('error');
          if (error.code === 'ORDER_TOTAL_CHANGED') {
            await window.productManager.syncWithBackend();
            this.showToast('Cambió el precio o el costo de envío. Revisá el carrito actualizado y confirmá de nuevo.', 'warn');
          } else {
            this.showToast(error.message || 'No se pudo confirmar el pedido. Intenta nuevamente.');
          }
        } finally {
          if (submitButton) submitButton.disabled = false;
        }
      });
    }
  }

  updateDeliveryUI(type) {
    const addressField = document.getElementById('delivery-address-group');
    if (addressField) {
      addressField.style.display = (type === 'delivery') ? 'block' : 'none';
    }
    this.updateCheckoutCoverageBanner();
  }

  icon(name, size = 16, className = '') {
    return typeof window.gmIcon === 'function' ? window.gmIcon(name, className, size) : '';
  }

  avatarIcon(avatarValue, size = 18) {
    return typeof window.gmAvatarIcon === 'function' ? window.gmAvatarIcon(avatarValue, size) : '';
  }

  cleanText(str) {
    return typeof window.gmCleanText === 'function' ? window.gmCleanText(str) : String(str || '');
  }

  formatDistanceLabel(distanceKm) {
    const num = parseFloat(distanceKm);
    if (!Number.isFinite(num)) return '';
    if (num < 0.25) return 'A pasos tuyo';
    if (num < 1) return `${Math.round(num * 1000)} m`;
    return `${num.toFixed(1).replace(/\.0$/, '')} km`;
  }

  refreshIcons() {
    if (typeof window.gmHydrateIcons === 'function') {
      window.gmHydrateIcons(document);
    }
    if (window.soundEngine && typeof window.soundEngine.syncToggleButtons === 'function') {
      window.soundEngine.syncToggleButtons();
    }
    if (window.lucide && typeof lucide.createIcons === 'function') {
      setTimeout(() => {
        try { lucide.createIcons(); } catch (e) {}
      }, 10);
    }
  }

  renderLocationBar() {
    const displayAddress = this.currentAddress || 'Seleccionar ubicación';
    const ids = [
      'current-delivery-address',
      'desktop-delivery-address',
      'side-menu-address',
      'profile-current-address-label'
    ];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = displayAddress;
    });
  }

  openAddressModal() {
    this.openModal('address-picker-modal');
  }

  async resolveDeliveryAddress(address, zone = '') {
    if (address === this.locationCoordsAddress) return true;

    try {
      const areaSuffix = zone ? `${zone}, Argentina` : 'Buenos Aires, Argentina';
      const query = `${address}, ${areaSuffix}`;
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`, {
        headers: { 'Accept-Language': 'es' },
        signal: AbortSignal.timeout(4500)
      });
      if (!response.ok) throw new Error(`No se pudo ubicar la dirección (${response.status}).`);
      const results = await response.json();
      const lat = Number(results[0]?.lat);
      const lng = Number(results[0]?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

      this.currentAddress = address;
      this.saveUserCoords({
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5))
      }, address);
      localStorage.setItem('godmarket_user_address', address);
      this.renderLocationBar();
      return true;
    } catch (error) {
      console.warn('No se pudo geocodificar automáticamente la dirección:', error);
      return false;
    }
  }

  selectNeighborhood(neighborhood, lat = null, lng = null) {
    this.currentAddress = `${neighborhood}`;
    localStorage.setItem('godmarket_user_address', this.currentAddress);

    // Si se pasan coordenadas fijas del barrio, guardarlas; si es dirección manual, geocodificar
    if (lat !== null && lng !== null) {
      this.saveUserCoords({ lat, lng }, neighborhood);
    } else if (neighborhood && neighborhood.length >= 3) {
      this.saveUserCoords(this.userCoords);
      fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(neighborhood + ', Partido de Escobar, Buenos Aires, Argentina')}&limit=1`, {
        headers: { 'Accept-Language': 'es' }
      })
        .then(r => r.ok ? r.json() : [])
        .then(results => {
          if (Array.isArray(results) && results.length > 0) {
            const parsedLat = parseFloat(results[0].lat);
            const parsedLng = parseFloat(results[0].lon);
            if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
              this.saveUserCoords({
                lat: parseFloat(parsedLat.toFixed(5)),
                lng: parseFloat(parsedLng.toFixed(5))
              }, neighborhood);
              this.renderStoresCards();
              this.renderBusinessesSlider();
              this.renderBusinessSpotlight();
              this.renderProducts();
            }
          }
        })
        .catch(() => {});
    }

    this.renderLocationBar();
    this.closeModal('address-picker-modal');
    this.showToast(`Ubicación actualizada a ${this.currentAddress}`, 'success');

    // Re-renderizar locales y catálogo con las nuevas distancias
    this.renderStoresCards();
    this.renderBusinessesSlider();
    this.renderProducts();

    // Actualizar también campo de dirección en checkout si está vacío
    const addressInput = document.getElementById('cust-address');
    if (addressInput) {
      addressInput.value = this.currentAddress;
    }
  }

  detectUserGPS() {
    if (!navigator.geolocation) {
      this.showToast('Tu navegador no soporta geolocalización GPS.', 'warn');
      return;
    }

    this.showToast('Detectando tu ubicación GPS...', 'info');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = parseFloat(pos.coords.latitude.toFixed(5));
        const lng = parseFloat(pos.coords.longitude.toFixed(5));
        let resolvedAddress = 'Tu ubicación actual';
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'es' }
          });
          const data = await res.json();
          if (data && data.address) {
            const addr = data.address;
            const street = addr.road || addr.pedestrian || addr.street || addr.footway || '';
            const number = addr.house_number || '';
            const zone = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter || addr.city || addr.town || '';
            if (street && number) {
              resolvedAddress = `${street} ${number}${zone ? `, ${zone}` : ''}`;
            } else if (street) {
              resolvedAddress = `${street}${zone ? `, ${zone}` : ''}`;
            } else if (zone) {
              resolvedAddress = zone;
            } else if (data.display_name) {
              resolvedAddress = data.display_name.split(',')[0];
            }
          }
        } catch (e) {
          console.warn('Error al geocodificar:', e);
        }

        this.currentAddress = resolvedAddress;
        this.saveUserCoords({ lat, lng }, resolvedAddress);
        localStorage.setItem('godmarket_user_address', this.currentAddress);

        this.renderLocationBar();
        this.renderStoresCards();
        this.renderBusinessesSlider();
        this.renderProducts();
        this.closeModal('address-picker-modal');
        this.showToast(`Ubicación detectada: ${this.currentAddress}`, 'success');

        const addressInput = document.getElementById('cust-address');
        if (addressInput) {
          addressInput.value = this.currentAddress;
        }
      },
      (err) => {
        this.showToast('No se pudo obtener tu ubicación GPS. Elegí tu barrio en la lista.', 'warn');
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  }

  setOnlyInRange(checked) {
    this.onlyInRange = Boolean(checked);
    localStorage.setItem('godmarket_only_in_range', this.onlyInRange ? 'true' : 'false');
    const toggle = document.getElementById('toggle-filter-in-range');
    if (toggle) toggle.checked = this.onlyInRange;
    this.renderStoresCards();
    this.renderProducts();
    if (this.onlyInRange) {
      this.showToast('Mostrando solo locales con envío a tu zona', 'info');
    } else {
      this.showToast('Mostrando todos los locales del marketplace', 'info');
    }
  }

  renderStories() {
    const container = document.getElementById('stories-slider');
    if (!container) return;
    const storiesSection = container.closest('.stories-section');
    const hasCatalog = window.productManager.getAllBusinesses().length > 0 ||
      window.productManager.getAllProducts().length > 0;
    if (storiesSection) storiesSection.hidden = !hasCatalog;

    const stories = [
      { id: 'cafeterias', name: 'Cafeterías', icon: 'coffee', category: 'todos' },
      { id: 'desayunos', name: 'Desayunos', icon: 'croissant', category: 'desayunos' },
      { id: 'boxes', name: 'Boxes Regalo', icon: 'gift', category: 'boxes' },
      { id: 'healthy', name: 'Brunch', icon: 'leaf', category: 'brunch' },
      { id: 'bebidas', name: 'Café y Té', icon: 'drinks', category: 'meriendas' },
      { id: 'pasteleria', name: 'Todo el menú', icon: 'patisserie', category: 'todos' }
    ];

    container.innerHTML = stories.map(s => {
      const isActive = this.activeStoryId
        ? this.activeStoryId === s.id
        : (s.category === this.currentCategory && (s.id === 'cafeterias' ? this.currentCategory === 'todos' : true));
      return `
        <button type="button" class="story-bubble ${isActive ? 'active' : ''}"
                aria-pressed="${isActive}"
                onclick="window.app.handleCategoryClick('${s.id}')"
                title="${s.name}">
          <span class="story-ring">
            <span class="story-avatar-inner">${this.icon(s.icon, 23)}</span>
          </span>
          <span class="story-label">${s.name}</span>
        </button>
      `;
    }).join('');
  }

  handleCategoryClick(id) {
    this.playSound('tap');
    this.activeStoryId = id;
    this.selectedBusiness = 'todos';

    const categoryByStory = {
      cafeterias: 'todos',
      desayunos: 'desayunos',
      healthy: 'brunch',
      bebidas: 'meriendas',
      pasteleria: 'todos',
      boxes: 'boxes'
    };
    this.currentCategory = categoryByStory[id] || id || 'todos';
    this.renderStories();
    this.renderBusinessesSlider();
    this.renderBusinessSpotlight();
    this.renderProducts();

    if (id === 'cafeterias') {
      const cafSec = document.getElementById('cafeterias-section') || document.querySelector('.cafeterias-god-section') || document.querySelector('.stores-py-section');
      if (cafSec) cafSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      const prodSec = document.getElementById('products-section-container');
      if (prodSec) prodSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  toggleSideMenu() {
    const drawer = document.getElementById('side-menu-drawer');
    if (drawer) {
      const opening = !drawer.classList.contains('active');
      drawer.classList.toggle('active');
      if (opening) this.playSound('open');
    }
  }

  openProfileModal() {
    this.openModal('profile-modal');
  }

  openFavorites() {
    if (this.favorites && this.favorites.length > 0) {
      this.currentCategory = 'favoritos';
      this.selectedBusiness = 'todos';
      this.renderCategories();
      this.renderStories();
      this.renderBusinessSpotlight();
      this.renderProducts();
      this.showToast(`Mostrando tus ${this.favorites.length} favoritos`, 'info');
      const prodSec = document.getElementById('products-section-container');
      if (prodSec) prodSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      this.showToast('Tocá el corazón en cualquier producto para guardarlo en favoritos.', 'info');
    }
  }

  focusSearch() {
    const searchInput = document.getElementById('main-search-input');
    if (searchInput) {
      searchInput.focus();
      searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  goHome() {
    this.setDesktopNavActive('home');
    this.setBusiness('todos');
    this.setCategory('todos');
    this.searchQuery = '';
    const input = document.getElementById('main-search-input');
    if (input) input.value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  showAllStores() {
    this.setBusiness('todos');
    const cafSec = document.getElementById('cafeterias-section') || document.querySelector('.cafeterias-god-section');
    const hasBusinesses = window.productManager.getAllBusinesses().length > 0;
    const target = hasBusinesses ? cafSec : document.getElementById('products-section-container');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  filterCafeterias() {
    this.setDesktopNavActive('cafeterias');
    this.showAllStores();
  }

  setDesktopNavActive(navKey) {
    document.querySelectorAll('.desktop-nav-link').forEach(link => {
      link.classList.toggle('active', link.dataset.desktopNav === navKey);
    });
  }

  switchDeliveryType(type) {
    window.cartManager.setDeliveryType(type);
    document.querySelectorAll('.side-delivery-btn, .side-delivery-tab, .delivery-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.type === type);
    });
    this.updateDeliveryUI(type);
    this.playSound('tap');
    this.showToast(type === 'delivery' ? 'Modalidad: Envío a domicilio por vendedor' : 'Modalidad: Retiro en local', 'info');
  }

  renderFilterChips() {
    const container = document.getElementById('filter-chips-slider');
    if (!container) return;
    const hasBusinesses = window.productManager.getAllBusinesses().length > 0;
    container.hidden = !hasBusinesses;

    const filters = [
      { id: 'all', label: 'Todos los locales', icon: 'grid' },
      { id: 'open', label: 'Abiertos ahora', icon: 'clock' },
      { id: 'promo', label: '0% Servicio', icon: 'award' },
      { id: 'inRange', label: 'En tu zona', icon: 'delivery' },
      { id: 'near', label: 'Más cercanos', icon: 'map-pin' },
      { id: 'freeShipping', label: 'Envío bonificado', icon: 'gift' }
    ];

    container.innerHTML = filters.map(f => `
      <button type="button" class="filter-chip-py ${this.currentFilter === f.id ? 'active' : ''}" 
              onclick="window.app.setFilter('${f.id}')">
        ${this.icon(f.icon, 14)}
        <span>${f.label}</span>
      </button>
    `).join('');
  }

  setFilter(filterId) {
    this.currentFilter = filterId;
    this.playSound('tap');
    this.renderFilterChips();
    this.renderStoresCards();
    this.renderProducts();
  }

  renderStoresCards() {
    const container = document.getElementById('stores-py-grid');
    if (!container) return;

    const totalAll = window.productManager.getAllBusinesses().length;
    const section = container.closest('.cafeterias-god-section');
    if (section) section.hidden = totalAll === 0;

    if (totalAll === 0) {
      container.innerHTML = '';
      return;
    }

    const businesses = window.productManager.getBusinessesFiltered(this.currentFilter, this.userCoords, this.onlyInRange);

    if (businesses.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 36px 20px; color: var(--cream-muted); background: var(--green-card); border-radius: 16px; border: 1px dashed rgba(200,169,106,0.28);">
          <div class="gm-empty-icon-circle">${this.icon('delivery', 26)}</div>
          <h4 style="color: var(--cream); font-size: 1.08rem; margin-bottom: 6px;">No hay cafeterías disponibles en tu radio de entrega</h4>
          <p style="font-size: 0.84rem; max-width: 380px; margin: 0 auto 16px auto; line-height: 1.45;">
            Actualmente ningún local con este filtro llega a tu dirección (${this.escapeHTML(this.currentAddress || 'Garín y alrededores')}). Podés desactivar el filtro de cobertura o cambiar tu ubicación.
          </p>
          <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
            <button class="btn-primary" onclick="window.app.setOnlyInRange(false); window.app.setFilter('all');" style="width: auto; padding: 9px 18px; font-size: 0.82rem;">
              Ver todos los locales
            </button>
            <button class="btn-secondary" onclick="window.app.openAddressModal()" style="width: auto; padding: 9px 18px; font-size: 0.82rem;">
              ${this.icon('map-pin', 14)}
              <span>Cambiar ubicación</span>
            </button>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = businesses.map(b => {
      const openStatus = window.productManager.getBusinessOpenStatus
        ? window.productManager.getBusinessOpenStatus(b)
        : { isOpenNow: b.isOpen !== false, scheduleStatus: b.isOpen === false ? 'manual_paused' : 'open', nextOpenLabel: null, currentCloseLabel: null };
      const isOpen = openStatus.isOpenNow;
      const closedBadgeText = openStatus.nextOpenLabel
        ? `Abre ${this.escapeHTML(openStatus.nextOpenLabel)} · Programá`
        : 'Cerrado · Programá';
      const reachBadge = !isOpen
        ? `<div class="cafeteria-reach-overlay is-closed">${this.icon('clock', 12)}<span>${closedBadgeText}</span></div>`
        : (b.inDeliveryRange
          ? `<div class="cafeteria-reach-overlay in-range">${this.icon('delivery', 12)}<span>En tu zona</span></div>`
          : `<div class="cafeteria-reach-overlay out-range">${this.icon('store', 12)}<span>Solo retiro</span></div>`);
      const isPromo = window.productManager.isBusinessPromoActive
        ? window.productManager.isBusinessPromoActive(b)
        : Boolean(b.isPromoActive);
      const promoBadgeHtml = isPromo
        ? `<div class="cafeteria-promo-float-badge"><span class="promo-dot"></span><span>Precio de local · 0% servicio</span></div>`
        : '';
      const distLabel = this.formatDistanceLabel(b.computedDistanceKm !== null && b.computedDistanceKm !== undefined ? b.computedDistanceKm : parseFloat(b.distance));
      const ratingBadge = Number(b.reviews || 0) > 0 && Number(b.rating || 0) > 0
        ? `<span class="gm-inline-label" style="color: var(--primary); font-weight: 700;">${this.icon('star-filled', 11)} ${Number(b.rating).toFixed(1)} (${b.reviews})</span>`
        : '';
      const capacityLabel = b.dailySlotsRemaining !== null && b.dailySlotsRemaining !== undefined
        ? (b.dailySlotsRemaining === 0
          ? `<span style="color: var(--warning); font-weight: 600;">Cupo hoy completo</span>`
          : (b.dailySlotsRemaining <= 4 ? `<span style="color: var(--primary); font-weight: 600;">Quedan ${b.dailySlotsRemaining} cupos hoy</span>` : ''))
        : '';

      const coversCount = Array.isArray(b.covers) && b.covers.length > 1 ? b.covers.length : 0;
      const galleryPillHtml = coversCount > 1
        ? `<div class="cafeteria-gallery-count">${this.icon('camera', 11)}<span>${coversCount} fotos</span></div>`
        : '';

      return `
        <div class="cafeteria-god-card ${isOpen ? '' : 'is-store-closed'}" role="button" tabindex="0" aria-label="Ver menú de ${this.escapeHTML(b.name)}" onclick="window.app.setBusiness('${b.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" title="Ver menú de ${this.escapeHTML(b.name)}">
          <div class="cafeteria-card-img-wrap" style="position: relative;">
            <img class="cafeteria-card-img" src="${this.escapeHTML(this.safeImageUrl(b.cover, 'assets/images/lumiere_cafe.webp'))}" alt="${this.escapeHTML(b.name)}" loading="lazy">
            ${promoBadgeHtml}
            ${galleryPillHtml}
            ${reachBadge}
          </div>
          <div class="cafeteria-card-body">
            <h4 class="cafeteria-card-title">${this.escapeHTML(b.name)}</h4>
            <p class="cafeteria-card-sub">${this.escapeHTML(b.tagline)}</p>
            <div class="cafeteria-card-meta">
              ${ratingBadge ? `${ratingBadge}<span>·</span>` : ''}
              <span>${this.escapeHTML(distLabel || b.neighborhood || 'Garín')}</span>
              <span>·</span>
              <span>${capacityLabel || (isOpen ? `Radio ${b.deliveryRadiusKm || 5} km` : 'Acepta reservas')}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  renderBusinessesSlider() {
    const container = document.getElementById('businesses-slider');
    if (!container) return;

    const businesses = window.productManager.getAllBusinesses();

    if (businesses.length === 0) {
      container.innerHTML = `
        <div class="business-chip active" onclick="window.sellerPortal.chooseRole('vendedor')">
          <div class="business-chip-avatar">${this.icon('store', 16)}</div>
          <div class="business-chip-info">
            <span class="business-chip-name">Publicar mi local</span>
            <span class="business-chip-zone">Sumate a GOD MARKET</span>
          </div>
        </div>
      `;
      return;
    }

    let html = `
      <div class="business-chip ${this.selectedBusiness === 'todos' ? 'active' : ''}" role="button" tabindex="0"
           aria-pressed="${this.selectedBusiness === 'todos'}"
           onclick="window.app.setBusiness('todos')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}">
        <div class="business-chip-avatar">${this.icon('grid', 15)}</div>
        <div class="business-chip-info">
          <span class="business-chip-name">Todas (${businesses.length})</span>
          <span class="business-chip-zone">Marketplace</span>
        </div>
      </div>
    `;

    businesses.forEach(b => {
      const isActive = this.selectedBusiness === b.id;
      html += `
        <div class="business-chip ${isActive ? 'active' : ''}" role="button" tabindex="0"
             aria-pressed="${isActive}"
             onclick="window.app.setBusiness('${b.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}">
          <div class="business-chip-avatar">${this.avatarIcon(b.avatar, 16)}</div>
          <div class="business-chip-info">
            <span class="business-chip-name">${this.escapeHTML(b.name)}</span>
            <span class="business-chip-zone">${this.escapeHTML(b.neighborhood || 'Garín')}</span>
          </div>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  filterByBusiness(businessId) {
    this.setBusiness(businessId);
  }

  setBusiness(businessId) {
    this.selectedBusiness = businessId;
    if (businessId !== 'todos' && this.currentCategory === 'favoritos') {
      this.currentCategory = 'todos';
    }
    if (businessId && businessId !== 'todos') {
      try {
        const bizSessionKey = `godmarket_biz_visit_${businessId}`;
        if (!sessionStorage.getItem(bizSessionKey)) {
          sessionStorage.setItem(bizSessionKey, '1');
          fetch('/api/visits', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ businessId })
          }).catch(() => {});
        }
      } catch (_) {}
    }
    this.renderBusinessesSlider();
    this.renderBusinessSpotlight();
    this.renderStories();
    this.renderProducts();
    this.refreshIcons();

    // Scroll suave hacia los productos de la tienda
    const spotlight = document.getElementById('store-spotlight-container');
    if (spotlight && businessId !== 'todos') {
      spotlight.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  renderBusinessSpotlight() {
    const container = document.getElementById('store-spotlight-container');
    if (!container) return;

    if (this.selectedBusiness === 'todos') {
      container.innerHTML = '';
      container.style.display = 'none';
      return;
    }

    const business = window.productManager.getBusinessById(this.selectedBusiness);
    if (!business) {
      container.style.display = 'none';
      return;
    }

    const cleanBadge = this.cleanText(business.badge);
    const bLat = business.lat !== undefined ? business.lat : -34.42157;
    const bLng = business.lng !== undefined ? business.lng : -58.73665;
    const dist = calculateDistanceKm(this.userCoords.lat, this.userCoords.lng, bLat, bLng);
    const radius = business.deliveryRadiusKm || 5.0;
    const inRange = dist <= radius;
    const distText = this.formatDistanceLabel(dist);
    const deliveryFee = Number.isFinite(Number(business.deliveryFee))
      ? Number(business.deliveryFee)
      : window.cartManager.deliveryFee;
    const freeShippingFrom = Number.isFinite(Number(business.freeShippingFrom))
      ? Math.max(0, Number(business.freeShippingFrom))
      : 45000;
    const businessPhone = String(business.phone || business.whatsapp || '').trim();
    const canContactBusiness = businessPhone.replace(/\D/g, '').length >= 8;
    const contactPhone = canContactBusiness
      ? (window.formatWhatsAppPhone ? window.formatWhatsAppPhone(businessPhone, '') : businessPhone.replace(/\D/g, ''))
      : '5491169567843';
    const contactText = canContactBusiness
      ? `Hola ${business.name}, los contacto desde GOD MARKET por sus propuestas.`
      : `Hola GOD MARKET, necesito ayuda para contactar a ${business.name}.`;

    const coversList = Array.isArray(business.covers) && business.covers.length > 0
      ? business.covers.map(u => this.safeImageUrl(u, 'assets/images/lumiere_cafe.webp'))
      : [this.safeImageUrl(business.cover, 'https://images.unsplash.com/photo-1517433670267-08bbd4be890f?auto=format&fit=crop&w=800&q=80')];
    this._spotlightCovers = coversList;
    this._spotlightCoverIndex = 0;

    const coverGalleryMarkup = coversList.length > 1 ? `
      <div class="store-cover-carousel-wrap">
        <img id="store-spotlight-cover-img" class="store-profile-cover" src="${this.escapeHTML(coversList[0])}" alt="${this.escapeHTML(business.name)}">
        <button type="button" class="store-cover-nav prev" onclick="window.app.stepSpotlightCover(-1)" aria-label="Foto anterior">${this.icon('arrow-left', 16)}</button>
        <button type="button" class="store-cover-nav next" onclick="window.app.stepSpotlightCover(1)" aria-label="Siguiente foto">${this.icon('arrow-right', 16)}</button>
        <div class="store-cover-counter" id="store-cover-counter">1 / ${coversList.length}</div>
        <div class="store-cover-thumbs" id="store-cover-thumbs">
          ${coversList.map((src, idx) => `
            <button type="button" class="store-cover-thumb ${idx === 0 ? 'active' : ''}" onclick="window.app.setSpotlightCover(${idx})" aria-label="Ver foto ${idx + 1}">
              <img src="${this.escapeHTML(src)}" alt="Vista ${idx + 1}">
            </button>
          `).join('')}
        </div>
      </div>
    ` : `
      <img class="store-profile-cover" src="${this.escapeHTML(coversList[0])}" alt="${this.escapeHTML(business.name)}">
    `;

    const openStatus = window.productManager.getBusinessOpenStatus
      ? window.productManager.getBusinessOpenStatus(business)
      : { isOpenNow: business.isOpen !== false, scheduleStatus: business.isOpen === false ? 'manual_paused' : 'open', nextOpenLabel: null, currentCloseLabel: null };
    const spotlightOpenBadgeHtml = openStatus.isOpenNow
      ? `<span class="coverage-badge in-range">${this.icon('check-circle', 13)} Abierto ahora${openStatus.currentCloseLabel ? ` · hasta ${this.escapeHTML(openStatus.currentCloseLabel)} hs` : ''}</span>`
      : (openStatus.scheduleStatus === 'between_shifts' && openStatus.nextOpenLabel
        ? `<span class="coverage-badge out-range">${this.icon('clock', 13)} Entre turnos · Vuelve a abrir ${this.escapeHTML(openStatus.nextOpenLabel)} (podés programar)</span>`
        : `<span class="coverage-badge out-range">${this.icon('calendar', 13)} Cerrado ahora${openStatus.nextOpenLabel ? ` · Abre ${this.escapeHTML(openStatus.nextOpenLabel)}` : ''} · Podés programar</span>`);

    container.style.display = 'block';
    container.innerHTML = `
      <div class="store-profile-hero animate-fade">
        ${coverGalleryMarkup}
        <div class="store-profile-content">
          <div class="store-profile-avatar-wrap">${this.avatarIcon(business.avatar, 24)}</div>
          
          <div class="store-profile-header-actions">
            <button type="button" class="btn-close-store-view gm-inline-label" onclick="window.app.shareCurrentStoreLink('${this.escapeHTML(business.id)}')" title="Copiar enlace directo de esta tienda">
              ${this.icon('share', 13)}
              <span>Compartir</span>
            </button>
            <a href="https://wa.me/${contactPhone}?text=${encodeURIComponent(contactText)}"
               target="_blank" rel="noopener noreferrer" class="btn-chat-seller">
              ${this.icon('whatsapp', 15)}
              <span>${canContactBusiness ? 'Hablar con el local' : 'Contactar soporte'}</span>
            </a>
            <button class="btn-close-store-view gm-inline-label" onclick="window.app.setBusiness('todos')" title="Ver todas las pastelerías">
              ${this.icon('x', 13)}
              <span>Ver todas</span>
            </button>
          </div>

          <div style="margin-top: 14px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <h3 class="font-serif gm-inline-label" style="font-size: 1.4rem; margin-bottom: 2px;">
                <span>${this.escapeHTML(business.name)}</span>
              </h3>
              ${cleanBadge ? `<span class="store-spotlight-badge">${this.escapeHTML(cleanBadge)}</span>` : ''}
            </div>
            <p style="font-size: 0.84rem; color: var(--cream-muted); margin-bottom: 8px; line-height: 1.4;">
              ${this.escapeHTML(business.tagline)}
            </p>
            <div style="display: flex; align-items: center; gap: 10px; font-size: 0.76rem; color: var(--text-muted); flex-wrap: wrap;">
              <span class="gm-inline-label">${this.icon('map-pin', 13)} ${this.escapeHTML(business.address || business.neighborhood)}</span>
              <span>·</span>
              <span class="gm-inline-label">${this.icon('clock', 13)} ${this.escapeHTML(business.schedule || 'Horario a confirmar')}</span>
            </div>

            <!-- Badge dinámico de Cobertura, Estado, Calificación y Cupo -->
            <div style="margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap;">
              ${Number(business.reviews || 0) > 0 && Number(business.rating || 0) > 0
                ? `<span class="coverage-badge in-range" style="border-color: rgba(200,169,106,0.45); color: var(--primary); background: rgba(200,169,106,0.12);">${this.icon('star-filled', 13)} ${Number(business.rating).toFixed(1)} (${business.reviews} ${business.reviews === 1 ? 'reseña' : 'reseñas'})</span>`
                : ''}
              ${spotlightOpenBadgeHtml}
              ${business.dailySlotsRemaining !== null && business.dailySlotsRemaining !== undefined
                ? (business.dailySlotsRemaining === 0
                  ? `<span class="coverage-badge out-range">${this.icon('calendar', 13)} Cupo de hoy completo · Programá para mañana</span>`
                  : `<span class="coverage-badge in-range">${this.icon('package', 13)} Quedan ${business.dailySlotsRemaining} de ${business.dailyOrderLimit} cupos hoy</span>`)
                : ''}
              ${inRange
                ? `<span class="coverage-badge in-range">${this.icon('delivery', 13)} En tu zona (${this.escapeHTML(distText)} · Radio hasta ${radius} km)</span>`
                : `<span class="coverage-badge out-range">${this.icon('store', 13)} Fuera de radio (${this.escapeHTML(distText)} · Máx ${radius} km · Solo retiro)</span>`}
            </div>
          </div>

          <!-- Política de Envío y Horario de Corte -->
          <div class="store-profile-policy-box">
            ${this.icon('delivery', 18)}
            <div>
              <strong style="color: var(--cream);">Logística a cargo de ${this.escapeHTML(business.name)}:</strong>
              <div>El local coordina la entrega. Demora estimada: <strong>${this.escapeHTML(business.deliveryTime || 'a confirmar')}</strong>. Costo de envío: ${window.cartManager.formatCurrency(deliveryFee)}. Envío bonificado desde ${window.cartManager.formatCurrency(freeShippingFrom)}.${Number.isInteger(business.orderCutoffHour) ? ` <strong>Reservas para mañana hasta las ${String(business.orderCutoffHour).padStart(2, '0')}:00 hs.</strong>` : ''}</div>
              <div class="gm-inline-label" style="margin-top: 6px; font-size: 0.74rem; font-weight: 600; color: ${inRange ? 'var(--success)' : 'var(--danger)'};">
                ${inRange
                  ? `${this.icon('check-circle', 13)} Tu dirección está dentro del radio de entrega (${this.escapeHTML(distText)} / ${radius} km).`
                  : `${this.icon('alert', 13)} Tu dirección está fuera del radio (${this.escapeHTML(distText)} / ${radius} km). Disponible para retiro en local.`}
              </div>
            </div>
          </div>

          <!-- Reseñas Verificadas del Local -->
          <div id="store-verified-reviews-wrap" class="store-verified-reviews-wrap"></div>
        </div>
      </div>
    `;
    this.loadBusinessReviews(business.id);
  }

  stepSpotlightCover(delta) {
    if (!Array.isArray(this._spotlightCovers) || this._spotlightCovers.length <= 1) return;
    const len = this._spotlightCovers.length;
    const nextIdx = ((this._spotlightCoverIndex || 0) + delta + len) % len;
    this.setSpotlightCover(nextIdx);
  }

  setSpotlightCover(index) {
    if (!Array.isArray(this._spotlightCovers) || !this._spotlightCovers.length) return;
    const safeIdx = Math.max(0, Math.min(this._spotlightCovers.length - 1, Number(index) || 0));
    this._spotlightCoverIndex = safeIdx;
    const img = document.getElementById('store-spotlight-cover-img');
    if (img) img.src = this._spotlightCovers[safeIdx];
    const counter = document.getElementById('store-cover-counter');
    if (counter) counter.textContent = `${safeIdx + 1} / ${this._spotlightCovers.length}`;
    document.querySelectorAll('#store-cover-thumbs .store-cover-thumb').forEach((btn, i) => {
      btn.classList.toggle('active', i === safeIdx);
    });
    this.playSound('tap');
  }

  async loadBusinessReviews(businessId) {
    const wrap = document.getElementById('store-verified-reviews-wrap');
    if (!wrap || !businessId) return;
    try {
      const res = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/reviews`);
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !Array.isArray(data.reviews) || data.reviews.length === 0) {
        wrap.innerHTML = '';
        return;
      }
      wrap.innerHTML = `
        <div class="store-reviews-header">
          <span class="gm-inline-label" style="color: var(--primary); font-weight: 700; font-size: 0.8rem;">
            ${this.icon('star-filled', 14)}
            <span>Opiniones verificadas (${data.count || data.reviews.length})</span>
          </span>
        </div>
        <div class="store-reviews-strip">
          ${data.reviews.slice(0, 4).map(r => `
            <div class="store-review-card">
              <div class="store-review-top">
                <strong>${this.escapeHTML(r.customerName || 'Cliente')}</strong>
                <span class="store-review-stars">${'★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))}</span>
              </div>
              ${Array.isArray(r.tags) && r.tags.length > 0 ? `<div class="store-review-tags">${r.tags.slice(0, 3).map(t => `<span>${this.escapeHTML(t)}</span>`).join('')}</div>` : ''}
              ${r.comment ? `<p class="store-review-comment">“${this.escapeHTML(r.comment)}”</p>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    } catch (_) {}
  }

  renderCategories() {
    const categories = [
      { id: 'todos', name: 'Todo el menú', icon: 'grid' },
      { id: 'desayunos', name: 'Desayunos', icon: 'croissant' },
      { id: 'meriendas', name: 'Meriendas y té', icon: 'coffee' },
      { id: 'brunch', name: 'Brunch y salado', icon: 'leaf' },
      { id: 'boxes', name: 'Boxes regalo', icon: 'gift' }
    ];

    const container = document.getElementById('categories-slider');
    if (!container) return;

    container.innerHTML = categories.map(cat => `
      <div class="category-item ${this.currentCategory === cat.id ? 'active' : ''}" 
           onclick="window.app.setCategory('${cat.id}')">
        <div class="category-avatar">${this.icon(cat.icon, 22)}</div>
        <span class="category-name">${cat.name}</span>
      </div>
    `).join('');
  }

  setSort(sortMode) {
    this.currentSort = sortMode || 'featured';
    this.playSound('tap');
    this.renderProducts();
  }

  shareCurrentStoreLink(businessId) {
    const url = `${window.location.origin}/?tienda=${encodeURIComponent(businessId)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        this.playSound('copy');
        this.showToast('Link de la tienda copiado para compartir', 'success');
      }).catch(() => this.showToast('No se pudo copiar el link', 'warn'));
    }
  }

  setCategory(catId) {
    this.currentCategory = catId;
    const storyByCategory = {
      todos: 'cafeterias',
      desayunos: 'desayunos',
      brunch: 'healthy',
      meriendas: 'bebidas',
      boxes: 'boxes'
    };
    this.activeStoryId = storyByCategory[catId] || '';
    const navKeyByCategory = {
      todos: 'home',
      desayunos: 'desayunos',
      brunch: 'healthy',
      meriendas: 'bebidas',
      boxes: 'boxes'
    };
    this.setDesktopNavActive(navKeyByCategory[catId] || '');
    this.renderStories();
    this.renderCategories();
    this.renderProducts();
  }

  renderProducts() {
    const container = document.getElementById('products-section-container');
    if (!container) return;

    const effectiveCategory = this.currentCategory === 'favoritos' ? 'todos' : this.currentCategory;
    let products = window.productManager.search(this.searchQuery, this.selectedBusiness, effectiveCategory);

    if (this.currentCategory === 'favoritos') {
      products = products.filter(p => this.favorites.includes(p.id));
    }

    const filteredBusinesses = window.productManager.getBusinessesFiltered(this.currentFilter, this.userCoords, this.onlyInRange);
    const allowedBizIds = new Set(filteredBusinesses.map(b => b.id));
    if (this.selectedBusiness === 'todos' && (this.onlyInRange || this.currentFilter !== 'all')) {
      products = products.filter(p => allowedBizIds.has(p.businessId));
    }

    if (this.currentSort === 'price_asc') {
      products = [...products].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (this.currentSort === 'price_desc') {
      products = [...products].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }

    if (products.length === 0) {
      const totalInMarket = window.productManager.getAllProducts().length;
      if (totalInMarket === 0) {
        const totalBusinesses = window.productManager.getAllBusinesses().length;
        if (totalBusinesses === 0) {
          container.innerHTML = `
            <div class="marketplace-empty-state" style="text-align: center; padding: 44px 24px; color: var(--cream-muted); background: var(--green-card); border-radius: 20px; border: 1px dashed rgba(200,169,106,0.3); margin: 20px 0;">
              <div class="gm-empty-icon-circle">${this.icon('store', 28)}</div>
              <h3 style="color: var(--cream); font-size: 1.35rem; margin-bottom: 8px;">Todavía no hay locales publicados</h3>
              <p style="font-size: 0.88rem; max-width: 480px; margin: 0 auto 18px auto; line-height: 1.55; color: var(--cream-muted);">
                Cuando haya comercios disponibles en Garín y alrededores, vas a poder explorar sus propuestas desde acá.
              </p>
              <button class="btn-primary" onclick="window.sellerPortal.chooseRole('vendedor')" style="width: auto; padding: 11px 26px; font-size: 0.9rem; margin: 0 auto;">
                ${this.icon('store', 16)}
                <span>Sumar mi local</span>
              </button>
            </div>
          `;
          return;
        }
        container.innerHTML = `
          <div class="catalog-empty-state" style="text-align: center; padding: 44px 24px; color: var(--cream-muted); background: var(--green-card); border-radius: 20px; border: 1px dashed rgba(200,169,106,0.3); margin: 20px 0;">
            <div class="gm-empty-icon-circle">${this.icon('patisserie', 28)}</div>
            <h3 style="color: var(--cream); font-size: 1.35rem; margin-bottom: 8px;">La carta se está armando</h3>
            <p style="font-size: 0.88rem; max-width: 480px; margin: 0 auto 18px auto; line-height: 1.55; color: var(--cream-muted);">
              Pronto vas a encontrar acá las propuestas de los locales. ¿Tenés un negocio? Sumalo a GOD MARKET.
            </p>
            <button class="btn-primary" onclick="window.sellerPortal.chooseRole('vendedor')" style="width: auto; padding: 11px 26px; font-size: 0.9rem; margin: 0 auto;">
              ${this.icon('store', 16)}
              <span>Sumar mi local</span>
            </button>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div style="text-align: center; padding: 40px 20px; color: var(--text-muted);">
          <div class="gm-empty-icon-circle">${this.icon('search', 24)}</div>
          <h3 style="color: var(--cream); margin-bottom: 6px;">No encontramos resultados</h3>
          <p style="font-size: 0.85rem; color: var(--cream-muted);">Probá buscando otra pastelería, producto o cambiando de categoría.</p>
          <button class="btn-primary" onclick="window.app.setOnlyInRange(false); window.app.setFilter('all'); window.app.setBusiness('todos'); window.app.setCategory('todos');" style="margin: 16px auto 0; max-width: 240px; padding: 10px 18px; font-size: 0.85rem;">
            Ver todo el marketplace
          </button>
        </div>
      `;
      return;
    }

    // Si estamos viendo "todos" sin búsqueda y sin negocio específico seleccionado, agrupar por los negocios filtrados
    if (this.selectedBusiness === 'todos' && this.currentCategory === 'todos' && !this.searchQuery) {
      const businesses = filteredBusinesses;
      let html = '';

      businesses.forEach(b => {
        const bProducts = products.filter(p => p.businessId === b.id);
        if (bProducts.length > 0) {
          html += `
            <div class="section-container animate-fade store-section-block">
              <div class="section-header store-section-header">
                <div class="store-section-title-wrap">
                  <div class="store-section-icon">${this.avatarIcon(b.avatar, 20)}</div>
                  <div>
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                      <h3 class="section-title">${this.escapeHTML(b.name)}</h3>
                      <span class="store-mini-badge">${this.escapeHTML(b.neighborhood)}</span>
                    </div>
                    <p class="section-subtitle">
                      <span>${this.escapeHTML(b.tagline)}</span>
                      <span>·</span>
                      <span class="gm-inline-label">${this.icon('clock', 12)} ${this.escapeHTML(b.deliveryTime || 'Demora a confirmar')}</span>
                    </p>
                  </div>
                </div>
                <button class="btn-view-store" onclick="window.app.setBusiness('${b.id}')">
                  <span>Ver carta</span>
                  ${this.icon('arrow-right', 13)}
                </button>
              </div>
              <div class="products-grid">
                ${bProducts.map(p => this.renderProductCard(p, false)).join('')}
              </div>
            </div>
          `;
        }
      });
      container.innerHTML = html;
    } else {
      // Vista filtrada por negocio, categoría o búsqueda
      let title = "Resultados del marketplace";
      let subtitle = `${products.length} propuestas disponibles`;
      const showStoreMeta = this.selectedBusiness === 'todos';

      if (this.selectedBusiness !== 'todos') {
        const bObj = window.productManager.getBusinessById(this.selectedBusiness);
        if (bObj) {
          title = `Carta de ${this.escapeHTML(bObj.name)}`;
          subtitle = `${products.length} productos en ${this.escapeHTML(bObj.neighborhood)}`;
        }
      } else if (this.currentCategory !== 'todos') {
        const catMap = {
          desayunos: 'Desayunos sorpresa',
          meriendas: 'Meriendas y café de especialidad',
          brunch: 'Brunch y opciones saludables',
          boxes: 'Boxes de cumpleaños y regalo',
          favoritos: 'Tus favoritos guardados'
        };
        title = catMap[this.currentCategory] || 'Categoría';
      }

      container.innerHTML = `
        <div class="section-container animate-fade">
          <div class="section-header" style="flex-wrap: wrap; gap: 10px;">
            <div>
              <h3 class="section-title">${title}</h3>
              <p class="section-subtitle">${subtitle}</p>
            </div>
            <div class="catalog-sort-bar">
              <select class="catalog-sort-select" aria-label="Ordenar productos" onchange="window.app.setSort(this.value)">
                <option value="featured" ${this.currentSort === 'featured' ? 'selected' : ''}>Destacados</option>
                <option value="price_asc" ${this.currentSort === 'price_asc' ? 'selected' : ''}>Menor precio</option>
                <option value="price_desc" ${this.currentSort === 'price_desc' ? 'selected' : ''}>Mayor precio</option>
              </select>
              <span class="badge-count">${products.length}</span>
            </div>
          </div>
          <div class="products-grid">
            ${products.map(p => this.renderProductCard(p, showStoreMeta)).join('')}
          </div>
        </div>
      `;
    }
  }

  renderProductCard(product, showStoreMeta = true) {
    const isFav = this.favorites.includes(product.id);
    const b = window.productManager.getBusinessById(product.businessId);
    let reachInfo = '';
    if (b && showStoreMeta) {
      const bLat = b.lat !== undefined ? b.lat : -34.42157;
      const bLng = b.lng !== undefined ? b.lng : -58.73665;
      const dist = calculateDistanceKm(this.userCoords.lat, this.userCoords.lng, bLat, bLng);
      const inRange = dist <= (b.deliveryRadiusKm || 5.0);
      reachInfo = inRange
        ? `<span class="product-reach-pill in-range">${this.icon('delivery', 12)} En tu zona</span>`
        : `<span class="product-reach-pill out-range">${this.icon('store', 12)} Retiro</span>`;
    }
    const cleanTag = this.cleanText(product.tag);
    const isPromo = b ? window.productManager.isBusinessPromoActive(b) : Boolean(product.isPromoActive);
    const cartQty = window.cartManager && typeof window.cartManager.getQuantityForProduct === 'function'
      ? window.cartManager.getQuantityForProduct(product.id)
      : 0;
    const dietaryHtml = Array.isArray(product.dietaryTags) && product.dietaryTags.length > 0
      ? `<div class="product-dietary-row">${product.dietaryTags.slice(0, 3).map(t => `<span class="product-dietary-pill">${this.escapeHTML(t)}</span>`).join('')}</div>`
      : '';

    return `
      <div class="product-card ${cartQty > 0 ? 'in-cart' : ''}" onclick="window.app.openProductModal('${product.id}')">
        <div class="product-image-container">
          <img class="product-image" src="${this.escapeHTML(this.safeImageUrl(product.image, 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=800&q=80'))}" alt="${this.escapeHTML(product.name)}" loading="lazy"
               onerror="this.src='https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=800&q=80'">
          ${cleanTag ? `<div class="product-tag">${this.escapeHTML(cleanTag)}</div>` : ''}
          <button class="favorite-btn ${isFav ? 'active' : ''}" 
                  onclick="window.app.toggleFavorite('${product.id}', event)" 
                  aria-label="${isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}"
                  title="${isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}">
            ${this.icon(isFav ? 'heart-filled' : 'heart', 16)}
          </button>
        </div>
        <div class="product-content">
          ${showStoreMeta ? `
          <div class="product-card-meta-line">
            <div class="product-card-store-inline">
              ${this.avatarIcon(product.businessAvatar, 13)}
              <span>${this.escapeHTML(product.businessName || 'Pastelería')}</span>
            </div>
            ${reachInfo}
          </div>
          ` : ''}
          <h4 class="product-title">${this.escapeHTML(product.name)}</h4>
          <p class="product-desc-short">${this.escapeHTML(product.description)}</p>
          ${dietaryHtml}
          <div class="product-portion-tag">
            ${this.icon('utensils', 12)}
            <span>${this.escapeHTML(product.portion || '1 o 2 personas')}</span>
          </div>
          <div class="product-footer">
            <div>
              <div class="product-price">
                ${window.cartManager.formatCurrency(product.price)}
              </div>
              ${isPromo
                ? `<div class="product-promo-caption">Precio de local · 0% servicio</div>`
                : ''}
            </div>
            ${cartQty > 0 ? `
              <div class="card-inline-stepper" onclick="event.stopPropagation()">
                <button type="button" class="card-stepper-btn" onclick="window.app.decrementProductFromCard('${product.id}', event)" aria-label="Quitar una unidad">${this.icon('minus', 14)}</button>
                <span class="card-stepper-count">${cartQty}</span>
                <button type="button" class="card-stepper-btn" onclick="window.app.quickAddToCart('${product.id}', event)" aria-label="Sumar una unidad">${this.icon('plus', 14)}</button>
              </div>
            ` : `
              <button class="add-to-cart-btn" 
                      onclick="window.app.quickAddToCart('${product.id}', event)" 
                      aria-label="Agregar al carrito"
                      title="Agregar al carrito">
                ${this.icon('plus', 17)}
              </button>
            `}
          </div>
        </div>
      </div>
    `;
  }

  openProductModal(productId) {
    const product = window.productManager.getById(productId);
    if (!product) return;

    this.selectedProductForModal = product;
    document.getElementById('modal-product-img').src = this.safeImageUrl(product.image);
    document.getElementById('modal-product-title').textContent = product.name;
    document.getElementById('modal-product-price').textContent = window.cartManager.formatCurrency(product.price);

    const feePillEl = document.getElementById('modal-service-fee-pill');
    if (feePillEl) {
      const bizForPromo = window.productManager.getBusinessById(product.businessId);
      const promoState = bizForPromo
        ? window.productManager.getBusinessPromoState(bizForPromo)
        : null;
      const isPromo = promoState ? promoState.isPromoActive : Boolean(product.isPromoActive);
      const servicePercent = Math.round(promoState
        ? promoState.standardServiceFeeRate * 100
        : Number(product.serviceFeeRate || 0.2) * 100);
      feePillEl.innerHTML = isPromo
        ? `<span class="gm-inline-label" style="background:rgba(104,185,142,0.12);border:1px solid rgba(104,185,142,0.32);color:#9EE0BC;font-size:0.74rem;font-weight:600;padding:4px 11px;border-radius:999px;">${this.icon('award', 13)} Precio habitual de cafetería · Servicio ${servicePercent}% bonificado ($0)</span>`
        : `<span style="display:inline-flex;align-items:center;gap:5px;background:rgba(244,239,230,0.05);border:1px solid rgba(244,239,230,0.12);color:var(--cream-muted);font-size:0.73rem;font-weight:500;padding:4px 11px;border-radius:999px;">+ ${servicePercent}% cargo por servicio GOD MARKET en el carrito</span>`;
    }
    document.getElementById('modal-product-desc').textContent = product.description;
    document.getElementById('modal-product-portion').textContent = product.portion || 'Porción artesanal';

    const storeAvatar = document.getElementById('modal-store-avatar');
    const storeName = document.getElementById('modal-store-name');
    const storeZone = document.getElementById('modal-store-zone');
    if (storeAvatar) storeAvatar.innerHTML = this.avatarIcon(product.businessAvatar, 18);
    if (storeName) storeName.textContent = product.businessName || 'Pastelería Asociada';

    const b = window.productManager.getBusinessById(product.businessId);
    if (storeZone) {
      if (b) {
        const bLat = b.lat !== undefined ? b.lat : -34.42157;
        const bLng = b.lng !== undefined ? b.lng : -58.73665;
        const dist = calculateDistanceKm(this.userCoords.lat, this.userCoords.lng, bLat, bLng);
        const inRange = dist <= (b.deliveryRadiusKm || 5.0);
        const distLabel = this.formatDistanceLabel(dist);
        storeZone.innerHTML = `${this.escapeHTML(product.businessNeighborhood || 'Garín')} · <span style="color: ${inRange ? 'var(--success)' : 'var(--danger)'}; font-weight: 600;">${inRange ? `En tu zona (${this.escapeHTML(distLabel)})` : `Solo retiro (${this.escapeHTML(distLabel)})`}</span>`;
      } else {
        storeZone.textContent = product.businessNeighborhood || 'Garín';
      }
    }

    // Reset inputs
    document.getElementById('modal-qty-val').textContent = '1';
    const dedication = document.getElementById('modal-dedication');
    if (dedication) dedication.value = '';
    const signature = document.getElementById('modal-card-signature');
    if (signature) signature.value = '';
    const anonCheck = document.getElementById('modal-card-anonymous');
    if (anonCheck) anonCheck.checked = false;
    const note = document.getElementById('modal-note');
    if (note) note.value = '';

    // Manejo interactivo de Velita de Cumpleaños
    const candleBadge = document.getElementById('modal-candle-badge');
    const candleCheckbox = document.getElementById('modal-candle-checkbox');
    if (candleBadge) candleBadge.style.display = 'none';

    if (candleCheckbox) {
      candleCheckbox.checked = false;
      candleCheckbox.onchange = () => {
        if (candleBadge) {
          candleBadge.style.display = candleCheckbox.checked ? 'inline-flex' : 'none';
        }
        this.playSound(candleCheckbox.checked ? 'favorite' : 'tap');
        if (candleCheckbox.checked) {
          this.showToast("Velita de cumpleaños incluida sin cargo", 'success');
        }
      };
    }

    // Opciones de infusión / variantes (usa opciones definidas por el comercio o sugerencias de desayuno)
    const sellerOptions = Array.isArray(product.options) && product.options.length > 0 ? product.options : null;
    const defaultBreakfastOptions = ['desayunos', 'boxes', 'meriendas'].includes(product.category)
      ? ['Según descripción', 'Café con leche', 'Café americano', 'Jugo natural', 'Té en hebras', 'Mate cocido']
      : null;
    const optionList = sellerOptions || defaultBreakfastOptions;
    const optionGroup = document.getElementById('modal-flavor-group');
    const optionChipsWrap = document.getElementById('modal-flavor-chips');
    const hiddenFlavor = document.getElementById('modal-selected-flavor');
    const flavorBadge = document.getElementById('modal-flavor-badge');
    const flavorBadgeText = document.getElementById('modal-flavor-badge-text');

    if (optionList && optionChipsWrap) {
      if (optionGroup) optionGroup.style.display = 'block';
      optionChipsWrap.innerHTML = optionList.map((opt, idx) => `
        <button type="button" class="flavor-chip ${idx === 0 ? 'active' : ''}" data-flavor="${this.escapeHTML(opt)}">${this.escapeHTML(opt)}</button>
      `).join('');
      if (hiddenFlavor) hiddenFlavor.value = optionList[0];
      if (flavorBadge) flavorBadge.style.display = 'none';

      optionChipsWrap.querySelectorAll('.flavor-chip').forEach(chip => {
        chip.onclick = () => {
          optionChipsWrap.querySelectorAll('.flavor-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          this.playSound('tap');
          const val = chip.dataset.flavor || '';
          if (hiddenFlavor) hiddenFlavor.value = val;
          if (flavorBadge && flavorBadgeText) {
            const isDefault = val.toLowerCase().startsWith('según descripción');
            flavorBadge.style.display = isDefault ? 'none' : 'inline-flex';
            flavorBadgeText.textContent = val;
          }
        };
      });
    } else {
      if (optionGroup) optionGroup.style.display = 'none';
      if (hiddenFlavor) hiddenFlavor.value = '';
      if (flavorBadge) flavorBadge.style.display = 'none';
    }

    // Renderizar adicionales pagos opcionales del producto (taza, globo, jugo extra, etc.)
    const extrasGroup = document.getElementById('modal-extras-group');
    const extrasListEl = document.getElementById('modal-extras-list');
    const productExtras = Array.isArray(product.extras) ? product.extras.filter(ex => ex && ex.name) : [];
    if (extrasGroup && extrasListEl) {
      if (productExtras.length > 0) {
        extrasGroup.style.display = 'block';
        extrasListEl.innerHTML = productExtras.map((ex, idx) => `
          <label class="modal-extra-item">
            <input type="checkbox" class="modal-extra-checkbox" data-extra-name="${this.escapeHTML(ex.name)}" data-extra-price="${Number(ex.price) || 0}" onchange="window.app.handleModalExtraToggle(this)">
            <span class="modal-extra-name">${this.escapeHTML(ex.name)}</span>
            <span class="modal-extra-price">+${window.cartManager.formatCurrency(Number(ex.price) || 0)}</span>
          </label>
        `).join('');
      } else {
        extrasGroup.style.display = 'none';
        extrasListEl.innerHTML = '';
      }
    }

    // Mostrar bloque de tarjeta dedicatoria y velita en desayunos, boxes, tortas o si el local lo habilitó
    const allowGift = product.allowGiftCard !== false && ['desayunos', 'boxes', 'tortas', 'meriendas'].includes(product.category || 'desayunos');
    const giftBlock = document.getElementById('modal-gift-card-block');
    if (giftBlock) giftBlock.style.display = allowGift ? 'block' : 'none';
    const customSection = document.getElementById('modal-customization-options');
    if (customSection) customSection.style.display = 'block';
    this.updateModalGiftCardPreview();

    // Actualizar texto del botón con precio calculado
    this.updateModalAddButton(1);

    this.openModal('product-detail-modal');
  }

  getSelectedModalExtras() {
    const checkboxes = document.querySelectorAll('#modal-extras-list .modal-extra-checkbox:checked');
    return Array.from(checkboxes).map(cb => ({
      name: cb.dataset.extraName || '',
      price: Number(cb.dataset.extraPrice) || 0
    })).filter(ex => ex.name);
  }

  handleModalExtraToggle(checkbox) {
    if (checkbox && checkbox.closest('.modal-extra-item')) {
      checkbox.closest('.modal-extra-item').classList.toggle('is-selected', checkbox.checked);
    }
    this.playSound('tap');
    const qty = parseInt(document.getElementById('modal-qty-val')?.textContent || '1', 10) || 1;
    this.updateModalAddButton(qty);
  }

  updateModalGiftCardPreview() {
    const dedicationEl = document.getElementById('modal-dedication');
    const countEl = document.getElementById('modal-dedication-count');
    const sigRow = document.getElementById('modal-card-signature-row');
    const sigInput = document.getElementById('modal-card-signature');
    const anonCheck = document.getElementById('modal-card-anonymous');
    const previewBox = document.getElementById('modal-live-card-preview');
    const previewText = document.getElementById('modal-live-card-text');
    const previewSign = document.getElementById('modal-live-card-sign');

    const msg = dedicationEl ? dedicationEl.value : '';
    const trimmed = msg.trim();
    if (countEl) countEl.textContent = `${msg.length}/180`;
    if (sigInput) sigInput.disabled = Boolean(anonCheck && anonCheck.checked);

    if (trimmed.length > 0) {
      if (sigRow) sigRow.style.display = 'grid';
      if (previewBox) previewBox.style.display = 'block';
      if (previewText) previewText.textContent = `“${trimmed}”`;
      if (previewSign) {
        if (anonCheck && anonCheck.checked) {
          previewSign.textContent = '— De alguien muy especial (Anónimo)';
        } else if (sigInput && sigInput.value.trim()) {
          previewSign.textContent = `— Con cariño, ${sigInput.value.trim()}`;
        } else {
          previewSign.textContent = '';
        }
      }
    } else {
      if (sigRow) sigRow.style.display = 'none';
      if (previewBox) previewBox.style.display = 'none';
    }
  }

  decrementProductFromCard(productId, event) {
    if (event) event.stopPropagation();
    if (window.cartManager && typeof window.cartManager.decrementProduct === 'function') {
      window.cartManager.decrementProduct(productId);
      this.playSound('stepDown');
    }
  }

  confirmClearCart() {
    if (window.cartManager.getItemCount() === 0) return;
    if (confirm('¿Querés vaciar todos los productos de tu carrito?')) {
      window.cartManager.clearCart();
      this.playSound('remove');
      this.showToast('Carrito vaciado', 'info');
    }
  }

  updateModalAddButton(qty) {
    const btn = document.getElementById('btn-add-modal-cart');
    if (!btn || !this.selectedProductForModal) return;
    const extrasSum = this.getSelectedModalExtras().reduce((sum, ex) => sum + (Number(ex.price) || 0), 0);
    const total = (Number(this.selectedProductForModal.price) + extrasSum) * qty;
    btn.innerHTML = `<span>Agregar al Pedido • ${window.cartManager.formatCurrency(total)}</span>`;
  }

  quickAddToCart(productId, event) {
    if (event) event.stopPropagation();
    const product = window.productManager.getById(productId);
    if (product) {
      window.cartManager.addItem(product, 1);
      this.playSound('addToCart');
      this.showToast(`${product.name} añadido al pedido`, 'success');
    }
  }

  updateCartItemQty(index, newQty) {
    const currentItem = window.cartManager.items[index];
    if (!currentItem) return;
    if (newQty <= 0) {
      this.playSound('remove');
    } else if (newQty > currentItem.quantity) {
      this.playSound('stepUp');
    } else {
      this.playSound('stepDown');
    }
    window.cartManager.updateQuantity(index, newQty);
  }

  removeCartItem(index) {
    this.playSound('remove');
    window.cartManager.removeItem(index);
  }

  updateCartUI() {
    const count = window.cartManager.getItemCount();
    const total = window.cartManager.getTotal();
    const subtotal = window.cartManager.getSubtotal();
    const serviceFee = window.cartManager.getServiceFee();
    const waivedServiceFee = window.cartManager.getWaivedServiceFee();
    const deliveryFee = window.cartManager.getEffectiveDeliveryFee();
    const serviceFeePercent = Math.round(window.cartManager.getStandardServiceFeeRate() * 100);
    const serviceFeeLabel = document.querySelector('#cart-service-fee-row > span:first-child');
    if (serviceFeeLabel) serviceFeeLabel.textContent = `Servicio GOD MARKET (${serviceFeePercent}%):`;

    // Floating pill bar
    const floatingBar = document.getElementById('floating-cart-bar');
    if (floatingBar) {
      if (count > 0) {
        floatingBar.classList.add('visible');
        floatingBar.style.display = 'flex';
        const floatingCountEl = document.getElementById('cart-floating-count');
        const floatingTotalEl = document.getElementById('cart-floating-total');
        if (floatingCountEl) floatingCountEl.textContent = count;
        if (floatingTotalEl) floatingTotalEl.textContent = window.cartManager.formatCurrency(total);
      } else {
        floatingBar.classList.remove('visible');
        floatingBar.style.display = 'none';
      }
    }

    // Badge in bottom nav & Desktop Header
    const navBadge = document.getElementById('nav-cart-badge');
    if (navBadge) {
      navBadge.textContent = count;
      navBadge.style.display = count > 0 ? 'inline-block' : 'none';
    }

    const headerBadge = document.getElementById('header-cart-badge');
    if (headerBadge) {
      headerBadge.textContent = count;
      headerBadge.style.display = count > 0 ? 'inline-block' : 'none';
    }

    const headerBagBadge = document.getElementById('header-bag-badge');
    if (headerBagBadge) {
      headerBagBadge.textContent = count;
      headerBagBadge.style.display = count > 0 ? 'flex' : 'none';
    }

    // Drawer de Carrito
    this.renderCartDrawerItems();
    this.renderCartFreeShippingBanner();
    this.renderCartUpsellSuggestions();

    const clearBtn = document.getElementById('btn-clear-cart');
    if (clearBtn) clearBtn.style.display = count > 0 ? 'inline-flex' : 'none';

    // Resúmenes de precio en Drawer y Checkout (Compatible con IDs y Clases)
    const subtotalEls = [
      document.getElementById('cart-drawer-subtotal'),
      ...document.querySelectorAll('.cart-calc-subtotal')
    ].filter(Boolean);
    subtotalEls.forEach(el => el.textContent = window.cartManager.formatCurrency(subtotal));

    const serviceFeeEl = document.getElementById('cart-drawer-service-fee');
    if (serviceFeeEl) {
      if (serviceFee === 0 && waivedServiceFee > 0) {
        serviceFeeEl.innerHTML = `<span style="text-decoration: line-through; opacity: 0.55; margin-right: 6px; font-weight: 400;">${window.cartManager.formatCurrency(waivedServiceFee)}</span><strong style="color: var(--success);">$0 bonificado</strong>`;
      } else if (serviceFee > 0 && waivedServiceFee > 0) {
        serviceFeeEl.innerHTML = `${window.cartManager.formatCurrency(serviceFee)} <small style="color: var(--success);">(-${window.cartManager.formatCurrency(waivedServiceFee)} bonif.)</small>`;
      } else {
        serviceFeeEl.textContent = window.cartManager.formatCurrency(serviceFee);
      }
    }

    const savingsNoteEl = document.getElementById('cart-promo-savings-note');
    if (savingsNoteEl) {
      if (waivedServiceFee > 0) {
        savingsNoteEl.style.display = 'flex';
        savingsNoteEl.innerHTML = `${this.icon('award', 16)}<span><strong>Servicio del ${serviceFeePercent}% bonificado:</strong> ahorrás <strong>${window.cartManager.formatCurrency(waivedServiceFee)}</strong> y pagás el mismo precio habitual del local.</span>`;
      } else {
        savingsNoteEl.style.display = 'none';
      }
    }

    const shippingEls = [
      document.getElementById('cart-drawer-shipping'),
      ...document.querySelectorAll('.cart-calc-delivery')
    ].filter(Boolean);
    shippingEls.forEach(el => {
      el.textContent = deliveryFee === 0 ? 'Sin cargo' : window.cartManager.formatCurrency(deliveryFee);
    });

    const totalEls = [
      document.getElementById('cart-drawer-total'),
      ...document.querySelectorAll('.cart-calc-total')
    ].filter(Boolean);
    totalEls.forEach(el => el.textContent = window.cartManager.formatCurrency(total));

    // Resumen en Modal de Checkout
    const checkoutCountEl = document.getElementById('checkout-summary-items-count');
    if (checkoutCountEl) {
      checkoutCountEl.textContent = `Tu pedido (${count} ${count === 1 ? 'producto' : 'productos'})`;
    }
    const checkoutTotalEl = document.getElementById('checkout-summary-total');
    if (checkoutTotalEl) {
      checkoutTotalEl.textContent = window.cartManager.formatCurrency(total);
    }
  }

  renderCartDrawerItems() {
    const list = document.getElementById('cart-drawer-items') || document.getElementById('cart-drawer-list');
    if (!list) return;

    const items = window.cartManager.items;
    const footer = document.querySelector('.cart-footer');

    if (items.length === 0) {
      list.innerHTML = `
        <div style="text-align: center; padding: 36px 16px; color: var(--text-muted);">
          <div class="gm-empty-icon-circle">${this.icon('bag', 26)}</div>
          <h4 style="font-size: 1.15rem; color: var(--cream); margin-bottom: 6px;">Tu carrito está vacío</h4>
          <p style="font-size: 0.85rem; color: var(--cream-muted); margin-bottom: 20px; line-height: 1.45;">Elegí alguno de nuestros desayunos, tortas o cafés para armar tu pedido.</p>
          <button type="button" class="btn-primary" onclick="window.app.closeModal('cart-drawer-modal'); window.scrollTo({top: 350, behavior: 'smooth'});" style="max-width: 220px; margin: 0 auto; padding: 11px 20px; font-size: 0.88rem;">
            Explorar la carta
          </button>
        </div>
      `;
      if (footer) footer.style.display = 'none';
      return;
    }

    if (footer) footer.style.display = 'block';

    list.innerHTML = items.map((item, idx) => {
      const unitPrice = window.cartManager.getItemUnitPrice
        ? window.cartManager.getItemUnitPrice(item)
        : Number(item.product.price || 0);
      const extrasHtml = Array.isArray(item.customization?.extras) && item.customization.extras.length > 0
        ? `<div class="cart-item-custom" style="color: var(--primary);">+ Extras: ${item.customization.extras.map(ex => `${this.escapeHTML(ex.name)} (${window.cartManager.formatCurrency(Number(ex.price) || 0)})`).join(', ')}</div>`
        : '';
      return `
      <div class="cart-item">
        <img class="cart-item-img" src="${this.escapeHTML(this.safeImageUrl(item.product.image))}" alt="${this.escapeHTML(item.product.name)}">
        <div class="cart-item-info">
          <div class="cart-item-store-tag gm-inline-label">${this.icon('store', 12)} <span>${this.escapeHTML(item.product.businessName || 'Pastelería')}${item.product.businessNeighborhood ? ' · ' + this.escapeHTML(item.product.businessNeighborhood) : ''}</span></div>
          <div class="cart-item-title">${this.escapeHTML(item.product.name)}</div>
          ${item.customization?.beverage ? `<div class="cart-item-custom">Infusión: ${this.escapeHTML(item.customization.beverage)}</div>` : ''}
          ${item.customization?.flavor ? `<div class="cart-item-custom">Opción: ${this.escapeHTML(item.customization.flavor)}</div>` : ''}
          ${extrasHtml}
          ${item.customization?.dedication ? `<div class="cart-item-custom">Tarjeta: "${this.escapeHTML(item.customization.dedication)}"${item.customization.isAnonymous ? ' (Anónimo)' : (item.customization.cardSignature ? ` — ${this.escapeHTML(item.customization.cardSignature)}` : '')}</div>` : ''}
          ${item.customization?.candle ? `<div class="cart-item-custom">Con velita de cumpleaños</div>` : ''}
          ${item.customization?.note ? `<div class="cart-item-custom">Nota: ${this.escapeHTML(item.customization.note)}</div>` : ''}
          <div class="cart-item-price">${window.cartManager.formatCurrency(unitPrice * item.quantity)}</div>
        </div>
        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
          <div class="quantity-stepper" style="transform: scale(0.86); transform-origin: right center;">
            <button class="stepper-btn" onclick="window.app.updateCartItemQty(${idx}, ${item.quantity - 1})" aria-label="Restar">${this.icon('minus', 14)}</button>
            <span class="stepper-value">${item.quantity}</span>
            <button class="stepper-btn" onclick="window.app.updateCartItemQty(${idx}, ${item.quantity + 1})" aria-label="Sumar">${this.icon('plus', 14)}</button>
          </div>
          <button type="button" onclick="window.app.removeCartItem(${idx})" class="gm-inline-label" style="background: none; border: none; font-size: 0.72rem; color: var(--danger); cursor: pointer; padding: 2px 4px;">
            ${this.icon('trash', 13)}
            <span>Quitar</span>
          </button>
        </div>
      </div>
    `;
    }).join('');
  }

  renderCartFreeShippingBanner() {
    const banner = document.getElementById('cart-free-shipping-banner');
    if (!banner || !window.cartManager || typeof window.cartManager.getVendorShippingProgress !== 'function') return;

    const progressList = window.cartManager.getVendorShippingProgress();
    if (!progressList.length) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }

    banner.style.display = 'flex';
    banner.innerHTML = progressList.map(v => `
      <div class="shipping-progress-item ${v.unlocked ? 'is-unlocked' : ''}">
        <div class="shipping-progress-top">
          <span class="gm-inline-label">
            ${this.icon(v.unlocked ? 'check-circle' : 'delivery', 14)}
            <span>${v.unlocked
              ? `<strong>¡Envío sin cargo desbloqueado</strong> en ${this.escapeHTML(v.businessName)}!`
              : `Te faltan <strong>${window.cartManager.formatCurrency(v.remaining)}</strong> en ${this.escapeHTML(v.businessName)} para envío sin cargo`}</span>
          </span>
        </div>
        <div class="shipping-progress-track">
          <div class="shipping-progress-fill" style="width: ${v.progressPct}%;"></div>
        </div>
      </div>
    `).join('');
  }

  renderCartUpsellSuggestions() {
    const container = document.getElementById('cart-upsell-section');
    if (!container) return;

    const items = window.cartManager.items;
    if (!items.length) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const inCartIds = new Set(items.map(i => i.product && i.product.id));
    const bizIds = new Set(items.map(i => i.product && i.product.businessId));
    const suggestions = window.productManager.getAllProducts()
      .filter(p => p && p.isAvailable !== false && bizIds.has(p.businessId) && !inCartIds.has(p.id))
      .slice(0, 3);

    if (!suggestions.length) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const openStatus = window.productManager.getBusinessOpenStatus
      ? window.productManager.getBusinessOpenStatus(business)
      : { isOpenNow: business.isOpen !== false, scheduleStatus: business.isOpen === false ? 'manual_paused' : 'open', nextOpenLabel: null, currentCloseLabel: null };
    const spotlightOpenBadgeHtml = openStatus.isOpenNow
      ? `<span class="coverage-badge in-range">${this.icon('check-circle', 13)} Abierto ahora${openStatus.currentCloseLabel ? ` · hasta ${this.escapeHTML(openStatus.currentCloseLabel)} hs` : ''}</span>`
      : (openStatus.scheduleStatus === 'between_shifts' && openStatus.nextOpenLabel
        ? `<span class="coverage-badge out-range">${this.icon('clock', 13)} Entre turnos · Vuelve a abrir ${this.escapeHTML(openStatus.nextOpenLabel)} (podés programar)</span>`
        : `<span class="coverage-badge out-range">${this.icon('calendar', 13)} Cerrado ahora${openStatus.nextOpenLabel ? ` · Abre ${this.escapeHTML(openStatus.nextOpenLabel)}` : ''} · Podés programar</span>`);

    container.style.display = 'block';
    container.innerHTML = `
      <div class="cart-upsell-title">
        ${this.icon('sparkles', 14)}
        <span>Completá tu desayuno del mismo local</span>
      </div>
      <div class="cart-upsell-row">
        ${suggestions.map(p => `
          <div class="cart-upsell-card">
            <img src="${this.escapeHTML(this.safeImageUrl(p.image))}" alt="${this.escapeHTML(p.name)}">
            <div class="cart-upsell-info">
              <div class="cart-upsell-name">${this.escapeHTML(p.name)}</div>
              <div class="cart-upsell-price">${window.cartManager.formatCurrency(p.price)}</div>
            </div>
            <button type="button" class="cart-upsell-add-btn" onclick="window.app.quickAddToCart('${p.id}', event)" aria-label="Sumar ${this.escapeHTML(p.name)}">
              ${this.icon('plus', 14)}
            </button>
          </div>
        `).join('')}
      </div>
    `;
  }

  renderOrderTicket(order) {
    if (!order) return;

    // Número de Orden
    const orderIdEl = document.getElementById('ticket-order-id');
    if (orderIdEl) orderIdEl.textContent = '#' + order.orderId;
    const orderScheduleLabel = document.getElementById('ticket-order-schedule-label');
    if (orderScheduleLabel) {
      orderScheduleLabel.textContent = order.deliveryType === 'pickup'
        ? 'Horario de retiro solicitado:'
        : 'Horario de entrega solicitado:';
    }
    const orderSchedule = document.getElementById('ticket-order-schedule');
    if (orderSchedule) orderSchedule.textContent = order.formData?.deliveryTime || 'A coordinar con el local';

    // Totales y cargo de servicio o bonificación.
    const ticketServiceRow = document.getElementById('ticket-service-fee-row');
    if (ticketServiceRow) {
      const oService = Number(order.serviceFee || 0);
      const oWaived = Number(order.waivedServiceFee || 0);
      const serviceFeePercent = Math.round(Number(order.standardServiceFeeRate || 0.2) * 100);
      if (oService === 0 && oWaived > 0) {
        ticketServiceRow.style.display = 'flex';
        ticketServiceRow.innerHTML = `<span>Servicio GOD MARKET (${serviceFeePercent}%):</span><strong style="color: var(--success);"><s style="opacity:0.55;font-weight:400;margin-right:4px;">${order.waivedServiceFeeFormatted || window.cartManager.formatCurrency(oWaived)}</s> $0 bonificado</strong>`;
      } else if (oService > 0) {
        ticketServiceRow.style.display = 'flex';
        ticketServiceRow.innerHTML = `<span>Servicio GOD MARKET (${serviceFeePercent}%):</span><strong style="color: var(--text-main);">${order.serviceFeeFormatted || window.cartManager.formatCurrency(oService)}</strong>`;
      } else {
        ticketServiceRow.style.display = 'none';
      }
    }

    const orderTotalEl = document.getElementById('ticket-order-total');
    if (orderTotalEl) orderTotalEl.textContent = order.totalFormatted;

    const transferAmountEl = document.getElementById('ticket-transfer-amount');
    if (transferAmountEl) transferAmountEl.textContent = order.totalFormatted;

    const cashAmountEl = document.getElementById('ticket-cash-amount');
    if (cashAmountEl) cashAmountEl.textContent = order.totalFormatted;

    // Resumen de Regalo Sorpresa en el ticket de confirmación
    const ticketGiftEl = document.getElementById('ticket-gift-summary');
    const gift = order.formData && order.formData.giftDetails && order.formData.giftDetails.isGift
      ? order.formData.giftDetails
      : null;
    if (ticketGiftEl) {
      if (gift) {
        ticketGiftEl.style.display = 'block';
        ticketGiftEl.innerHTML = `
          <div class="gm-inline-label" style="color: var(--primary); font-weight: 700; font-size: 0.78rem; margin-bottom: 5px;">
            ${this.icon('gift', 14)}
            <span>DESAYUNO REGALO SORPRESA</span>
          </div>
          <div style="font-size: 0.8rem; color: var(--cream); line-height: 1.5;">
            <div><strong>Recibe:</strong> ${this.escapeHTML(gift.recipientName || 'A confirmar')}${gift.recipientPhone ? ` · ${this.escapeHTML(gift.recipientPhone)}` : ''}</div>
            <div><strong>Aviso:</strong> ${gift.contactPreference === 'notify_recipient' ? 'Pueden escribirle sutilmente antes de llegar' : 'Sorpresa total (solo coordinan con vos)'}</div>
            ${gift.cardMessage ? `<div style="margin-top: 4px; font-style: italic; color: var(--cream-muted);">“${this.escapeHTML(gift.cardMessage)}” ${gift.isAnonymous ? '(Anónimo)' : (gift.cardSignature ? `— ${this.escapeHTML(gift.cardSignature)}` : '')}</div>` : ''}
          </div>
        `;
      } else {
        ticketGiftEl.style.display = 'none';
        ticketGiftEl.innerHTML = '';
      }
    }

    // Detalle de ítems con sanitización anti-XSS
    const itemsContainer = document.getElementById('ticket-items-list');
    if (itemsContainer && order.items) {
      itemsContainer.innerHTML = order.items.map(it => {
        const lineUnit = window.checkoutHandler?.getItemUnitPrice
          ? window.checkoutHandler.getItemUnitPrice(it)
          : Number(it.unitPrice ?? it.product.price ?? 0);
        const extrasLine = Array.isArray(it.customization?.extras) && it.customization.extras.length > 0
          ? `<div style="font-size: 0.74rem; color: var(--primary);">+ Extras: ${it.customization.extras.map(ex => this.escapeHTML(ex.name)).join(', ')}</div>`
          : '';
        return `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px dotted var(--border-light);">
          <div>
            <strong>${it.quantity}x</strong> ${this.escapeHTML(it.product.name)}
            ${it.customization?.beverage ? `<div style="font-size: 0.74rem; color: var(--text-muted);">Infusión: ${this.escapeHTML(it.customization.beverage)}</div>` : ''}
            ${it.customization?.flavor ? `<div style="font-size: 0.74rem; color: var(--text-muted);">Opción: ${this.escapeHTML(it.customization.flavor)}</div>` : ''}
            ${extrasLine}
            ${it.customization?.dedication ? `<div style="font-size: 0.74rem; color: var(--primary);">Tarjeta: "${this.escapeHTML(it.customization.dedication)}"${it.customization.isAnonymous ? ' (Anónimo)' : (it.customization.cardSignature ? ` — ${this.escapeHTML(it.customization.cardSignature)}` : '')}</div>` : ''}
          </div>
          <strong style="color: var(--text-main); margin-left: 10px;">${(lineUnit * it.quantity).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })}</strong>
        </div>
      `;
      }).join('');
    }

    // Mostrar sección de transferencia, mercado pago o de efectivo
    const transferBox = document.getElementById('ticket-transfer-details');
    const mpBox = document.getElementById('ticket-mp-details');
    const cashBox = document.getElementById('ticket-cash-details');
    const whatsappProofBtn = document.getElementById('ticket-whatsapp-proof-btn');
    const mpAmountEl = document.getElementById('ticket-mp-amount');
    if (mpAmountEl) mpAmountEl.textContent = order.totalFormatted;

    if (order.paymentMethod === 'transfer') {
      if (transferBox) transferBox.style.display = 'block';
      if (transferBox) {
        let paymentsToRender = Array.isArray(order.transferPayments) && order.transferPayments.length > 0
          ? order.transferPayments
          : [];
        if (paymentsToRender.length === 0 && Array.isArray(order.items) && window.checkoutHandler) {
          paymentsToRender = window.checkoutHandler.getTransferPayments({
            items: order.items,
            deliveryType: order.deliveryType || 'delivery',
            getServiceFeeRateForItem: (it) => window.cartManager ? window.cartManager.getServiceFeeRateForItem(it) : 0
          });
        }
        transferBox.innerHTML = `
          <div class="ticket-alias-header">${this.icon('bank', 15)} <span>Transferí a cada comercio:</span></div>
          ${window.checkoutHandler.renderTransferDetails(paymentsToRender, Number(order.serviceFee || 0))}
        `;
      }
      if (mpBox) mpBox.style.display = 'none';
      if (cashBox) cashBox.style.display = 'none';
      if (whatsappProofBtn) {
        whatsappProofBtn.href = order.proofWhatsappUrl;
        whatsappProofBtn.innerHTML = `
          ${this.icon('whatsapp', 18)}
          <span>Ya transferí, enviar comprobante</span>
        `;
      }
    } else if (order.paymentMethod === 'mercadopago') {
      if (transferBox) transferBox.style.display = 'none';
      if (mpBox) mpBox.style.display = 'block';
      if (cashBox) cashBox.style.display = 'none';
      if (whatsappProofBtn) {
        whatsappProofBtn.href = order.proofWhatsappUrl;
        whatsappProofBtn.innerHTML = `
          ${this.icon('whatsapp', 18)}
          <span>Ya pagué por Mercado Pago, enviar comprobante</span>
        `;
      }
    } else {
      if (transferBox) transferBox.style.display = 'none';
      if (mpBox) mpBox.style.display = 'none';
      if (cashBox) cashBox.style.display = 'block';
      if (whatsappProofBtn) {
        whatsappProofBtn.href = order.proofWhatsappUrl;
        whatsappProofBtn.innerHTML = `
          ${this.icon('whatsapp', 18)}
          <span>Consultar estado por WhatsApp</span>
        `;
      }
    }

    const reopenBtn = document.getElementById('ticket-reopen-whatsapp-btn');
    if (reopenBtn && order.whatsappUrl) {
      reopenBtn.href = order.whatsappUrl;
      reopenBtn.style.display = 'flex';
    }

    const webBtn = document.getElementById('ticket-web-whatsapp-btn');
    if (webBtn && order.whatsappWebUrl) {
      webBtn.href = order.whatsappWebUrl;
      webBtn.style.display = 'flex';
    }
  }

  copyOrderMessage() {
    const lastOrder = window.checkoutHandler?.lastOrder;
    if (!lastOrder || !lastOrder.rawMessage) {
      this.showToast("No hay datos del pedido para copiar", 'warn');
      return;
    }

    navigator.clipboard.writeText(lastOrder.rawMessage).then(() => {
      const btn = document.getElementById('btn-copy-full-order');
      if (btn) {
        btn.innerHTML = `${this.icon('check', 15)} <span>Mensaje del pedido copiado</span>`;
        setTimeout(() => {
          btn.innerHTML = `${this.icon('copy', 15)} <span>Copiar mensaje del pedido</span>`;
        }, 2000);
      }
      this.playSound('copy');
      this.showToast('Mensaje completo del pedido copiado', 'success');
    }).catch(() => {
      this.showToast('No se pudo acceder al portapapeles', 'warn');
    });
  }

  copyOrderId() {
    const orderIdEl = document.getElementById('ticket-order-id');
    const text = orderIdEl ? orderIdEl.textContent.trim() : '';
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('btn-copy-order');
      if (btn) {
        btn.innerHTML = `${this.icon('check', 13)} <span>Copiado</span>`;
        setTimeout(() => { btn.innerHTML = `${this.icon('copy', 13)} <span>Copiar</span>`; }, 2000);
      }
      this.playSound('copy');
      this.showToast(`${text} copiado al portapapeles`, 'success');
    });
  }

  copyAlias() {
    const alias = window.checkoutHandler?.getTransferPayments(window.cartManager || { items: [], deliveryType: 'pickup' })
      .find(payment => payment.transferAlias)?.transferAlias;
    if (!alias) return this.showToast('El comercio no configuró su alias.', 'warn');
    if (!navigator.clipboard) return this.showToast('El navegador no permite copiar al portapapeles.', 'warn');
    navigator.clipboard.writeText(alias).then(() => {
      this.playSound('copy');
      this.showToast(`Alias ${alias} copiado`, 'success');
    }).catch(() => this.showToast('No se pudo copiar el alias.', 'warn'));
  }

  copyTransferAlias(button) {
    const alias = button?.dataset.transferAlias || '';
    if (!alias) return this.showToast('El alias de este comercio no está disponible.', 'warn');
    if (!navigator.clipboard) return this.showToast('El navegador no permite copiar al portapapeles.', 'warn');
    navigator.clipboard.writeText(alias).then(() => {
      button.textContent = 'Copiado';
      setTimeout(() => { button.textContent = 'Copiar'; }, 2000);
      this.playSound('copy');
      this.showToast(`Alias ${alias} copiado`, 'success');
    }).catch(() => this.showToast('No se pudo copiar el alias.', 'warn'));
  }

  copyMPAlias() {
    const alias = this.paymentConfig.mercadoPagoAlias;
    if (!alias) return this.showToast('El alias de Mercado Pago no está configurado.', 'warn');
    if (!navigator.clipboard) return this.showToast('El navegador no permite copiar al portapapeles.', 'warn');
    navigator.clipboard.writeText(alias).then(() => {
      const btnTicket = document.getElementById('btn-copy-mp-alias-ticket');
      const btnForm = document.getElementById('btn-copy-mp-alias');
      if (btnTicket) {
        btnTicket.innerHTML = `${this.icon('check', 13)} <span>Copiado</span>`;
        setTimeout(() => { btnTicket.innerHTML = `${this.icon('copy', 13)} <span>Copiar</span>`; }, 2000);
      }
      if (btnForm) {
        btnForm.textContent = 'Copiado';
        setTimeout(() => { btnForm.textContent = 'Copiar'; }, 2000);
      }
      this.playSound('copy');
      this.showToast(`Alias MP ${alias} copiado`, 'success');
    }).catch(() => this.showToast('No se pudo copiar el alias.', 'warn'));
  }

  copyCVU(provider = 'bank') {
    const isMercadoPago = provider === 'mp';
    const cvu = isMercadoPago ? this.paymentConfig.mercadoPagoCvu : '';
    if (!cvu) return this.showToast('El número de cuenta no está configurado.', 'warn');
    if (!navigator.clipboard) return this.showToast('El navegador no permite copiar al portapapeles.', 'warn');
    navigator.clipboard.writeText(cvu).then(() => {
      const buttonIds = isMercadoPago
        ? ['btn-copy-mp-cvu-ticket']
        : ['btn-copy-cvu-ticket'];
      buttonIds.forEach(id => {
        const button = document.getElementById(id);
        if (!button) return;
        button.innerHTML = `${this.icon('check', 13)} <span>Copiado</span>`;
        setTimeout(() => { button.innerHTML = `${this.icon('copy', 13)} <span>Copiar</span>`; }, 2000);
      });
      this.playSound('copy');
      this.showToast(`CVU ${cvu} copiado`, 'success');
    }).catch(() => this.showToast('No se pudo copiar el número de cuenta.', 'warn'));
  }

  updateOrdersBadges() {
    const history = window.checkoutHandler?.getOrderHistory() || [];
    const count = history.length;
    
    ['header-orders-badge', 'nav-orders-badge'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        if (count > 0) {
          el.textContent = count > 99 ? '99+' : count;
          el.style.display = 'inline-block';
        } else {
          el.style.display = 'none';
        }
      }
    });
  }

  openOrdersHistoryModal() {
    this.renderOrdersHistoryList();
    this.openModal('orders-history-modal');
    this.syncOrdersHistoryStatuses();
    clearInterval(this._ordersHistoryPoll);
    this._ordersHistoryPoll = setInterval(() => {
      const modal = document.getElementById('orders-history-modal');
      if (!document.hidden && modal?.classList.contains('active')) {
        this.syncOrdersHistoryStatuses();
      }
    }, 30000);
  }

  async syncOrdersHistoryStatuses() {
    if (this._ordersHistorySyncing) return false;
    const history = window.checkoutHandler?.getOrderHistory() || [];
    if (!history.length) return true;
    this._ordersHistorySyncing = true;
    let updated = false;
    let successful = true;

    try {
      const statusResponses = await Promise.all(history.slice(0, 10).map(async order => {
        const legacyMultiOrder = !Array.isArray(order.serverOrders) &&
          Array.isArray(order.serverOrderIds) && order.serverOrderIds.length > 1;
        if (!['pendiente', 'en_preparacion', 'despachado', 'en_disputa'].includes(order.status || 'pendiente') &&
            !legacyMultiOrder) return null;
        const phone = (order.formData && order.formData.phone) || order.customerPhone || '';
        if (!phone) return null;

        if (!Array.isArray(order.serverOrders) || order.serverOrders.length === 0) {
          const businessNames = new Map();
          (order.items || []).forEach(item => {
            const businessId = item.product?.businessId || '';
            if (!businessNames.has(businessId)) {
              businessNames.set(businessId, item.product?.businessName || 'Comercio');
            }
          });
          const ids = Array.isArray(order.serverOrderIds) && order.serverOrderIds.length
            ? order.serverOrderIds
            : [order.orderId];
          order.serverOrders = ids.map((id, index) => ({
            id,
            businessName: Array.from(businessNames.values())[index] || 'Comercio',
            status: ids.length === 1 || index === 0 ? order.status || 'pendiente' : 'pendiente',
            deliveryType: order.deliveryType
          }));
          updated = true;
        }

        const statusOrderId = order.serverOrders[0]?.id || order.orderId;
        if (!statusOrderId) return null;
        try {
          const response = await fetch(`/api/orders/${encodeURIComponent(statusOrderId)}/status?phone=${encodeURIComponent(phone)}`);
          if (!response.ok) {
            successful = false;
            return null;
          }
          const data = await response.json();
          if (data?.success) {
            return { order, data };
          }
          successful = false;
          return null;
        } catch (error) {
          successful = false;
          console.warn(`No se pudo actualizar el estado del pedido ${statusOrderId}:`, error);
          return null;
        }
      }));

      statusResponses.filter(Boolean).forEach(({ order, data }) => {
        const statusUpdates = Array.isArray(data.orders) && data.orders.length
          ? data.orders
          : [{ orderId: data.orderId, status: data.status, dispute: data.dispute }];
        let latestDispute = null;
        statusUpdates.forEach((statusUpdate, index) => {
          const serverOrder = order.serverOrders.find(candidate => candidate.id === statusUpdate.orderId) ||
            (index === 0 ? order.serverOrders[0] : null);
          if (!serverOrder) return;
          if (statusUpdate.status && serverOrder.status !== statusUpdate.status) {
            serverOrder.status = statusUpdate.status;
            updated = true;
          }
          if (statusUpdate.reviewed && !order.reviewed) {
            order.reviewed = true;
            updated = true;
          }
          if (statusUpdate.dispute?.status) latestDispute = statusUpdate.dispute;
        });

        const aggregateStatus = aggregateOrderStatus(order.serverOrders.map(serverOrder => serverOrder.status));
        if (aggregateStatus !== order.status) {
          order.status = aggregateStatus;
          updated = true;
        }
        if (latestDispute && (
          order.disputeStatus !== latestDispute.status ||
          order.disputeResolutionNote !== (latestDispute.resolutionNote || '')
        )) {
          order.disputeStatus = latestDispute.status;
          order.disputeResolutionNote = latestDispute.resolutionNote || '';
          updated = true;
        }
      });

      if (updated) {
        try {
          localStorage.setItem('dulce_orders_history', JSON.stringify(history));
        } catch (error) {
          console.warn('No se pudo guardar el estado actualizado del pedido:', error);
        }
        this.renderOrdersHistoryList();
      }
      return successful;
    } finally {
      this._ordersHistorySyncing = false;
    }
  }

  async refreshOrdersHistory() {
    const button = document.getElementById('orders-refresh-button');
    if (button) button.disabled = true;
    try {
      const refreshed = await this.syncOrdersHistoryStatuses();
      this.showToast(
        refreshed ? 'Estados de pedidos actualizados.' : 'No se pudieron actualizar todos los pedidos. Revisá tu conexión.',
        refreshed ? 'success' : 'warn'
      );
    } finally {
      if (button) button.disabled = false;
    }
  }

  renderOrdersHistoryList() {
    const container = document.getElementById('orders-history-list');
    if (!container) return;

    const history = window.checkoutHandler?.getOrderHistory() || [];

    if (history.length === 0) {
      container.innerHTML = `
        <div class="orders-empty-state">
          <div class="gm-empty-icon-circle">${this.icon('package', 26)}</div>
          <h4 class="font-serif" style="font-size: 1.2rem; margin-bottom: 6px;">No tenés pedidos registrados</h4>
          <p style="font-size: 0.82rem; color: var(--cream-muted); margin-bottom: 16px; line-height: 1.45;">
            Cuando realices un pedido en GOD MARKET, quedará guardado automáticamente en este dispositivo para ver tu historial y comprobantes.
          </p>
          <button type="button" class="btn-primary" onclick="window.app.closeModal('orders-history-modal')" style="width: auto; padding: 9px 20px; margin: 0 auto; font-size: 0.85rem;">
            Explorar el catálogo
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = history.map(order => {
      const itemsSummary = (order.items || []).map(it => 
        `<strong>${it.quantity}x</strong> ${this.escapeHTML(it.product?.name || 'Delicia')}${it.customization?.flavor ? ` (${this.escapeHTML(it.customization.flavor)})` : ''}`
      ).join(', ');

      const dateStr = order.dateFormatted || (order.createdAt ? new Date(order.createdAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Reciente');

      const isPickup = order.formData?.address?.includes('Retiro') || order.formData?.address === 'Retiro en Tienda';
      const addressText = isPickup 
        ? `<span class="gm-inline-label">${this.icon('store', 13)} Retiro en tienda</span>`
        : `<span class="gm-inline-label">${this.icon('map-pin', 13)} ${this.escapeHTML(order.formData?.address || 'Envío a domicilio')}${order.formData?.zone ? ` (${this.escapeHTML(order.formData.zone)})` : ''}</span>`;

      const orderStatusLabels = {
        pendiente: { label: 'Pendiente de confirmación', icon: 'clock', color: '#D99B52' },
        en_preparacion: { label: 'En preparación', icon: 'chef', color: '#6FB4D8' },
        despachado: { label: order.deliveryType === 'pickup' ? 'Listo para retirar' : 'En camino', icon: 'delivery', color: '#B49EE0' },
        entregado: { label: 'Entregado', icon: 'check-circle', color: '#68B98E' },
        en_disputa: { label: 'En revisión de soporte', icon: 'alert', color: '#DF6B63' },
        reembolsado: { label: 'Reembolsado', icon: 'check-circle', color: '#68B98E' },
        disputa_cerrada: { label: 'Caso cerrado', icon: 'lock', color: '#899E93' }
      };
      const statusMeta = orderStatusLabels[order.status || 'pendiente'] || orderStatusLabels.pendiente;
      const progressSteps = [
        'Recibido',
        'Preparando',
        order.deliveryType === 'pickup' ? 'Listo para retirar' : 'En camino',
        order.deliveryType === 'pickup' ? 'Retirado' : 'Entregado'
      ];
      const currentProgress = ['pendiente', 'en_preparacion', 'despachado', 'entregado'].indexOf(order.status || 'pendiente');
      const progressMarkup = currentProgress >= 0
        ? `<ol class="order-progress" aria-label="Seguimiento del pedido">${progressSteps.map((step, index) => `
            <li class="order-progress-step ${index < currentProgress || order.status === 'entregado' ? 'is-complete' : ''} ${index === currentProgress && order.status !== 'entregado' ? 'is-current' : ''}">
              <span>${this.escapeHTML(step)}</span>
            </li>
          `).join('')}</ol>`
        : `<p class="order-progress-note">${order.status === 'en_disputa' ? 'El equipo de GOD MARKET está revisando este pedido.' : this.escapeHTML(statusMeta.label)}</p>`;
      const fulfillmentMarkup = (order.serverOrders || []).length > 1
        ? `<div class="order-fulfillment-list">${order.serverOrders.map(serverOrder => {
            const fulfillmentStatus = orderStatusLabels[serverOrder.status || 'pendiente'] || orderStatusLabels.pendiente;
            const statusLabel = serverOrder.status === 'despachado' && serverOrder.deliveryType === 'pickup'
              ? 'Listo para retirar'
              : fulfillmentStatus.label;
            return `<div class="order-fulfillment-row"><strong>${this.escapeHTML(serverOrder.businessName || 'Comercio')}</strong><span style="color:${fulfillmentStatus.color}">${this.escapeHTML(statusLabel)}</span></div>`;
          }).join('')}</div>`
        : '';

      return `
        <div class="order-history-card">
          <div class="order-history-header">
            <div>
              <div class="order-history-id" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span>#${this.escapeHTML(order.orderId)}</span>
                <span class="gm-inline-label" style="font-size: 0.7rem; font-weight: 600; color: ${statusMeta.color}; background: rgba(244,239,230,0.05); padding: 2px 9px; border-radius: 999px; border: 1px solid ${statusMeta.color}44;">${this.icon(statusMeta.icon, 12)} <span>${statusMeta.label}</span></span>
              </div>
              <div class="order-history-date gm-inline-label" style="margin-top: 4px;">${this.icon('calendar', 12)} <span>${dateStr}</span></div>
            </div>
            <button type="button" class="btn-order-delete" onclick="window.app.deleteOrderHistory('${this.escapeHTML(order.orderId)}')" title="Eliminar del historial" aria-label="Eliminar del historial">
              ${this.icon('trash', 14)}
            </button>
          </div>

          <div class="order-history-items-summary">
            <div style="font-size: 0.7rem; color: var(--text-muted); margin-bottom: 3px; text-transform: uppercase; font-weight: 600;">Productos</div>
            <div>${itemsSummary || 'Detalle del pedido'}</div>
            <div style="font-size: 0.74rem; color: var(--cream-muted); margin-top: 6px; border-top: 1px dashed var(--border-light); padding-top: 6px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              ${addressText} · <span class="gm-inline-label">${this.icon('clock', 12)} ${this.escapeHTML(order.formData?.deliveryTime || 'Horario coordinado')}</span>
            </div>
            ${progressMarkup}
            ${fulfillmentMarkup}
          </div>

          <div class="order-history-footer">
            <div>
              <span style="font-size: 0.69rem; color: var(--text-muted); display: block; text-transform: uppercase; font-weight: 600;">Total</span>
              <span class="order-history-total" style="color: var(--primary);">${order.totalFormatted || '$' + (order.total || 0)}</span>
            </div>

            <div class="order-history-actions">
              ${order.status === 'entregado' && !order.reviewed ? `
                <button type="button" class="btn-order-action btn-order-review" onclick="window.app.openReviewModal('${this.escapeHTML(order.orderId)}')" title="Calificar experiencia">
                  ${this.icon('star-filled', 14)} <span>Calificar</span>
                </button>
              ` : ''}
              <button type="button" class="btn-order-action btn-order-repeat" onclick="window.app.repeatOrder('${this.escapeHTML(order.orderId)}')" title="Volver a agregar estos productos al carrito">
                ${this.icon('repeat', 14)} <span>Repetir</span>
              </button>
              <button type="button" class="btn-order-action btn-order-ticket" onclick="window.app.viewOrderTicket('${this.escapeHTML(order.orderId)}')">
                ${this.icon('receipt', 14)} <span>Ticket</span>
              </button>
              <button type="button" class="btn-order-action btn-order-whatsapp" onclick="window.app.trackOrderWhatsApp('${this.escapeHTML(order.orderId)}')">
                ${this.icon('whatsapp', 14)} <span>WhatsApp</span>
              </button>
            </div>
            <div class="order-dispute-section">
              ${order.disputeStatus ? `
                <div class="dispute-badge dispute-badge-${order.disputeStatus}">
                  ${order.disputeStatus === 'abierta' ? 'Disputa abierta — GOD MARKET está revisando tu caso' : ''}
                  ${order.disputeStatus === 'en_revision' ? 'En revisión por GOD MARKET' : ''}
                  ${order.disputeStatus === 'reembolsada' ? 'Reembolso aprobado por GOD MARKET' : ''}
                  ${order.disputeStatus === 'rechazada' ? 'Disputa cerrada' : ''}
                </div>
              ` : `
                <button type="button" class="btn-dispute" onclick="window.app.openDisputeFlow('${window.app.escapeHTML ? window.app.escapeHTML(order.orderId) : order.orderId}')">
                  ${this.icon('alert', 14)} <span>Reportar un problema</span>
                </button>
              `}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  viewOrderTicket(orderId) {
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) {
      this.showToast("No se encontró la información del pedido", 'warn');
      return;
    }
    this.closeModal('orders-history-modal');
    this.renderOrderTicket(order);
    this.openModal('order-success-modal');
  }

  trackOrderWhatsApp(orderId) {
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) return;
    const name = order.formData?.fullName || '';
    const text = `Hola GOD MARKET, me comunico por mi pedido #${order.orderId}${name ? ` a nombre de ${name}` : ''}. Muchas gracias.`;
    const url = window.checkoutHandler.buildWhatsAppUrl(text);
    window.open(url, '_blank');
  }

  // ────────────────────────────────────────────────────────────
  // SISTEMA DE DISPUTAS Y REEMBOLSOS
  // ────────────────────────────────────────────────────────────

  openDisputeFlow(orderId) {
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) {
      this.showToast('No se encontró el pedido', 'warn');
      return;
    }

    if (order.disputeStatus) {
      const statusMap = {
        abierta: 'Tu disputa ya fue registrada. GOD MARKET está revisando tu caso.',
        en_revision: 'Tu caso está en revisión por GOD MARKET.',
        reembolsada: 'Tu reembolso ya fue aprobado.',
        rechazada: 'Esta disputa ya fue cerrada.'
      };
      this.showToast(statusMap[order.disputeStatus] || 'Ya existe una disputa para este pedido.', 'info');
      return;
    }

    const modal = document.getElementById('dispute-modal');
    if (!modal) {
      this.showToast('Error interno: modal no encontrado', 'error');
      return;
    }
    modal.dataset.orderId = orderId;
    const orderIdEl = document.getElementById('dispute-order-id');
    if (orderIdEl) orderIdEl.textContent = orderId;
    const totalEl = document.getElementById('dispute-order-total');
    if (totalEl) totalEl.textContent = order.totalFormatted || ('$' + (order.total || 0));
    this.openModal('dispute-modal');
  }

  async submitDispute(reason) {
    const modal = document.getElementById('dispute-modal');
    if (!modal) return;
    const orderId = modal.dataset.orderId;
    if (!orderId) return;

    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) return;
    if (reason === 'no_response') {
      const createdAt = Date.parse(order.createdAt || '');
      const waitingPeriod = 30 * 60 * 1000;
      if (order.status !== 'pendiente' || !Number.isFinite(createdAt) || Date.now() - createdAt < waitingPeriod) {
        this.showToast('Podés reportar falta de respuesta si el pedido sigue pendiente después de 30 minutos.', 'warn');
        return;
      }
    }

    const btn = document.getElementById('btn-submit-dispute');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Enviando...';
    }

    try {
      const relatedOrderIds = Array.isArray(order.serverOrderIds) && order.serverOrderIds.length
        ? order.serverOrderIds
        : [orderId];
      const res = await fetch('/api/orders/' + encodeURIComponent(relatedOrderIds[0]) + '/dispute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: order.formData?.fullName || order.customerName || '',
          customerPhone: order.formData?.phone || order.customerPhone || '',
          reason: reason || 'no_response',
          relatedOrderIds
        })
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo registrar la disputa.');
      }

      {
        try {
          const history = window.checkoutHandler.getOrderHistory();
          const idx = history.findIndex(o => o.orderId === orderId);
          if (idx >= 0) {
            history[idx].disputeStatus = 'abierta';
            history[idx].disputeId = (data.disputes || [data.dispute]).map(dispute => dispute?.id).filter(Boolean).join(', ');
            localStorage.setItem('dulce_orders_history', JSON.stringify(history));
          }
        } catch (e) {}

        this.closeModal('dispute-modal');
        this.renderOrdersHistoryList();

        const name = order.formData?.fullName || '';
        const reasonLabels = {
          no_response: 'El local no confirmó el pedido.',
          wrong_order: 'Recibí un pedido incorrecto.',
          quality_issue: 'Tuve un problema con la calidad del producto.',
          other: 'Necesito ayuda con otro problema.'
        };
        const waText = 'Hola GOD MARKET, necesito ayuda con mi pedido #' + orderId +
          (name ? ' a nombre de ' + name : '') + '. ' +
          (reasonLabels[reason] || 'Necesito ayuda con mi pedido.') +
          ' ID de caso: ' + (data.dispute?.id || 'N/A') + '. Por favor contáctenme.';
        const waUrl = window.checkoutHandler.buildWhatsAppUrl(waText);
        window.open(waUrl, '_blank');

        this.showToast('Disputa registrada. GOD MARKET te contactará pronto.', 'success');
      }
    } catch (err) {
      console.error('No se pudo registrar la disputa:', err);
      this.showToast(err.message || 'No se pudo registrar la disputa. Intentá nuevamente.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${this.icon('alert', 17)} <span>Reportar problema y contactar a GOD MARKET</span>`;
      }
    }
  }

  // ────────────────────────────────────────────────────────────
  // CENTRO LEGAL, PRIVACIDAD Y BOTÓN DE ARREPENTIMIENTO (LEY 24.240)
  // ────────────────────────────────────────────────────────────

  openLegalModal(tabId = 'terminos') {
    this.openModal('legal-modal');
    this.switchLegalTab(tabId);

    // Si se abre la pestaña de arrepentimiento, pre-cargar datos del último pedido
    if (tabId === 'arrepentimiento') {
      try {
        const history = window.checkoutHandler?.getOrderHistory() || [];
        const lastOrder = window.checkoutHandler?.lastOrder || (history.length > 0 ? history[0] : null);
        const orderInput = document.getElementById('revocation-order-id');
        const phoneInput = document.getElementById('revocation-phone');
        if (orderInput && !orderInput.value && lastOrder) {
          orderInput.value = lastOrder.orderId || '';
        }
        if (phoneInput && !phoneInput.value && lastOrder) {
          phoneInput.value = (lastOrder.formData && lastOrder.formData.phone) || lastOrder.customerPhone || '';
        }
      } catch (e) {}
    }
  }

  switchLegalTab(tabId) {
    const validTabs = ['terminos', 'privacidad', 'comercios', 'arrepentimiento'];
    const safeTab = validTabs.includes(tabId) ? tabId : 'terminos';

    document.querySelectorAll('.legal-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.legalTab === safeTab);
    });

    document.querySelectorAll('.legal-tab-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `legal-pane-${safeTab}`);
    });

    const bodyEl = document.querySelector('.legal-modal-body');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  async submitRevocationForm(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const orderIdInput = document.getElementById('revocation-order-id');
    const phoneInput = document.getElementById('revocation-phone');
    const reasonInput = document.getElementById('revocation-reason');
    const notesInput = document.getElementById('revocation-notes');
    const btn = document.getElementById('btn-submit-revocation');

    const orderId = orderIdInput ? orderIdInput.value.trim().toUpperCase() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const reason = reasonInput ? reasonInput.value : 'cancellation_revocation';
    const notes = notesInput ? notesInput.value.trim() : '';

    if (!orderId) {
      this.showToast('Por favor ingresá el número de orden (ej: ORD-1045)', 'warn');
      if (orderIdInput) orderIdInput.focus();
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Procesando revocación...';
    }

    try {
      const history = window.checkoutHandler?.getOrderHistory() || [];
      const localOrder = history.find(order => order.orderId === orderId);
      const relatedOrderIds = Array.isArray(localOrder?.serverOrderIds) && localOrder.serverOrderIds.length
        ? localOrder.serverOrderIds
        : [orderId];
      const res = await fetch('/api/orders/' + encodeURIComponent(relatedOrderIds[0]) + '/dispute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Cliente Solicitud Arrepentimiento',
          customerPhone: phone,
          reason: 'cancellation_revocation',
          relatedOrderIds
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo registrar la solicitud de revocación.');
      }

      // Guardar en historial local si existe la orden
      try {
        const idx = history.findIndex(o => o.orderId === orderId);
        if (idx >= 0) {
          history[idx].disputeStatus = 'en_revision';
          history[idx].disputeId = (data.disputes || [data.dispute]).map(dispute => dispute?.id).filter(Boolean).join(', ');
          history[idx].revocationRequested = true;
          localStorage.setItem('dulce_orders_history', JSON.stringify(history));
        }
      } catch (errHistory) {}

      this.closeModal('legal-modal');
      this.renderOrdersHistoryList();

      const waText = `Hola GOD MARKET, solicito Arrepentimiento / Revocación de Compra (Ley 24.240 y Res. 424/2020).\n- Pedido: #${orderId}\n- Teléfono: ${phone || 'No especificado'}\n- Motivo: ${reason}${notes ? `\n- Detalle: "${notes}"` : ''}\nPor favor confirmar la anulación y gestión de reintegro.`;
      const waUrl = window.checkoutHandler.buildWhatsAppUrl(waText);
      window.open(waUrl, '_blank');

      this.showToast('Solicitud registrada. Se abrió WhatsApp para confirmar la anulación.', 'success');
    } catch (err) {
      console.error('No se pudo registrar la revocación:', err);
      this.showToast(err.message || 'No se pudo registrar la solicitud. Intentá nuevamente.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${this.icon('undo', 16)} <span>Enviar solicitud de arrepentimiento y abrir mediación</span>`;
      }
    }
  }

  deleteOrderHistory(orderId) {
    if (confirm(`¿Deseás quitar la orden #${orderId} de este dispositivo?`)) {
      window.checkoutHandler?.deleteOrderFromHistory(orderId);
      this.renderOrdersHistoryList();
      this.updateOrdersBadges();
      this.showToast(`Pedido #${orderId} eliminado del historial`);
    }
  }

  openReviewModal(orderId) {
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) return;
    const orderInput = document.getElementById('review-order-id');
    const bizNameEl = document.getElementById('review-business-name');
    const commentEl = document.getElementById('review-comment');
    if (orderInput) orderInput.value = orderId;
    if (bizNameEl) {
      const bizName = order.items?.[0]?.product?.businessName || 'el local';
      bizNameEl.textContent = bizName;
    }
    if (commentEl) commentEl.value = '';
    document.querySelectorAll('#review-tags-picker .dietary-chip-btn').forEach(btn => btn.classList.remove('active'));
    this.setReviewStar(5);
    this.closeModal('orders-history-modal');
    this.openModal('review-modal');
  }

  setReviewStar(starValue) {
    const safeVal = Math.max(1, Math.min(5, Number(starValue) || 5));
    const input = document.getElementById('review-rating-value');
    if (input) input.value = String(safeVal);
    document.querySelectorAll('#review-stars-picker .review-star-btn').forEach(btn => {
      const n = Number(btn.dataset.star || 0);
      btn.classList.toggle('active', n <= safeVal);
    });
    this.playSound('tap');
  }

  async submitOrderReview(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const orderId = document.getElementById('review-order-id')?.value || '';
    const rating = parseInt(document.getElementById('review-rating-value')?.value || '5', 10);
    const comment = document.getElementById('review-comment')?.value.trim() || '';
    const tags = Array.from(document.querySelectorAll('#review-tags-picker .dietary-chip-btn.active'))
      .map(btn => btn.dataset.reviewTag)
      .filter(Boolean);
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order) return;

    const serverOrderId = order.serverOrders?.[0]?.id || order.serverOrderIds?.[0] || orderId;
    const phone = (order.formData && order.formData.phone) || order.customerPhone || '';
    const btn = document.getElementById('btn-submit-review');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Publicando...';
    }

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(serverOrderId)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, rating, comment, tags })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo publicar tu calificación.');
      }

      const history = window.checkoutHandler.getOrderHistory();
      const idx = history.findIndex(o => o.orderId === orderId);
      if (idx >= 0) {
        history[idx].reviewed = true;
        localStorage.setItem('dulce_orders_history', JSON.stringify(history));
      }
      window.productManager?.syncWithBackend?.();
      this.playSound('orderSuccess');
      this.closeModal('review-modal');
      this.showToast('¡Gracias por tu calificación verificada!', 'success');
    } catch (err) {
      this.playSound('error');
      this.showToast(err.message || 'No se pudo enviar la reseña.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${this.icon('check-circle', 16)} <span>Publicar calificación</span>`;
      }
    }
  }

  getArgentinaCurrentHour() {
    try {
      const hourStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Argentina/Buenos_Aires',
        hour: '2-digit',
        hour12: false
      }).format(new Date());
      return parseInt(hourStr, 10);
    } catch {
      return new Date().getHours();
    }
  }

  repeatOrder(orderId) {
    const order = window.checkoutHandler?.getOrderById(orderId);
    if (!order || !Array.isArray(order.items) || order.items.length === 0) {
      this.showToast('No encontramos productos para repetir en este pedido.', 'warn');
      return;
    }

    let addedCount = 0;
    let skippedCount = 0;
    order.items.forEach(item => {
      const fresh = item.product && window.productManager.getById(item.product.id);
      if (fresh && fresh.isAvailable !== false) {
        window.cartManager.addItem(fresh, Number(item.quantity) || 1, item.customization || {});
        addedCount += Number(item.quantity) || 1;
      } else {
        skippedCount += 1;
      }
    });

    if (addedCount === 0) {
      this.showToast('Estos productos ya no están disponibles en la carta actual.', 'warn');
      return;
    }

    this.playSound('addToCart');
    this.closeModal('orders-history-modal');
    this.openModal('cart-drawer-modal');
    this.showToast(
      skippedCount > 0
        ? `Agregamos ${addedCount} productos al carrito (${skippedCount} ya no estaban disponibles).`
        : `¡Listo! Agregamos ${addedCount} productos de tu pedido anterior al carrito.`,
      'success'
    );
  }

  setCheckoutGiftMode(isGift) {
    const flag = Boolean(isGift);
    const hidden = document.getElementById('checkout-is-gift');
    if (hidden) hidden.value = flag ? 'true' : 'false';

    document.querySelectorAll('.gift-mode-btn').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.giftMode === 'gift') === flag);
    });

    const giftSection = document.getElementById('checkout-gift-section');
    if (giftSection) giftSection.style.display = flag ? 'block' : 'none';

    const buyerHeading = document.getElementById('checkout-buyer-heading');
    if (buyerHeading) {
      buyerHeading.textContent = flag
        ? '1. Tus datos (quien compra y coordina)'
        : 'Tus datos de contacto';
    }

    // Si es regalo y algún ítem ya traía dedicatoria, pre-llenarla si la caja general está vacía
    if (flag) {
      const msgEl = document.getElementById('gift-card-message');
      const sigEl = document.getElementById('gift-card-signature');
      if (msgEl && !msgEl.value.trim()) {
        const itemWithCard = window.cartManager.items.find(i => i.customization && i.customization.dedication);
        if (itemWithCard) {
          msgEl.value = itemWithCard.customization.dedication;
          if (sigEl && itemWithCard.customization.cardSignature) {
            sigEl.value = itemWithCard.customization.cardSignature;
          }
        }
      }
      this.updateCheckoutGiftCardPreview();
    }

    this.playSound('tap');
  }

  syncGiftCoordUI() {
    document.querySelectorAll('.gift-coord-card').forEach(label => {
      const input = label.querySelector('input[type="radio"]');
      label.classList.toggle('active', Boolean(input && input.checked));
    });
    this.playSound('tap');
  }

  updateCheckoutGiftCardPreview() {
    const msgEl = document.getElementById('gift-card-message');
    const countEl = document.getElementById('gift-card-count');
    const sigEl = document.getElementById('gift-card-signature');
    const anonEl = document.getElementById('gift-card-anonymous');
    const previewBox = document.getElementById('checkout-gift-card-preview');
    const previewText = document.getElementById('checkout-gift-card-text');
    const previewSign = document.getElementById('checkout-gift-card-sign');

    const raw = msgEl ? msgEl.value : '';
    const trimmed = raw.trim();
    if (countEl) countEl.textContent = `${raw.length}/220`;
    if (sigEl) sigEl.disabled = Boolean(anonEl && anonEl.checked);

    if (trimmed.length > 0) {
      if (previewBox) previewBox.style.display = 'block';
      if (previewText) previewText.textContent = `“${trimmed}”`;
      if (previewSign) {
        if (anonEl && anonEl.checked) {
          previewSign.textContent = '— De alguien muy especial (Anónimo)';
        } else if (sigEl && sigEl.value.trim()) {
          previewSign.textContent = `— Con cariño, ${sigEl.value.trim()}`;
        } else {
          previewSign.textContent = '';
        }
      }
    } else if (previewBox) {
      previewBox.style.display = 'none';
    }
  }

  selectScheduleMode(mode, btn) {
    this._checkoutScheduleMode = mode;
    document.querySelectorAll('.time-quick-chips .time-chip').forEach(c => c.classList.remove('active'));
    if (btn) btn.classList.add('active');
    this.playSound('tap');

    const picker = document.getElementById('checkout-schedule-picker');
    const customDateWrap = document.getElementById('checkout-custom-date-wrap');
    const custTimeInput = document.getElementById('cust-time');

    if (mode === 'asap') {
      if (picker) picker.style.display = 'none';
      if (customDateWrap) customDateWrap.style.display = 'none';
      if (custTimeInput) {
        custTimeInput.value = 'Lo antes posible';
        custTimeInput.classList.remove('is-invalid');
      }
      this.updateCheckoutCoverageBanner();
      return;
    }

    if (picker) picker.style.display = 'block';
    if (customDateWrap) customDateWrap.style.display = mode === 'custom' ? 'block' : 'none';
    if (mode === 'custom') {
      const dateInput = document.getElementById('checkout-schedule-date');
      if (dateInput && !dateInput.value) {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
        dateInput.value = tomorrow.toISOString().slice(0, 10);
      }
    }
    this.syncScheduledTimeValue();
  }

  selectBreakfastSlot(btn) {
    document.querySelectorAll('#breakfast-slots-grid .slot-chip').forEach(c => c.classList.remove('active'));
    if (btn) btn.classList.add('active');
    this.playSound('tap');
    this.syncScheduledTimeValue();
  }

  syncScheduledTimeValue() {
    const mode = this._checkoutScheduleMode || 'tomorrow';
    const activeSlot = document.querySelector('#breakfast-slots-grid .slot-chip.active')?.dataset.slot || '09:00 a 10:30 hs';
    const custTimeInput = document.getElementById('cust-time');
    if (!custTimeInput) return;

    let dayLabel = 'Hoy';
    if (mode === 'tomorrow') {
      const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      dayLabel = `Mañana (${dd}/${mm})`;
    } else if (mode === 'custom') {
      const dateVal = document.getElementById('checkout-schedule-date')?.value;
      if (dateVal) {
        const [y, m, d] = dateVal.split('-');
        dayLabel = `${d}/${m}/${y}`;
      } else {
        dayLabel = 'Fecha a coordinar';
      }
    }

    custTimeInput.value = `${dayLabel} · ${activeSlot}`;
    custTimeInput.classList.remove('is-invalid');
    this.updateCheckoutCoverageBanner();
  }

  updateCheckoutCoverageBanner() {
    const banner = document.getElementById('checkout-coverage-banner');
    if (!banner || !window.cartManager) return;

    const businessesInCart = window.cartManager.getVendorsInCart()
      .map(v => window.productManager.getBusinessById(v.id))
      .filter(Boolean);

    const storeStates = businessesInCart.map(b => ({
      business: b,
      status: window.productManager.getBusinessOpenStatus
        ? window.productManager.getBusinessOpenStatus(b)
        : { isOpenNow: b.isOpen !== false, scheduleStatus: b.isOpen === false ? 'manual_paused' : 'open', nextOpenLabel: null }
    }));
    const betweenShiftsStores = storeStates.filter(s => !s.status.isOpenNow && s.status.scheduleStatus === 'between_shifts');
    const closedStores = storeStates.filter(s => !s.status.isOpenNow && s.status.scheduleStatus !== 'between_shifts');
    const fullTodayStores = businessesInCart.filter(b => b.dailySlotsRemaining === 0);
    const scheduleMode = this._checkoutScheduleMode || 'asap';
    const currentArgHour = this.getArgentinaCurrentHour();
    const pastCutoffStores = scheduleMode === 'tomorrow'
      ? businessesInCart.filter(b => Number.isInteger(b.orderCutoffHour) && currentArgHour >= b.orderCutoffHour)
      : [];
    const outOfRangeStores = window.cartManager.deliveryType === 'delivery'
      ? businessesInCart.filter(b => {
          const bLat = b.lat !== undefined ? b.lat : -34.42157;
          const bLng = b.lng !== undefined ? b.lng : -58.73665;
          const dist = calculateDistanceKm(this.userCoords.lat, this.userCoords.lng, bLat, bLng);
          return dist > (b.deliveryRadiusKm || 5.0);
        })
      : [];

    const alerts = [];
    if (betweenShiftsStores.length > 0 && scheduleMode === 'asap') {
      const detail = betweenShiftsStores
        .map(s => `${this.escapeHTML(s.business.name)}${s.status.nextOpenLabel ? ` (abre ${this.escapeHTML(s.status.nextOpenLabel)})` : ''}`)
        .join(', ');
      alerts.push(`
        <div class="checkout-alert-item">
          <div>
            <strong>${detail} está en pausa entre turnos.</strong>
            <span>Podés dejar tu pedido programado para el próximo turno de hoy o para mañana.</span>
          </div>
          <button type="button" class="checkout-alert-btn" onclick="window.app.selectScheduleMode('today', document.getElementById('chip-time-today'))">Programar hoy</button>
        </div>
      `);
    }
    if (closedStores.length > 0 && (scheduleMode === 'asap' || scheduleMode === 'today')) {
      const detail = closedStores
        .map(s => `${this.escapeHTML(s.business.name)}${s.status.nextOpenLabel ? ` (abre ${this.escapeHTML(s.status.nextOpenLabel)})` : ''}`)
        .join(', ');
      alerts.push(`
        <div class="checkout-alert-item">
          <div>
            <strong>${detail} está cerrado en este momento.</strong>
            <span>Podés dejar tu desayuno programado para mañana o la fecha que prefieras.</span>
          </div>
          <button type="button" class="checkout-alert-btn" onclick="window.app.selectScheduleMode('tomorrow', document.getElementById('chip-time-tomorrow'))">Programar mañana</button>
        </div>
      `);
    }
    if (fullTodayStores.length > 0 && (scheduleMode === 'asap' || scheduleMode === 'today')) {
      const names = fullTodayStores.map(b => this.escapeHTML(b.name)).join(', ');
      alerts.push(`
        <div class="checkout-alert-item">
          <div>
            <strong>${names} completó su cupo de producción de hoy.</strong>
            <span>Podés reservar tu desayuno para mañana o elegir otra fecha disponible.</span>
          </div>
          <button type="button" class="checkout-alert-btn" onclick="window.app.selectScheduleMode('tomorrow', document.getElementById('chip-time-tomorrow'))">Reservar mañana</button>
        </div>
      `);
    }
    if (pastCutoffStores.length > 0) {
      const detail = pastCutoffStores.map(b => `${this.escapeHTML(b.name)} (${String(b.orderCutoffHour).padStart(2, '0')}:00 hs)`).join(', ');
      alerts.push(`
        <div class="checkout-alert-item">
          <div>
            <strong>Pasó el horario de corte para mañana en ${detail}.</strong>
            <span>Podés confirmar disponibilidad por WhatsApp o elegir otra fecha posterior.</span>
          </div>
          <button type="button" class="checkout-alert-btn" onclick="window.app.selectScheduleMode('custom', document.getElementById('chip-time-custom-date'))">Elegir otra fecha</button>
        </div>
      `);
    }
    if (outOfRangeStores.length > 0 && this.currentAddress) {
      const names = outOfRangeStores.map(b => this.escapeHTML(b.name)).join(', ');
      alerts.push(`
        <div class="checkout-alert-item">
          <div>
            <strong>Tu ubicación actual (${this.escapeHTML(this.currentAddress)}) figura fuera del radio de envío de ${names}.</strong>
            <span>Podés cambiar la dirección abajo o pasar a Retiro en local sin cargo.</span>
          </div>
          <button type="button" class="checkout-alert-btn" onclick="window.app.switchDeliveryType('pickup')">Pasar a retiro</button>
        </div>
      `);
    }

    if (!alerts.length) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }

    banner.style.display = 'flex';
    banner.innerHTML = alerts.join('');
  }

  selectQuickTime(btn) {
    document.querySelectorAll('.time-chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    this.playSound('tap');
    const timeVal = btn.dataset.time;
    const input = document.getElementById('cust-time');
    if (input) {
      input.value = timeVal;
      input.classList.remove('is-invalid');
    }
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      if (modalId === 'cart-drawer-modal' || modalId === 'product-detail-modal' || modalId === 'checkout-modal') {
        this.playSound('open');
      }
      if (modalId === 'cart-drawer-modal' || modalId === 'checkout-modal') {
        this.updateCartUI();
      }
      if (modalId === 'checkout-modal') {
        this.updateTransferPaymentOption();
        // Configurar fecha mínima de hoy en el selector de fecha programada
        const schedDateInput = document.getElementById('checkout-schedule-date');
        if (schedDateInput) {
          const todayIso = new Date().toISOString().slice(0, 10);
          schedDateInput.min = todayIso;
        }
        // Si algún local del carrito está entre turnos o cerrado ahora, preseleccionar franja acorde
        const vendorStates = window.cartManager.getVendorsInCart().map(v => {
          const b = window.productManager.getBusinessById(v.id);
          return b && window.productManager.getBusinessOpenStatus
            ? window.productManager.getBusinessOpenStatus(b)
            : { isOpenNow: !b || b.isOpen !== false, scheduleStatus: 'open' };
        });
        const hasBetweenShifts = vendorStates.some(s => !s.isOpenNow && s.scheduleStatus === 'between_shifts');
        const hasClosedStore = vendorStates.some(s => !s.isOpenNow && s.scheduleStatus !== 'between_shifts');
        if (hasClosedStore) {
          this.selectScheduleMode('tomorrow', document.getElementById('chip-time-tomorrow'));
        } else if (hasBetweenShifts) {
          this.selectScheduleMode('today', document.getElementById('chip-time-today'));
        }
        this.updateCheckoutCoverageBanner();
        // Pre-cargar datos del cliente guardados en el teléfono
        try {
          const nameInput = document.getElementById('cust-name');
          const phoneInput = document.getElementById('cust-phone');
          const addressInput = document.getElementById('cust-address');
          const aptInput = document.getElementById('cust-apt');
          const zoneInput = document.getElementById('cust-zone');

          if (nameInput && !nameInput.value) {
            nameInput.value = localStorage.getItem('godmarket_user_name') || '';
          }
          if (phoneInput && !phoneInput.value) {
            phoneInput.value = localStorage.getItem('godmarket_user_phone') || '';
          }
          if (addressInput && !addressInput.value) {
            addressInput.value = localStorage.getItem('godmarket_user_address') || '';
          }
          if (aptInput && !aptInput.value) {
            aptInput.value = localStorage.getItem('godmarket_user_apt') || '';
          }
          if (zoneInput && !zoneInput.value) {
            zoneInput.value = localStorage.getItem('godmarket_user_zone') || '';
          }
        } catch (e) {}
      }
      modal.classList.add('active');
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
    if (modalId === 'orders-history-modal') {
      clearInterval(this._ordersHistoryPoll);
      this._ordersHistoryPoll = null;
    }
  }

  openAdminModalWithPin() {
    const savedPin = localStorage.getItem('dulce_admin_pin') || '1234';
    const entered = prompt('Ingresá el PIN de acceso para negocios (por defecto: 1234):');
    if (entered === savedPin) {
      if (window.adminManager && typeof window.adminManager.populateBusinessSelect === 'function') {
        window.adminManager.populateBusinessSelect();
      }
      this.openModal('admin-product-modal');
    } else if (entered !== null) {
      this.showToast('PIN incorrecto', 'error');
    }
  }

  safeImageUrl(value, fallback = 'assets/images/lumiere_cafe.webp') {
    if (typeof value !== 'string') return fallback;
    if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) return value;
    try {
      const url = new URL(value, window.location.origin);
      if (url.protocol !== 'https:' && url.origin !== window.location.origin) return fallback;
      return url.href;
    } catch {
      return fallback;
    }
  }

  escapeHTML(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  showToast(message, tone = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const cleanMessage = this.cleanText(String(message || ''));
    const iconName = tone === 'error' || tone === 'warn' ? 'alert'
      : tone === 'success' ? 'check-circle'
      : 'info';
    const iconColor = tone === 'error' ? 'var(--danger)'
      : tone === 'warn' ? 'var(--warning)'
      : tone === 'success' ? 'var(--success)'
      : 'var(--primary)';

    const toast = document.createElement('div');
    toast.className = `toast ${tone === 'error' ? 'error' : tone === 'success' ? 'success' : 'gold'}`;
    toast.innerHTML = `<span class="toast-icon" style="color:${iconColor};">${this.icon(iconName, 16)}</span><span>${this.escapeHTML(cleanMessage || String(message || ''))}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  /* =========================================================================
     MAPA INTERACTIVO Y CAPTURA DE DIRECCIÓN POR MARCADOR (LEAFLET / OSM)
     ========================================================================= */
  toggleMapPicker() {
    const mapContainer = document.getElementById('checkout-map-container');
    const toggleBtn = document.getElementById('btn-toggle-map');
    if (!mapContainer) return;

    const isVisible = mapContainer.style.display === 'block';
    if (isVisible) {
      mapContainer.style.display = 'none';
      if (toggleBtn) toggleBtn.innerHTML = `${this.icon('map', 14)} <span>Marcar en el mapa</span>`;
    } else {
      mapContainer.style.display = 'block';
      if (toggleBtn) toggleBtn.innerHTML = `${this.icon('x', 14)} <span>Ocultar mapa</span>`;

      this.initDeliveryMap();
      setTimeout(() => {
        if (this.deliveryMap) {
          this.deliveryMap.invalidateSize();
        }
      }, 200);

      const currentAddress = document.getElementById('cust-address')?.value.trim();
      const mapSearchInput = document.getElementById('map-search-input');
      if (currentAddress) {
        if (mapSearchInput) mapSearchInput.value = currentAddress;
        setTimeout(() => this.searchAddressOnMap(currentAddress), 350);
      }
    }
  }

  async searchAddressOnMap(query) {
    const input = document.getElementById('map-search-input');
    const addressInput = document.getElementById('cust-address');
    const searchQuery = (query || input?.value || addressInput?.value || '').trim();

    if (!searchQuery) {
      this.showToast('Escribí una calle o localidad para buscar en el mapa.', 'info');
      return;
    }

    const statusEl = document.getElementById('map-address-status');
    if (statusEl) statusEl.textContent = `Buscando "${searchQuery}" en el mapa...`;

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery + ', argentina')}&addressdetails=1&limit=3`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
      const results = await res.json();

      if (results && results.length > 0) {
        const first = results[0];
        const lat = parseFloat(first.lat);
        const lng = parseFloat(first.lon);

        if (this.deliveryMap && this.deliveryMarker) {
          this.deliveryMap.flyTo([lat, lng], 16, { duration: 1.2 });
          this.deliveryMarker.setLatLng([lat, lng]);
          this.reverseGeocode(lat, lng);
        }
      } else {
        if (statusEl) statusEl.textContent = `No se ubicó "${searchQuery}". Podés mover el marcador manualmente.`;
        this.showToast(`No se encontró "${searchQuery}". Mové el marcador o añadí la localidad.`, 'warn');
      }
    } catch (err) {
      console.error('Error al buscar dirección:', err);
      if (statusEl) statusEl.textContent = 'Mové el marcador manualmente sobre el mapa';
    }
  }

  initDeliveryMap() {
    if (this.deliveryMap) return;
    const mapEl = document.getElementById('delivery-map');
    if (!mapEl || typeof L === 'undefined') return;

    const defaultLat = (this.userCoords && typeof this.userCoords.lat === 'number') ? this.userCoords.lat : -34.42157;
    const defaultLng = (this.userCoords && typeof this.userCoords.lng === 'number') ? this.userCoords.lng : -58.73665;

    this.deliveryMap = L.map('delivery-map', {
      center: [defaultLat, defaultLng],
      zoom: 14,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(this.deliveryMap);

    const redPinSvg = `
      <div class="map-red-pin-wrapper">
        <svg viewBox="0 0 24 24" width="38" height="38" fill="#C8A96A" stroke="#0E1B16" stroke-width="1.2" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.4));">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
        </svg>
      </div>
    `;

    const redIcon = L.divIcon({
      className: 'custom-red-pin',
      html: redPinSvg,
      iconSize: [38, 38],
      iconAnchor: [19, 36]
    });

    this.deliveryMarker = L.marker([defaultLat, defaultLng], {
      draggable: true,
      icon: redIcon
    }).addTo(this.deliveryMap);

    this.deliveryMarker.on('dragend', () => {
      const pos = this.deliveryMarker.getLatLng();
      this.reverseGeocode(pos.lat, pos.lng);
    });

    this.deliveryMap.on('click', (e) => {
      this.deliveryMarker.setLatLng(e.latlng);
      this.reverseGeocode(e.latlng.lat, e.latlng.lng);
    });
  }

  locateUserGPS() {
    if (!navigator.geolocation) {
      this.showToast('Tu navegador no soporta geolocalización.', 'warn');
      return;
    }

    const statusEl = document.getElementById('map-address-status');
    if (statusEl) statusEl.textContent = 'Conectando con tu ubicación...';

    const onGeoSuccess = (pos) => {
      const { latitude, longitude } = pos.coords;
      if (this.deliveryMap && this.deliveryMarker) {
        this.deliveryMap.flyTo([latitude, longitude], 17, { duration: 1.2 });
        this.deliveryMarker.setLatLng([latitude, longitude]);
        this.reverseGeocode(latitude, longitude);
      }
    };

    const onGeoError = (err) => {
      console.warn('Geolocation error:', err);
      if (err.code === 1) {
        this.showToast('Permiso de ubicación no otorgado. Buscá tu calle escribiéndola arriba.', 'info');
        if (statusEl) statusEl.textContent = 'Permiso denegado. Escribí tu calle o mové el marcador.';
      } else {
        this.showToast('Ubicación GPS no detectada. Escribí tu calle en el buscador del mapa.', 'info');
        if (statusEl) statusEl.textContent = 'Escribí tu calle arriba o arrastrá el marcador.';
      }
    };

    navigator.geolocation.getCurrentPosition(onGeoSuccess, onGeoError, {
      enableHighAccuracy: false,
      timeout: 9000,
      maximumAge: 120000
    });
  }

  async reverseGeocode(lat, lng) {
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      this.saveUserCoords({ lat: parseFloat(Number(lat).toFixed(5)), lng: parseFloat(Number(lng).toFixed(5)) });
    }
    const statusEl = document.getElementById('map-address-status');
    if (statusEl) statusEl.textContent = 'Identificando calle y altura...';

    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
        headers: { 'Accept-Language': 'es' }
      });
      const data = await res.json();

      if (data && data.address) {
        const addr = data.address;
        const street = addr.road || addr.pedestrian || addr.street || addr.footway || '';
        const number = addr.house_number || '';
        const zone = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter || addr.city || '';

        let fullAddress = street;
        if (street && number) {
          fullAddress = `${street} ${number}`;
        } else if (!street) {
          fullAddress = data.display_name.split(',')[0];
        }

        const addressInput = document.getElementById('cust-address');
        const zoneInput = document.getElementById('cust-zone');

        if (addressInput && fullAddress) {
          addressInput.value = fullAddress;
          addressInput.classList.remove('is-invalid');
        }
        if (fullAddress) {
          this.currentAddress = fullAddress;
          this.saveUserCoords({
            lat: parseFloat(Number(lat).toFixed(5)),
            lng: parseFloat(Number(lng).toFixed(5))
          }, fullAddress);
          localStorage.setItem('godmarket_user_address', fullAddress);
          this.renderLocationBar();
        }
        if (zoneInput && zone) {
          zoneInput.value = zone;
        }

        if (statusEl) {
          statusEl.innerHTML = `<strong>Dirección tomada:</strong> ${this.escapeHTML(fullAddress)} ${zone ? `(${this.escapeHTML(zone)})` : ''}`;
        }
        this.showToast(`Dirección tomada: ${fullAddress}`, 'success');
      } else {
        if (statusEl) statusEl.textContent = 'Ubicación seleccionada en el mapa';
      }
    } catch (err) {
      console.warn('Error en reverse geocoding:', err);
      if (statusEl) statusEl.textContent = 'Coordenadas tomadas (verificá la altura)';
    }
  }

  copyToClipboard(text, successMsg) {
    navigator.clipboard.writeText(text).then(() => {
      this.showToast(successMsg || "¡Copiado al portapapeles!");
    });
  }
}

// Instancia global
window.app = new GodMarketApp();
window.DulceAtelierApp = GodMarketApp;
