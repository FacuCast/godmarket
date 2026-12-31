/**
 * GOD MARKET - CONTROLADOR DEL PORTAL DE VENDEDORES & AUTENTICACIÓN GOOGLE
 * Maneja el Selector de Rol, Login con Google, Onboarding y Dashboard del Vendedor
 */

class SellerPortalManager {
  constructor() {
    this.currentSeller = null;
    this.currentBusiness = null;
    this.activeTab = 'products';
    this.googleClientId = '';
    this.gisLoaded = false;
    this.authConfigError = '';
    this.promoProgram = null;
    this.promoTickerInterval = null;
    this.ordersPollInterval = null;
    this._lastRenderedPromoState = null;
    this.onboardingStep = 1;
    this.sellerProductsCache = [];
    this.sellerProductFilter = 'all';
    this.sellerOrdersCache = [];
    this.sellerOrderFilter = 'all';
    this._knownOrderIds = new Set();
    this.pendingCoverUrl = null;
    this.onboardCovers = ['assets/images/hero_breakfast.webp'];
    this.dashCovers = [];

    // Estados de Mapa y Radio Circular de Envíos
    this.onboardMap = null;
    this.onboardMarker = null;
    this.onboardCircle = null;
    this.onboardLat = -34.42157;
    this.onboardLng = -58.73665;
    this.onboardRadius = 5.0;

    this.dashMap = null;
    this.dashMarker = null;
    this.dashCircle = null;
    this.dashLat = -34.42157;
    this.dashLng = -58.73665;
    this.dashRadius = 5.0;

    document.addEventListener('DOMContentLoaded', () => this.init());
  }

  async init() {
    // 1. Cargar configuración desde el backend (/api/config)
    await this.loadConfig();

    // 2. Verificar si hay sesión previa de vendedor guardada
    this.loadSavedSession();

    // 3. Inicializar Google Identity Services si está disponible el Client ID
    this.initGoogleIdentity();

    // 4. Evaluar si se debe mostrar el modal de selección de rol
    this.evaluateRolePresentation();

    // 5. Vincular listeners de formularios y pestañas
    this.setupListeners();
  }

  async loadConfig() {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) throw new Error(`No se pudo cargar la configuración (${res.status}).`);
      const data = await res.json();
      this.googleClientId = data.googleClientId || '';
      this.authConfigError = this.googleClientId ? '' : 'El acceso con Google no está disponible en este momento.';
      this.promoProgram = data.promoProgram || null;
      const demoButton = document.querySelector('.demo-login-btn');
      if (demoButton) demoButton.hidden = !data.demoLoginEnabled;
      this.updateFoundingPromoCallouts();
    } catch (err) {
      console.warn('No se pudo conectar al backend para /api/config:', err.message);
      this.googleClientId = '';
      this.authConfigError = 'No se pudo conectar con el servicio de acceso. Reintentá en unos segundos.';
      const demoButton = document.querySelector('.demo-login-btn');
      if (demoButton) demoButton.hidden = true;
    }
  }

  getStandardServiceFeePercent() {
    const configuredRate = Number(this.promoProgram && this.promoProgram.standardServiceFeeRate);
    return Math.round((Number.isFinite(configuredRate) ? configuredRate : 0.2) * 100);
  }

  loadSavedSession() {
    try {
      this.token = localStorage.getItem('godmarket_seller_token') || null;
      const savedSeller = localStorage.getItem('godmarket_seller');
      const savedBusiness = localStorage.getItem('godmarket_business');
      if (savedSeller) this.currentSeller = JSON.parse(savedSeller);
      if (savedBusiness) this.currentBusiness = JSON.parse(savedBusiness);
    } catch (e) {
      console.error('Error al cargar sesión de vendedor:', e);
    }
  }

  getAuthHeaders() {
    const token = this.token || localStorage.getItem('godmarket_seller_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  escapeJSAttribute(value) {
    const encoded = JSON.stringify(String(value))
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    return window.app.escapeHTML(encoded);
  }

  icon(name, size = 15, className = '') {
    return window.gmIcon ? window.gmIcon(name, className, size) : '';
  }

  avatarIcon(val, size = 20) {
    return window.gmAvatarIcon ? window.gmAvatarIcon(val, size) : '';
  }

  evaluateRolePresentation() {
    // 1. Detectar si la URL indica acceso directo de vendedor (/vendedor, #vendedor o ?role=vendedor)
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    const hash = window.location.hash.toLowerCase();

    const isSellerUrl = path.includes('/vendedor') ||
                        path.includes('/seller') ||
                        hash.includes('vendedor') ||
                        hash.includes('seller') ||
                        search.includes('vendedor') ||
                        search.includes('role=vendedor');

    if (isSellerUrl) {
      this.chooseRole('vendedor');
      return;
    }

    const savedRole = localStorage.getItem('godmarket_role'); // 'cliente' | 'vendedor'

    if (savedRole === 'vendedor' && this.currentSeller && this.currentBusiness) {
      // Vendedor con sesión activa: mostrar directamente su dashboard
      this.showSellerDashboard();
    } else if (savedRole === 'vendedor' && (!this.currentSeller || !this.currentSeller.hasCompletedProfile)) {
      // Vendedor sin completar: mostrar pantalla de login o onboarding
      if (this.currentSeller) {
        this.showOnboardingScreen();
      } else {
        this.showSellerAuthScreen();
      }
    } else {
      // Entrada directa a la vidriera sin modal bloqueante; los vendedores acceden desde el header o el hero.
      this.showCustomerMarketplace();
    }
  }

  openRoleModal() {
    const modal = document.getElementById('role-selector-modal');
    if (modal) modal.classList.add('active');
  }

  closeRoleModal() {
    const modal = document.getElementById('role-selector-modal');
    if (modal) modal.classList.remove('active');
  }

  chooseRole(role) {
    localStorage.setItem('godmarket_role', role);
    this.closeRoleModal();

    if (role === 'cliente') {
      if (window.location.hash.includes('vendedor') || window.location.hash.includes('seller')) {
        try {
          history.replaceState(null, '', window.location.pathname);
        } catch (e) {}
      }
      this.showCustomerMarketplace();
    } else if (role === 'vendedor') {
      if (!window.location.hash.includes('vendedor') && !window.location.pathname.includes('vendedor')) {
        try {
          history.replaceState(null, '', '#vendedor');
        } catch (e) {}
      }
      if (this.currentSeller && this.currentSeller.hasCompletedProfile && this.currentBusiness) {
        this.showSellerDashboard();
      } else if (this.currentSeller && !this.currentSeller.hasCompletedProfile) {
        this.showOnboardingScreen();
      } else {
        this.showSellerAuthScreen();
      }
    }
  }

  showCustomerMarketplace() {
    const appContainer = document.querySelector('.app-container');
    const sellerPortal = document.getElementById('seller-portal-view');
    const authScreen = document.getElementById('seller-auth-screen');
    const onboardingScreen = document.getElementById('seller-onboarding-screen');

    if (appContainer) appContainer.style.display = 'block';
    if (sellerPortal) sellerPortal.classList.remove('active');
    if (authScreen) authScreen.classList.remove('active');
    if (onboardingScreen) onboardingScreen.classList.remove('active');

    if (window.location.hash.includes('vendedor') || window.location.hash.includes('seller')) {
      try {
        history.replaceState(null, '', window.location.pathname);
      } catch (e) {}
    }
  }

  showSellerAuthScreen() {
    const appContainer = document.querySelector('.app-container');
    const sellerPortal = document.getElementById('seller-portal-view');
    const authScreen = document.getElementById('seller-auth-screen');
    const onboardingScreen = document.getElementById('seller-onboarding-screen');

    if (appContainer) appContainer.style.display = 'none';
    if (sellerPortal) sellerPortal.classList.remove('active');
    if (onboardingScreen) onboardingScreen.classList.remove('active');
    if (authScreen) authScreen.classList.add('active');

    this.renderGoogleSignInButton();
  }

  showOnboardingScreen() {
    const appContainer = document.querySelector('.app-container');
    const sellerPortal = document.getElementById('seller-portal-view');
    const authScreen = document.getElementById('seller-auth-screen');
    const onboardingScreen = document.getElementById('seller-onboarding-screen');

    if (appContainer) appContainer.style.display = 'none';
    if (sellerPortal) sellerPortal.classList.remove('active');
    if (authScreen) authScreen.classList.remove('active');
    if (onboardingScreen) onboardingScreen.classList.add('active');

    // Prellenar datos con lo que trajo Google
    if (this.currentSeller) {
      const welcomeName = document.getElementById('onboarding-welcome-name');
      if (welcomeName) welcomeName.textContent = this.currentSeller.name || 'emprendedor/a';
    }

    this.goToOnboardingStep(1);
  }

  goToOnboardingStep(step) {
    this.collapseAllSellerMaps();
    const safeStep = Math.max(1, Math.min(3, Number(step) || 1));
    this.onboardingStep = safeStep;

    document.querySelectorAll('.onboarding-step-pane').forEach(pane => {
      pane.classList.toggle('active', Number(pane.dataset.onboardStep) === safeStep);
    });
    document.querySelectorAll('.onboarding-step-pill').forEach(pill => {
      const pillStep = Number(pill.dataset.onboardStepBtn);
      pill.classList.toggle('active', pillStep === safeStep);
      pill.classList.toggle('completed', pillStep < safeStep);
    });

    if (safeStep === 2) {
      this.syncSchedulePreview('onboard');
      setTimeout(() => this.initOnboardingMap(), 120);
    }
    if (safeStep === 3) {
      this.syncOnboardingCoversUI();
    }

    const screen = document.getElementById('seller-onboarding-screen');
    if (screen) screen.scrollTo({ top: 0, behavior: 'smooth' });
  }

  nextOnboardingStep(fromStep) {
    if (fromStep === 1) {
      const bizName = document.getElementById('onboard-biz-name')?.value.trim() || '';
      const neighborhood = document.getElementById('onboard-neighborhood')?.value.trim() || '';
      const phone = document.getElementById('onboard-phone')?.value.trim() || '';
      const phoneDigits = phone.replace(/\D/g, '');
      if (bizName.length < 2) {
        window.app?.showToast('Ingresá el nombre de tu local o emprendimiento.', 'warn');
        document.getElementById('onboard-biz-name')?.focus();
        return;
      }
      if (neighborhood.length < 2) {
        window.app?.showToast('Indicá tu barrio o zona principal.', 'warn');
        document.getElementById('onboard-neighborhood')?.focus();
        return;
      }
      if (phoneDigits.length < 8 || phoneDigits.length > 20) {
        window.app?.showToast('Ingresá un WhatsApp válido de 8 a 20 dígitos.', 'warn');
        document.getElementById('onboard-phone')?.focus();
        return;
      }
      window.gmSound?.('tap');
      this.goToOnboardingStep(2);
      return;
    }

    if (fromStep === 2) {
      const sched = this.getScheduleData('onboard');
      const deliveryTime = document.getElementById('onboard-delivery-time')?.value.trim() || '';
      const deliveryFeeRaw = document.getElementById('onboard-delivery-fee')?.value;
      const deliveryFee = Number(deliveryFeeRaw);
      if (!sched.valid) {
        window.app?.showToast(sched.error || 'Revisá tu horario de atención.', 'warn');
        document.getElementById('onboard-shift1-open')?.focus();
        return;
      }
      if (!deliveryTime) {
        window.app?.showToast('Indicá una demora estimada de entrega.', 'warn');
        document.getElementById('onboard-delivery-time')?.focus();
        return;
      }
      if (deliveryFeeRaw === '' || !Number.isFinite(deliveryFee) || deliveryFee < 0) {
        window.app?.showToast('Ingresá un costo base de envío válido (o 0 si es gratis).', 'warn');
        document.getElementById('onboard-delivery-fee')?.focus();
        return;
      }
      window.gmSound?.('tap');
      this.goToOnboardingStep(3);
    }
  }

  // ============================================================================
  // HORARIO DE ATENCIÓN: CORRIDO O CORTADO (2 TURNOS)
  // ============================================================================

  setScheduleMode(prefix, mode) {
    const key = prefix === 'dash' ? 'dash' : 'onboard';
    const safeMode = mode === 'split' ? 'split' : 'continuous';
    const card = document.getElementById(`${key}-schedule-builder`);
    const shift1Lbl = document.getElementById(`${key}-shift1-lbl`);
    const shift1Close = document.getElementById(`${key}-shift1-close`);
    const shift2Wrap = document.getElementById(`${key}-shift2-wrap`);
    const shift2Open = document.getElementById(`${key}-shift2-open`);
    const shift2Close = document.getElementById(`${key}-shift2-close`);
    if (!card) return;

    const wasSplit = card.classList.contains('is-split');
    card.classList.toggle('is-split', safeMode === 'split');
    card.querySelectorAll('.schedule-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.scheduleMode === safeMode);
    });

    if (shift1Lbl) shift1Lbl.textContent = safeMode === 'split' ? 'Turno mañana' : 'Horario';
    if (shift2Wrap) shift2Wrap.style.display = safeMode === 'split' ? 'block' : 'none';

    if (safeMode === 'split' && !wasSplit) {
      // Si el cierre estaba en horario corrido de tarde (>= 15:00), proponer un corte típico de mañana (12:00)
      if (shift1Close && shift1Close.value >= '15:00') {
        shift1Close.value = '12:00';
      }
      if (shift2Open && !shift2Open.value) shift2Open.value = '15:00';
      if (shift2Close && !shift2Close.value) shift2Close.value = '19:00';
    } else if (safeMode === 'continuous' && wasSplit) {
      if (shift1Close && shift2Close && shift2Close.value > shift1Close.value) {
        shift1Close.value = shift2Close.value;
      }
    }

    this.syncSchedulePreview(key);
    window.gmSound?.('tap');
  }

  getScheduleData(prefix) {
    const key = prefix === 'dash' ? 'dash' : 'onboard';
    const card = document.getElementById(`${key}-schedule-builder`);
    const isSplit = Boolean(card && card.classList.contains('is-split'));
    const days = document.getElementById(`${key}-schedule-days`)?.value || 'Todos los días';
    const s1Open = (document.getElementById(`${key}-shift1-open`)?.value || '').trim();
    const s1Close = (document.getElementById(`${key}-shift1-close`)?.value || '').trim();
    const s2Open = (document.getElementById(`${key}-shift2-open`)?.value || '').trim();
    const s2Close = (document.getElementById(`${key}-shift2-close`)?.value || '').trim();

    const toMin = (hhmm) => {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
      return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : null;
    };

    const m1o = toMin(s1Open);
    const m1c = toMin(s1Close);
    if (m1o === null || m1c === null || m1o >= m1c) {
      return {
        valid: false,
        error: isSplit
          ? 'En el turno mañana la hora de cierre debe ser posterior a la de apertura.'
          : 'La hora de cierre debe ser posterior a la hora de apertura.',
        schedule: '',
        scheduleMode: isSplit ? 'split' : 'continuous',
        scheduleDays: days,
        scheduleSlots: []
      };
    }

    const slots = [{ open: s1Open, close: s1Close }];
    if (isSplit) {
      const m2o = toMin(s2Open);
      const m2c = toMin(s2Close);
      if (m2o === null || m2c === null || m2o >= m2c) {
        return {
          valid: false,
          error: 'En el turno tarde la hora de cierre debe ser posterior a la de apertura.',
          schedule: '',
          scheduleMode: 'split',
          scheduleDays: days,
          scheduleSlots: []
        };
      }
      if (m2o <= m1c) {
        return {
          valid: false,
          error: 'El turno tarde debe empezar después de que cierre el turno mañana.',
          schedule: '',
          scheduleMode: 'split',
          scheduleDays: days,
          scheduleSlots: []
        };
      }
      slots.push({ open: s2Open, close: s2Close });
    }

    const rangesText = slots.map(s => `${s.open}–${s.close}`).join(' y ');
    const schedule = `${days} · ${rangesText} hs`;
    return {
      valid: true,
      error: '',
      schedule,
      scheduleMode: isSplit ? 'split' : 'continuous',
      scheduleDays: days,
      scheduleSlots: slots
    };
  }

  syncSchedulePreview(prefix) {
    const key = prefix === 'dash' ? 'dash' : 'onboard';
    const data = this.getScheduleData(key);
    const previewEl = document.getElementById(`${key}-schedule-preview`);
    const hiddenEl = document.getElementById(key === 'dash' ? 'dash-coverage-schedule' : 'onboard-schedule');

    if (hiddenEl && data.valid) {
      hiddenEl.value = data.schedule;
    }
    if (previewEl) {
      previewEl.classList.toggle('is-invalid', !data.valid);
      if (!data.valid) {
        previewEl.textContent = data.error;
      } else {
        const autoNote = data.scheduleMode === 'split'
          ? ' · Se pausa automáticamente entre turnos'
          : '';
        previewEl.textContent = `Los clientes verán: ${data.schedule}${autoNote}`;
      }
    }
  }

  populateScheduleBuilder(prefix, business) {
    const key = prefix === 'dash' ? 'dash' : 'onboard';
    const card = document.getElementById(`${key}-schedule-builder`);
    if (!card || !business) return;

    const daysSel = document.getElementById(`${key}-schedule-days`);
    const s1Open = document.getElementById(`${key}-shift1-open`);
    const s1Close = document.getElementById(`${key}-shift1-close`);
    const s2Open = document.getElementById(`${key}-shift2-open`);
    const s2Close = document.getElementById(`${key}-shift2-close`);

    let slots = Array.isArray(business.scheduleSlots) ? business.scheduleSlots.filter(s => s && s.open && s.close) : [];
    // Compatibilidad con locales guardados antes en texto libre (ej: "08:00 - 20:00 hs" o "08:00-10:00 y 15:00-19:00")
    if (slots.length === 0 && typeof business.schedule === 'string') {
      const matches = [...business.schedule.matchAll(/([01]?\d|2[0-3]):([0-5]\d)\s*(?:[-–]|a)\s*([01]?\d|2[0-3]):([0-5]\d)/gi)];
      slots = matches.slice(0, 2).map(m => ({
        open: `${m[1].padStart(2, '0')}:${m[2]}`,
        close: `${m[3].padStart(2, '0')}:${m[4]}`
      }));
    }

    const isSplit = business.scheduleMode === 'split' || slots.length === 2;
    if (daysSel) {
      const savedDays = business.scheduleDays || 'Todos los días';
      const hasOpt = Array.from(daysSel.options).some(o => o.value === savedDays);
      daysSel.value = hasOpt ? savedDays : 'Todos los días';
    }
    if (s1Open) s1Open.value = slots[0]?.open || '08:00';
    if (s1Close) s1Close.value = slots[0]?.close || (isSplit ? '12:00' : '20:00');
    if (s2Open) s2Open.value = slots[1]?.open || '15:00';
    if (s2Close) s2Close.value = slots[1]?.close || '19:00';

    card.classList.toggle('is-split', isSplit);
    card.querySelectorAll('.schedule-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.scheduleMode === (isSplit ? 'split' : 'continuous'));
    });
    const shift1Lbl = document.getElementById(`${key}-shift1-lbl`);
    const shift2Wrap = document.getElementById(`${key}-shift2-wrap`);
    if (shift1Lbl) shift1Lbl.textContent = isSplit ? 'Turno mañana' : 'Horario';
    if (shift2Wrap) shift2Wrap.style.display = isSplit ? 'block' : 'none';

    this.syncSchedulePreview(key);
  }

  selectOnboardingCover(btn) {
    if (!btn) return;
    const coverUrl = btn.dataset.cover;
    if (!coverUrl) return;
    if (!Array.isArray(this.onboardCovers) || this.onboardCovers.length === 0) {
      this.onboardCovers = ['assets/images/hero_breakfast.webp'];
    }

    const idx = this.onboardCovers.indexOf(coverUrl);
    if (idx >= 0) {
      if (this.onboardCovers.length === 1) {
        window.app?.showToast('Dejá al menos 1 foto seleccionada como portada.', 'info');
        return;
      }
      this.onboardCovers.splice(idx, 1);
    } else {
      if (this.onboardCovers.length >= 6) {
        window.app?.showToast('Podés seleccionar hasta 6 fotos de portada.', 'warn');
        return;
      }
      this.onboardCovers.push(coverUrl);
    }

    this._onboardTouchedCovers = true;
    this.syncOnboardingCoversUI();
    window.gmSound?.('tap');
  }

  syncOnboardingCoversUI() {
    if (!Array.isArray(this.onboardCovers) || this.onboardCovers.length === 0) {
      this.onboardCovers = ['assets/images/hero_breakfast.webp'];
    }
    document.querySelectorAll('#onboard-cover-grid .onboard-cover-opt').forEach(el => {
      const url = el.dataset.cover;
      const orderIdx = this.onboardCovers.indexOf(url);
      const isSelected = orderIdx >= 0;
      el.classList.toggle('active', isSelected);
      el.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      const badge = el.querySelector('.cover-order-badge');
      if (badge) badge.textContent = isSelected ? String(orderIdx + 1) : '';
    });

    const coverInput = document.getElementById('onboard-cover');
    if (coverInput) coverInput.value = this.onboardCovers[0] || 'assets/images/hero_breakfast.webp';

    const countEl = document.getElementById('onboard-covers-count');
    if (countEl) {
      const n = this.onboardCovers.length;
      countEl.textContent = `${n} ${n === 1 ? 'seleccionada' : 'seleccionadas'} · La N° 1 será la portada principal`;
    }
  }

  async handleOnboardingCoverUpload(input) {
    const files = Array.from((input && input.files) || []);
    if (!files.length) return;
    const grid = document.getElementById('onboard-cover-grid');
    if (!grid) return;

    const isOnlyUntouchedDefault =
      this.onboardCovers.length === 1 &&
      this.onboardCovers[0] === 'assets/images/hero_breakfast.webp' &&
      !this._onboardTouchedCovers;

    const remaining = isOnlyUntouchedDefault ? 6 : Math.max(0, 6 - this.onboardCovers.length);
    if (remaining === 0) {
      window.app?.showToast('Ya alcanzaste el máximo de 6 fotos de portada. Desmarcá alguna para subir otra.', 'warn');
      input.value = '';
      return;
    }

    window.app?.showToast('Subiendo tu imagen...', 'info');
    const uploadedList = [];
    for (const file of files.slice(0, remaining)) {
      try {
        const uploadedUrl = await window.cloudinaryService.uploadImage(file);
        if (!uploadedUrl || this.onboardCovers.includes(uploadedUrl) || uploadedList.includes(uploadedUrl)) continue;
        uploadedList.push(uploadedUrl);
      } catch (_) {}
    }

    if (uploadedList.length > 0) {
      this._onboardTouchedCovers = true;
      if (isOnlyUntouchedDefault) {
        this.onboardCovers = [...uploadedList];
      } else {
        this.onboardCovers = [...uploadedList, ...this.onboardCovers].slice(0, 6);
      }

      const uploadTile = document.getElementById('onboard-cover-upload-tile');
      uploadedList.slice().reverse().forEach(uploadedUrl => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'onboard-cover-opt active';
        btn.dataset.cover = uploadedUrl;
        btn.onclick = () => this.selectOnboardingCover(btn);
        btn.innerHTML = `<span class="cover-order-badge"></span><img src="${window.app.escapeHTML(window.app.safeImageUrl(uploadedUrl))}" alt="Mi foto"><span>Mi foto</span>`;
        if (uploadTile && uploadTile.parentNode === grid) {
          uploadTile.insertAdjacentElement('afterend', btn);
        } else {
          grid.prepend(btn);
        }
      });
    }

    input.value = '';
    this.syncOnboardingCoversUI();
    if (uploadedList.length > 0) {
      window.gmSound?.('success');
      window.app?.showToast(
        uploadedList.length === 1
          ? 'Tu imagen se subió y quedó como portada principal.'
          : `${uploadedList.length} fotos propias agregadas a tu portada.`,
        'success'
      );
    } else {
      window.app?.showToast('No se pudo cargar la imagen. Probá con otra foto en JPG, PNG o WebP.', 'warn');
    }
  }

  fitSellerMapToCircle(map, circle, animate = true) {
    if (!map || !circle) return;
    try {
      const bounds = circle.getBounds();
      if (bounds && bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: [28, 28],
          maxZoom: 15,
          animate
        });
      }
    } catch (_) {}
  }

  collapseAllSellerMaps() {
    ['onboard', 'dash'].forEach(mode => {
      const shell = document.getElementById(`${mode}-map-shell`);
      if (shell && shell.classList.contains('is-expanded')) {
        this.toggleSellerMapExpand(mode, false);
      }
    });
  }

  toggleSellerMapExpand(mode, forceState = null) {
    const key = mode === 'dash' ? 'dash' : 'onboard';
    const shell = document.getElementById(`${key}-map-shell`);
    const btn = document.getElementById(`btn-expand-${key}-map`);
    if (!shell) return;

    const willExpand = typeof forceState === 'boolean'
      ? forceState
      : !shell.classList.contains('is-expanded');

    shell.classList.toggle('is-expanded', willExpand);
    document.body.classList.toggle('seller-map-expanded', willExpand);

    if (btn) {
      btn.classList.toggle('is-expanded-active', willExpand);
      btn.innerHTML = willExpand
        ? `${this.icon('minimize', 13)}<span>Listo / Reducir</span>`
        : `${this.icon('maximize', 13)}<span>Ampliar</span>`;
      btn.title = willExpand ? 'Volver al formulario' : 'Ver el mapa en pantalla amplia';
    }

    if (this._mapExpandEscHandler) {
      document.removeEventListener('keydown', this._mapExpandEscHandler);
      this._mapExpandEscHandler = null;
    }
    if (willExpand) {
      this._mapExpandEscHandler = (ev) => {
        if (ev.key === 'Escape') {
          this.toggleSellerMapExpand(key, false);
        }
      };
      document.addEventListener('keydown', this._mapExpandEscHandler);
    }

    const map = key === 'dash' ? this.dashMap : this.onboardMap;
    const circle = key === 'dash' ? this.dashCircle : this.onboardCircle;
    if (map) {
      setTimeout(() => {
        map.invalidateSize();
        this.fitSellerMapToCircle(map, circle, false);
      }, 60);
      setTimeout(() => {
        map.invalidateSize();
        this.fitSellerMapToCircle(map, circle, true);
      }, 240);
    }
    window.gmSound?.('tap');
  }

  async geocodeSellerAddress(mode) {
    const isDash = mode === 'dash';
    const addressInput = document.getElementById(isDash ? 'dash-coverage-address' : 'onboard-address');
    const neighInput = document.getElementById(isDash ? 'dash-coverage-neighborhood' : 'onboard-neighborhood');
    const rawAddress = addressInput ? addressInput.value.trim() : '';
    const neighborhood = (neighInput ? neighInput.value.trim() : '') || 'Garín';

    if (rawAddress.length < 3) {
      this.collapseAllSellerMaps();
      window.app?.showToast('Escribí primero tu calle y altura arriba para ubicarla en el mapa.', 'info');
      if (addressInput) addressInput.focus();
      return;
    }

    window.app?.showToast('Buscando dirección en el mapa...', 'info');
    try {
      const queries = [
        `${rawAddress}, ${neighborhood}, Buenos Aires, Argentina`,
        `${rawAddress}, Partido de Escobar, Buenos Aires, Argentina`
      ];
      let found = null;
      for (const q of queries) {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`, {
          headers: { 'Accept-Language': 'es' }
        });
        if (!res.ok) continue;
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const lat = parseFloat(rows[0].lat);
          const lng = parseFloat(rows[0].lon);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            found = { lat, lng };
            break;
          }
        }
      }

      if (!found) {
        window.app?.showToast('No encontramos esa altura exacta. Podés tocar en el mapa o arrastrar el pin directo a tu local.', 'warn');
        return;
      }

      if (isDash) {
        this.setDashboardCoords(found.lat, found.lng);
        this.fitSellerMapToCircle(this.dashMap, this.dashCircle, true);
      } else {
        this.setOnboardingCoords(found.lat, found.lng);
        this.fitSellerMapToCircle(this.onboardMap, this.onboardCircle, true);
      }
      window.gmSound?.('success');
      window.app?.showToast('Dirección ubicada en el mapa. Ajustá el marcador si hace falta.', 'success');
    } catch (_) {
      window.app?.showToast('No pudimos conectar con el buscador de calles. Marcá tu local tocando el mapa.', 'warn');
    }
  }

  initOnboardingMap() {
    const mapContainer = document.getElementById('onboard-radius-map');
    if (!mapContainer || !window.L) return;

    if (!this.onboardMap) {
      this.onboardMap = L.map('onboard-radius-map', {
        zoomControl: true,
        attributionControl: false
      }).setView([this.onboardLat, this.onboardLng], 13);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19
      }).addTo(this.onboardMap);

      const customIcon = L.divIcon({
        className: 'custom-seller-map-pin',
        html: `<div class="custom-seller-pin">${this.icon('store', 18)}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 38]
      });

      this.onboardMarker = L.marker([this.onboardLat, this.onboardLng], {
        draggable: true,
        icon: customIcon
      }).addTo(this.onboardMap);

      this.onboardCircle = L.circle([this.onboardLat, this.onboardLng], {
        radius: this.onboardRadius * 1000,
        color: '#C8A96A',
        weight: 2,
        fillColor: '#4E9F77',
        fillOpacity: 0.22
      }).addTo(this.onboardMap);

      this.onboardMarker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.setOnboardingCoords(pos.lat, pos.lng);
      });

      this.onboardMap.on('click', (e) => {
        this.setOnboardingCoords(e.latlng.lat, e.latlng.lng);
      });
    }

    setTimeout(() => {
      if (this.onboardMap) {
        this.onboardMap.invalidateSize();
        this.fitSellerMapToCircle(this.onboardMap, this.onboardCircle, false);
      }
    }, 200);
  }

  setOnboardingCoords(lat, lng) {
    this.onboardLat = parseFloat(lat.toFixed(5));
    this.onboardLng = parseFloat(lng.toFixed(5));

    const latInput = document.getElementById('onboard-lat');
    const lngInput = document.getElementById('onboard-lng');
    if (latInput) latInput.value = this.onboardLat;
    if (lngInput) lngInput.value = this.onboardLng;

    if (this.onboardMarker) this.onboardMarker.setLatLng([this.onboardLat, this.onboardLng]);
    if (this.onboardCircle) this.onboardCircle.setLatLng([this.onboardLat, this.onboardLng]);
  }

  updateOnboardingRadius(km, opts = {}) {
    this.onboardRadius = km;
    const slider = document.getElementById('onboard-radius-slider');
    const valBadge = document.getElementById('onboard-radius-val');
    const radiusInput = document.getElementById('onboard-radius');

    if (slider) slider.value = km;
    if (valBadge) valBadge.textContent = `${km.toFixed(1)} km`;
    if (radiusInput) radiusInput.value = km;

    if (this.onboardCircle) {
      this.onboardCircle.setRadius(km * 1000);
      this.fitSellerMapToCircle(this.onboardMap, this.onboardCircle, opts.animate !== false);
    }

    document.querySelectorAll('#onboard-map-shell .radius-chip').forEach(chip => {
      chip.classList.toggle('active', parseFloat(chip.textContent) === km);
    });
  }

  detectOnboardingLocationGPS() {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta geolocalización GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.setOnboardingCoords(pos.coords.latitude, pos.coords.longitude);
        this.fitSellerMapToCircle(this.onboardMap, this.onboardCircle, true);
        if (window.app && typeof window.app.showToast === 'function') {
          window.app.showToast('Ubicación fijada con éxito por GPS', 'success');
        }
      },
      (err) => {
        console.warn('GPS error:', err);
        alert('No se pudo obtener la ubicación GPS automáticamente. Podés hacer clic en el mapa para marcar tu local.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }

  goBackToAuth() {
    this.showSellerAuthScreen();
  }

  cancelOnboardingAndGoBack() {
    localStorage.removeItem('godmarket_seller');
    localStorage.removeItem('godmarket_business');
    localStorage.setItem('godmarket_role', 'cliente');
    this.currentSeller = null;
    this.currentBusiness = null;
    this.showCustomerMarketplace();
    if (window.app && typeof window.app.showToast === 'function') {
      window.app.showToast('Volviste a la tienda como cliente.');
    }
  }

  async showSellerDashboard() {
    const appContainer = document.querySelector('.app-container');
    const sellerPortal = document.getElementById('seller-portal-view');
    const authScreen = document.getElementById('seller-auth-screen');
    const onboardingScreen = document.getElementById('seller-onboarding-screen');

    if (appContainer) appContainer.style.display = 'none';
    if (authScreen) authScreen.classList.remove('active');
    if (onboardingScreen) onboardingScreen.classList.remove('active');
    if (sellerPortal) sellerPortal.classList.add('active');

    // Cargar datos actualizados del negocio y sus productos
    const sessionValid = await this.refreshSellerData();
    if (!sessionValid) return;
    this.syncAdminTabVisibility();
    this.renderDashboardHeader();
    this.renderPromoCountdownBanner(true);
    this.startPromoCountdownTicker();
    this.renderSellerOwnPromoOverview();
    await Promise.all([
      this.renderSellerProducts(),
      this.renderSellerOrders(false)
    ]);
    this.renderReadinessChecklist();
    this.startOrdersPolling();
    window.app?.refreshIcons?.();
  }

  syncAdminTabVisibility() {
    const hasAdmin = Boolean(this.getAdminToken());
    const disputesTab = document.getElementById('disputes-tab-btn');
    if (disputesTab) disputesTab.style.display = hasAdmin ? 'inline-flex' : 'none';
  }

  startOrdersPolling() {
    if (this.ordersPollInterval) clearInterval(this.ordersPollInterval);
    this.ordersPollInterval = setInterval(() => {
      const portal = document.getElementById('seller-portal-view');
      if (!portal || !portal.classList.contains('active') || document.hidden) return;
      this.renderSellerOrders(false, true);
    }, 25000);
  }

  // ============================================================================
  // GOOGLE IDENTITY SERVICES (GIS)
  // ============================================================================

  initGoogleIdentity() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      this.gisLoaded = true;
      const authScreen = document.getElementById('seller-auth-screen');
      if (authScreen && authScreen.classList.contains('active')) {
        this.renderGoogleSignInButton();
      }
    } else {
      // Reintentar si el script de Google carga con retraso
      const interval = setInterval(() => {
        if (window.google && window.google.accounts && window.google.accounts.id) {
          this.gisLoaded = true;
          const authScreen = document.getElementById('seller-auth-screen');
          if (authScreen && authScreen.classList.contains('active')) {
            this.renderGoogleSignInButton();
          }
          clearInterval(interval);
        }
      }, 300);
      setTimeout(() => {
        clearInterval(interval);
        if (!this.gisLoaded) {
          this.setAuthFeedback(
            'No se pudo cargar el acceso de Google. Revisá tu conexión e intentá nuevamente.',
            true
          );
        }
      }, 6000);
    }
  }

  setAuthFeedback(message, canRetry = false) {
    const feedback = document.getElementById('seller-auth-feedback');
    const retryButton = document.getElementById('seller-auth-retry-btn');
    if (feedback) {
      feedback.textContent = message;
      feedback.hidden = !message;
    }
    if (retryButton) retryButton.hidden = !canRetry;
  }

  async retryGoogleIdentity() {
    const retryButton = document.getElementById('seller-auth-retry-btn');
    if (retryButton) retryButton.disabled = true;
    this.setAuthFeedback('Volviendo a conectar con Google…');

    try {
      await this.loadConfig();
      this.gisLoaded = Boolean(window.google && window.google.accounts && window.google.accounts.id);
      if (this.gisLoaded) {
        this.renderGoogleSignInButton();
      } else {
        this.initGoogleIdentity();
      }
    } finally {
      if (retryButton) retryButton.disabled = false;
    }
  }

  configureGis() {
    if (!this.gisLoaded || !window.google) return false;
    const clientId = (this.googleClientId || '').trim();
    if (!clientId) return false;
    if (this._gisInitialized) return true;

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => this.handleGoogleCredentialResponse(response),
        auto_select: false,
        cancel_on_tap_outside: true,
        itp_support: true
      });
      this._gisInitialized = true;
      return true;
    } catch (e) {
      console.warn('Aviso de Google Identity Services:', e.message);
      return false;
    }
  }

  renderGoogleSignInButton() {
    const container = document.getElementById('google-signin-btn-container');
    if (!container) return;
    if (!(this.googleClientId || '').trim()) {
      this.setAuthFeedback(this.authConfigError || 'El acceso con Google no está disponible en este momento.', true);
      return;
    }
    if (!window.google || !this.gisLoaded) return;
    if (!this.configureGis()) {
      this.setAuthFeedback('No se pudo iniciar el acceso con Google. Intentá nuevamente.', true);
      return;
    }

    container.innerHTML = '';
    try {
      window.google.accounts.id.renderButton(container, {
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: 280
      });
      this.setAuthFeedback('');
    } catch (e) {
      console.warn('No se pudo renderizar el botón nativo de Google GIS:', e.message);
      this.setAuthFeedback('No se pudo mostrar el acceso con Google. Intentá nuevamente.', true);
    }
  }

  async handleGoogleCredentialResponse(response) {
    if (!response || !response.credential) return;

    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error de autenticación con Google');

      this.processAuthResult(data);
    } catch (err) {
      console.error('Error al iniciar sesión con Google:', err);
      alert('Error al autenticar: ' + err.message);
    }
  }

  // Acceso de prueba rápido (Demo / Developer Mode)
  async handleDemoLogin() {
    const demoNames = ['Camila Repostera', 'Julián Maestro Cafetero', 'Sofía Pâtisserie'];
    const randomName = demoNames[Math.floor(Math.random() * demoNames.length)];
    const randomId = 'demo_user_' + Math.floor(1000 + Math.random() * 9000);

    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isDemo: true,
          demoUser: {
            id: randomId,
            email: `pastelero_${randomId}@godmarket.com`,
            name: randomName,
            picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
          }
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error en login demo');

      this.processAuthResult(data);
    } catch (err) {
      console.error('Error en login demo:', err);
      alert('Error en modo demo: ' + err.message);
    }
  }

  processAuthResult(data) {
    this.currentSeller = data.seller;
    this.currentBusiness = data.business;
    if (data.token) {
      this.token = data.token;
      localStorage.setItem('godmarket_seller_token', data.token);
    }
    localStorage.setItem('godmarket_seller', JSON.stringify(data.seller));
    if (data.business) {
      localStorage.setItem('godmarket_business', JSON.stringify(data.business));
    }

    if (data.isNewSeller || !data.seller.hasCompletedProfile) {
      // Primera vez: completar datos del negocio
      this.showOnboardingScreen();
    } else {
      // Ya tiene su perfil creado: ir a su panel
      this.showSellerDashboard();
    }
  }

  // ============================================================================
  // REGISTRO DE NEGOCIO / ONBOARDING
  // ============================================================================

  async handleOnboardingSubmit(e) {
    e.preventDefault();
    if (!this.currentSeller) return;

    const bizName = document.getElementById('onboard-biz-name')?.value.trim();
    const tagline = document.getElementById('onboard-tagline')?.value.trim();
    const neighborhood = document.getElementById('onboard-neighborhood')?.value.trim();
    const address = document.getElementById('onboard-address')?.value.trim();
    const phone = document.getElementById('onboard-phone')?.value.trim();
    const schedData = this.getScheduleData('onboard');
    const schedule = schedData.schedule || document.getElementById('onboard-schedule')?.value.trim();
    const deliveryFee = document.getElementById('onboard-delivery-fee')?.value.trim();
    const freeShippingFrom = document.getElementById('onboard-free-shipping')?.value.trim();
    const cutoffRaw = document.getElementById('onboard-cutoff-hour')?.value ?? '';
    const orderCutoffHour = cutoffRaw === '' ? null : parseInt(cutoffRaw, 10);
    const dailyLimitRaw = document.getElementById('onboard-daily-limit')?.value ?? '0';
    const dailyOrderLimit = Math.max(0, parseInt(dailyLimitRaw, 10) || 0);
    const acceptsScheduledOrders = document.getElementById('onboard-accepts-scheduled')?.checked !== false;
    const deliveryTime = document.getElementById('onboard-delivery-time')?.value.trim();
    const description = document.getElementById('onboard-desc')?.value.trim();
    const covers = Array.isArray(this.onboardCovers) && this.onboardCovers.length > 0
      ? [...this.onboardCovers]
      : [document.getElementById('onboard-cover')?.value.trim() || 'assets/images/hero_breakfast.webp'];
    const cover = covers[0];
    const transferAlias = document.getElementById('onboard-transfer-alias')?.value.trim() || '';
    const transferAccountHolder = document.getElementById('onboard-transfer-holder')?.value.trim() || '';
    const avatar = {
      patisserie: '🍰',
      coffee: '☕',
      croissant: '🥐',
      healthy: '🥑',
      boxes: '🎁',
      cookies: '🍪'
    }[document.getElementById('onboard-avatar')?.value || 'boxes'] || '🎁';

    const phoneDigits = phone ? phone.replace(/\D/g, '') : '';
    if (!bizName || phoneDigits.length < 8 || phoneDigits.length > 20) {
      window.app?.showToast('Completá el nombre del local y un WhatsApp válido (8 a 20 dígitos).', 'warn');
      this.goToOnboardingStep(1);
      return;
    }
    if (!schedData.valid || !schedule || !deliveryTime || deliveryFee === '') {
      window.app?.showToast(schedData.error || 'Completá horarios, demora estimada y costo de envío en el Paso 2.', 'warn');
      this.goToOnboardingStep(2);
      return;
    }

    const lat = this.onboardLat || parseFloat(document.getElementById('onboard-lat')?.value) || -34.42157;
    const lng = this.onboardLng || parseFloat(document.getElementById('onboard-lng')?.value) || -58.73665;
    const deliveryRadiusKm = this.onboardRadius || parseFloat(document.getElementById('onboard-radius')?.value) || 5.0;

    const payload = {
      googleId: this.currentSeller.googleId,
      email: this.currentSeller.email,
      sellerName: this.currentSeller.name,
      picture: this.currentSeller.picture,
      businessName: bizName,
      tagline,
      neighborhood,
      address,
      phone,
      schedule,
      scheduleMode: schedData.scheduleMode,
      scheduleDays: schedData.scheduleDays,
      scheduleSlots: schedData.scheduleSlots,
      deliveryFee,
      freeShippingFrom: freeShippingFrom !== '' ? Number(freeShippingFrom) : 45000,
      acceptsScheduledOrders,
      orderCutoffHour,
      dailyOrderLimit,
      deliveryTime,
      transferAlias,
      transferAccountHolder,
      avatar,
      cover,
      covers,
      description,
      lat,
      lng,
      deliveryRadiusKm
    };

    const submitBtn = document.getElementById('btn-submit-onboard');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creando tu tienda...';
    }

    try {
      const res = await fetch('/api/seller/register', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar negocio');

      this.currentSeller = data.seller;
      this.currentBusiness = data.business;
      if (data.token) {
        this.token = data.token;
        localStorage.setItem('godmarket_seller_token', data.token);
      }
      localStorage.setItem('godmarket_seller', JSON.stringify(data.seller));
      localStorage.setItem('godmarket_business', JSON.stringify(data.business));

      // Actualizar también el catálogo en memoria de la app cliente si existe
      if (window.productManager && typeof window.productManager.addBusiness === 'function') {
        window.productManager.addBusiness(data.business);
      }

      window.gmSound?.('success');
      this.showSellerDashboard();
    } catch (err) {
      console.error('Error al registrar negocio:', err);
      alert('Error: ' + err.message);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${this.icon('check-circle', 16)} <span>Abrir mi tienda y cargar desayunos</span>`;
      }
    }
  }

  // ============================================================================
  // DASHBOARD DEL VENDEDOR
  // ============================================================================

  async refreshSellerData() {
    if (!this.currentSeller) return false;
    try {
      const res = await fetch('/api/seller/me', {
        headers: this.getAuthHeaders()
      });
      if (res.status === 401 || res.status === 403) {
        this.clearSavedSession();
        this.showSellerAuthScreen();
        window.app?.showToast('Tu sesión de vendedor venció. Inicia sesión nuevamente.');
        return false;
      }
      if (!res.ok) throw new Error(`No se pudieron actualizar los datos (${res.status}).`);
      const data = await res.json();
      if (!data.seller || !data.business) {
        this.clearSavedSession();
        this.showSellerAuthScreen();
        return false;
      }
      this.currentBusiness = data.business;
      this.currentSeller = data.seller;
      localStorage.setItem('godmarket_seller', JSON.stringify(this.currentSeller));
      localStorage.setItem('godmarket_business', JSON.stringify(this.currentBusiness));
      return true;
    } catch (error) {
      console.warn('Error refrescando datos del vendedor:', error);
      window.app?.showToast('No se pudieron actualizar los datos del portal. Comprueba tu conexión.');
      return Boolean(this.currentSeller && this.currentBusiness);
    }
  }

  clearSavedSession() {
    localStorage.removeItem('godmarket_seller');
    localStorage.removeItem('godmarket_business');
    localStorage.removeItem('godmarket_seller_token');
    this.token = null;
    this.currentSeller = null;
    this.currentBusiness = null;
  }

  renderDashboardHeader() {
    if (!this.currentBusiness) return;
    const nameEl = document.getElementById('dash-biz-name');
    const avatarEl = document.getElementById('dash-biz-avatar');
    const zoneEl = document.getElementById('dash-biz-zone');
    const phoneEl = document.getElementById('dash-biz-phone');
    const openPillEl = document.getElementById('dash-biz-open-pill');
    const capacityPillEl = document.getElementById('dash-biz-capacity-pill');
    const ratingPillEl = document.getElementById('dash-biz-rating-pill');
    const statusToggleBtn = document.getElementById('seller-store-status-toggle');
    const statusLabelEl = document.getElementById('seller-store-status-label');
    const isOpen = this.currentBusiness.isOpen !== false;

    if (nameEl) nameEl.textContent = this.currentBusiness.name;
    if (avatarEl) avatarEl.innerHTML = this.avatarIcon(this.currentBusiness.avatar, 24);
    if (zoneEl) zoneEl.innerHTML = `${this.icon('map-pin', 14)} ${window.app.escapeHTML(this.currentBusiness.neighborhood || 'Garín')}`;
    if (phoneEl) phoneEl.innerHTML = `${this.icon('whatsapp', 14)} ${window.app.escapeHTML(this.currentBusiness.phone || 'Sin configurar')}`;

    if (openPillEl) {
      const liveStatus = window.productManager && typeof window.productManager.getBusinessOpenStatus === 'function'
        ? window.productManager.getBusinessOpenStatus(this.currentBusiness)
        : {
            isOpenNow: isOpen && this.currentBusiness.isOpenNow !== false,
            scheduleStatus: this.currentBusiness.scheduleStatus || (isOpen ? 'open' : 'manual_paused'),
            currentCloseLabel: this.currentBusiness.currentCloseLabel || null,
            nextOpenLabel: this.currentBusiness.nextOpenLabel || null
          };

      if (!isOpen) {
        openPillEl.style.color = 'var(--warning)';
        openPillEl.innerHTML = `${this.icon('pause', 12)} Pausado manualmente · Solo programados`;
      } else if (!liveStatus.isOpenNow && liveStatus.scheduleStatus === 'between_shifts') {
        openPillEl.style.color = 'var(--warning)';
        openPillEl.innerHTML = `${this.icon('clock', 12)} Entre turnos · Abre ${window.app.escapeHTML(liveStatus.nextOpenLabel || '')}`;
      } else if (!liveStatus.isOpenNow) {
        openPillEl.style.color = 'var(--warning)';
        openPillEl.innerHTML = `${this.icon('clock', 12)} Fuera de horario${liveStatus.nextOpenLabel ? ` · Abre ${window.app.escapeHTML(liveStatus.nextOpenLabel)}` : ''}`;
      } else {
        openPillEl.style.color = 'var(--success)';
        openPillEl.innerHTML = `<span class="promo-dot"></span> Recibiendo pedidos${liveStatus.currentCloseLabel ? ` · hasta ${window.app.escapeHTML(liveStatus.currentCloseLabel)} hs` : ''}`;
      }
    }
    if (capacityPillEl) {
      const limit = Number(this.currentBusiness.dailyOrderLimit || 0);
      const todayUsed = Number(this.currentBusiness.todayOrdersCount || 0);
      if (limit > 0) {
        const remaining = Math.max(0, limit - todayUsed);
        capacityPillEl.style.display = 'inline-flex';
        capacityPillEl.style.color = remaining === 0 ? 'var(--danger)' : 'var(--primary)';
        capacityPillEl.innerHTML = `· ${this.icon('package', 12)} Cupo hoy: ${todayUsed}/${limit}`;
      } else {
        capacityPillEl.style.display = 'none';
      }
    }
    if (ratingPillEl) {
      const revs = Number(this.currentBusiness.reviews || 0);
      const rating = Number(this.currentBusiness.rating || 0);
      if (revs > 0 && rating > 0) {
        ratingPillEl.style.display = 'inline-flex';
        ratingPillEl.innerHTML = `· ${this.icon('star-filled', 12)} ${rating.toFixed(1)} (${revs})`;
      } else {
        ratingPillEl.style.display = 'none';
      }
    }
    if (statusToggleBtn) {
      statusToggleBtn.classList.toggle('is-open', isOpen);
      statusToggleBtn.classList.toggle('is-closed', !isOpen);
    }
    if (statusLabelEl) {
      statusLabelEl.textContent = isOpen ? 'Abierto' : 'Pausado';
    }

    this.syncNotificationsToggleUI();
    this.loadSellerVisitStats();
    this.renderReadinessChecklist();
  }

  syncNotificationsToggleUI() {
    const btn = document.getElementById('seller-notify-toggle-btn');
    const lbl = document.getElementById('seller-notify-toggle-label');
    if (!btn || !lbl) return;
    const supported = typeof Notification !== 'undefined';
    const enabled = supported && Notification.permission === 'granted' && localStorage.getItem('godmarket_seller_notify') !== '0';
    btn.classList.toggle('is-notify-active', enabled);
    lbl.textContent = enabled ? 'Alertas ON' : 'Alertas';
  }

  async toggleOrderNotifications() {
    if (typeof Notification === 'undefined') {
      window.app?.showToast('Tu navegador no soporta notificaciones de escritorio.', 'warn');
      return;
    }
    if (Notification.permission === 'granted') {
      const currentlyOn = localStorage.getItem('godmarket_seller_notify') !== '0';
      localStorage.setItem('godmarket_seller_notify', currentlyOn ? '0' : '1');
      this.syncNotificationsToggleUI();
      window.gmSound?.('tap');
      window.app?.showToast(
        currentlyOn ? 'Alertas del navegador silenciadas.' : 'Alertas de nuevos pedidos activadas.',
        currentlyOn ? 'info' : 'success'
      );
      return;
    }
    if (Notification.permission === 'denied') {
      window.app?.showToast('Tenés bloqueadas las notificaciones para este sitio en la configuración del navegador.', 'warn');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        localStorage.setItem('godmarket_seller_notify', '1');
        this.syncNotificationsToggleUI();
        window.gmSound?.('success');
        window.app?.showToast('¡Listo! Te avisaremos en pantalla cuando ingrese un pedido nuevo.', 'success');
      } else {
        window.app?.showToast('No se otorgó permiso de notificaciones.', 'info');
      }
    } catch (_) {}
  }

  sendBrowserOrderNotification(newOrder) {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted' || localStorage.getItem('godmarket_seller_notify') === '0') return;
    try {
      const isGift = Boolean(newOrder?.giftDetails?.isGift);
      const title = isGift
        ? `Nuevo pedido REGALO #${newOrder.id}`
        : `Nuevo pedido #${newOrder.id}`;
      const body = `${newOrder.customerName || 'Cliente'} · $${Number(newOrder.total || 0).toLocaleString('es-AR')}${newOrder.deliveryTime ? ` · ${newOrder.deliveryTime}` : ''}`;
      new Notification(title, {
        body,
        icon: 'assets/icons/icon-192.png'
      });
    } catch (_) {}
  }

  getStoreShareUrl() {
    if (!this.currentBusiness) return window.location.origin;
    return `${window.location.origin}/?tienda=${encodeURIComponent(this.currentBusiness.id)}`;
  }

  copyStoreShareLink() {
    if (!this.currentBusiness) return;
    const url = this.getStoreShareUrl();
    try { localStorage.setItem(`godmarket_seller_shared_${this.currentBusiness.id}`, '1'); } catch (_) {}
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        window.gmSound?.('copy');
        window.app?.showToast('Link de tu tienda copiado. Pegalo en tu bio de Instagram o WhatsApp.', 'success');
        this.renderReadinessChecklist();
      }).catch(() => {
        prompt('Copiá el link directo de tu tienda:', url);
      });
    } else {
      prompt('Copiá el link directo de tu tienda:', url);
    }
  }

  shareStoreOnWhatsApp() {
    if (!this.currentBusiness) return;
    const url = this.getStoreShareUrl();
    try { localStorage.setItem(`godmarket_seller_shared_${this.currentBusiness.id}`, '1'); } catch (_) {}
    const text = `¡Hola! Ya podés pedir nuestros desayunos y propuestas de ${this.currentBusiness.name} online desde nuestra tienda en GOD MARKET: ${url}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    this.renderReadinessChecklist();
  }

  async toggleStoreOpenStatus() {
    if (!this.currentBusiness) return;
    const nextOpen = this.currentBusiness.isOpen === false;
    const toggleBtn = document.getElementById('seller-store-status-toggle');
    if (toggleBtn) toggleBtn.disabled = true;

    try {
      const res = await fetch('/api/seller/profile', {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          businessId: this.currentBusiness.id,
          updates: { isOpen: nextOpen }
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cambiar el estado del local.');

      this.currentBusiness = data.business;
      localStorage.setItem('godmarket_business', JSON.stringify(this.currentBusiness));
      window.productManager?.syncWithBackend?.();
      this.renderDashboardHeader();
      window.gmSound?.(nextOpen ? 'success' : 'tap');
      window.app?.showToast(
        nextOpen
          ? 'Tu local ahora está ABIERTO recibiendo pedidos inmediatos.'
          : 'Local PAUSADO. Los clientes verán que está cerrado y podrán programar para después.',
        nextOpen ? 'success' : 'info'
      );
    } catch (err) {
      window.app?.showToast(err.message || 'No se pudo cambiar el estado.', 'error');
    } finally {
      if (toggleBtn) toggleBtn.disabled = false;
    }
  }

  renderReadinessChecklist() {
    const container = document.getElementById('seller-readiness-checklist');
    if (!container || !this.currentBusiness) return;

    const dismissKey = `godmarket_readiness_dismissed_${this.currentBusiness.id}`;
    if (localStorage.getItem(dismissKey) === '1') {
      container.style.display = 'none';
      return;
    }

    const hasProducts = this.sellerProductsCache.length > 0;
    const hasAlias = Boolean(String(this.currentBusiness.transferAlias || '').trim());
    const hasShared = localStorage.getItem(`godmarket_seller_shared_${this.currentBusiness.id}`) === '1';

    const steps = [
      { id: 'profile', label: 'Perfil del local creado', done: true, action: null },
      {
        id: 'product',
        label: 'Publicar tu 1° desayuno con foto',
        done: hasProducts,
        cta: 'Cargar producto',
        action: 'window.sellerPortal.openAddProductModal()'
      },
      {
        id: 'alias',
        label: 'Cargar alias para recibir transferencias',
        done: hasAlias,
        cta: 'Configurar alias',
        action: "window.sellerPortal.switchTab('coverage'); setTimeout(() => document.getElementById('dash-transfer-alias')?.focus(), 180);"
      },
      {
        id: 'share',
        label: 'Compartir link de tu tienda en WhatsApp o IG',
        done: hasShared,
        cta: 'Copiar link',
        action: 'window.sellerPortal.copyStoreShareLink()'
      }
    ];

    const completedCount = steps.filter(s => s.done).length;
    if (completedCount === steps.length) {
      container.style.display = 'none';
      return;
    }

    const pct = Math.round((completedCount / steps.length) * 100);
    container.style.display = 'block';
    container.innerHTML = `
      <div class="readiness-header">
        <div>
          <strong class="gm-inline-label" style="color: var(--cream); font-size: 0.92rem;">
            ${this.icon('sparkles', 15)}
            <span>Poné tu tienda lista para vender (${completedCount}/${steps.length})</span>
          </strong>
          <div class="readiness-bar"><div class="readiness-bar-fill" style="width:${pct}%"></div></div>
        </div>
        <button type="button" class="readiness-dismiss-btn" onclick="window.sellerPortal.dismissReadinessChecklist()" aria-label="Ocultar guía" title="Ocultar guía">
          ${this.icon('x', 14)}
        </button>
      </div>
      <div class="readiness-steps-grid">
        ${steps.map(s => `
          <div class="readiness-step ${s.done ? 'is-done' : ''}">
            <span class="readiness-check">${s.done ? this.icon('check', 13) : ''}</span>
            <span class="readiness-label">${s.label}</span>
            ${!s.done && s.action ? `<button type="button" class="readiness-action-btn" onclick="${s.action}">${s.cta}</button>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  dismissReadinessChecklist() {
    if (!this.currentBusiness) return;
    localStorage.setItem(`godmarket_readiness_dismissed_${this.currentBusiness.id}`, '1');
    const container = document.getElementById('seller-readiness-checklist');
    if (container) container.style.display = 'none';
  }

  async loadSellerVisitStats() {
    if (!this.currentBusiness) return;
    const visitsEl = document.getElementById('stat-total-visits');
    if (!visitsEl) return;
    try {
      const res = await fetch(`/api/visits?businessId=${encodeURIComponent(this.currentBusiness.id)}`);
      if (!res.ok) return;
      const data = await res.json();
      const total = Math.max(0, Number(data.total) || 0);
      const bizViews = Math.max(0, Number(data.businessVisits) || 0);
      visitsEl.textContent = total.toLocaleString('es-AR');
      visitsEl.title = `Visitas totales en la web: ${total.toLocaleString('es-AR')} · Hoy: ${(data.today || 0).toLocaleString('es-AR')} · Vistas de tu tienda: ${bizViews.toLocaleString('es-AR')}`;
    } catch (_) {}
  }

  async renderSellerProducts() {
    const container = document.getElementById('seller-products-list');
    if (!container || !this.currentBusiness) return;

    container.innerHTML = '<div style="color: #9AB0A3; padding: 20px;">Cargando tu carta...</div>';

    try {
      const res = await fetch(`/api/seller/products?businessId=${this.currentBusiness.id}`, {
        headers: this.getAuthHeaders()
      });
      if (!res.ok) throw new Error(`No se pudieron cargar los productos (${res.status}).`);
      const products = await res.json();
      this.sellerProductsCache = Array.isArray(products) ? products : [];

      const countEl = document.getElementById('stat-total-products');
      if (countEl) countEl.textContent = this.sellerProductsCache.length;

      const toolbar = document.getElementById('seller-catalog-toolbar');
      if (toolbar) toolbar.style.display = this.sellerProductsCache.length > 0 ? 'flex' : 'none';

      this.renderReadinessChecklist();
      this.renderFilteredSellerProducts();
    } catch (err) {
      container.innerHTML = '<div style="color: #F87171;">Error al cargar productos.</div>';
    }
  }

  setSellerProductFilter(filter, btn) {
    this.sellerProductFilter = filter || 'all';
    document.querySelectorAll('#seller-catalog-toolbar .dispute-filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    window.gmSound?.('tap');
    this.renderFilteredSellerProducts();
  }

  filterSellerProductsUI() {
    this.renderFilteredSellerProducts();
  }

  renderFilteredSellerProducts() {
    const container = document.getElementById('seller-products-list');
    if (!container) return;

    const allProducts = this.sellerProductsCache || [];
    if (allProducts.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; background: rgba(255,255,255,0.03); border: 1px dashed rgba(200,169,106,0.28); border-radius: 16px; padding: 40px 20px; text-align: center;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:14px;background:rgba(200,169,106,0.12);color:var(--primary);margin-bottom:12px;">${this.icon('croissant', 24)}</div>
          <h4 style="color: var(--text-main); font-size: 1.05rem; margin-bottom: 6px;">Aún no publicaste ningún desayuno o propuesta</h4>
          <p style="color: var(--text-muted); font-size: 0.86rem; max-width: 420px; margin: 0 auto 18px auto;">Subí tus combos de desayuno, boxes sorpresa, tortas o cafés con foto para activar tu tienda y empezar a recibir pedidos.</p>
          <button class="btn-add-prod" onclick="window.sellerPortal.openAddProductModal()">${this.icon('plus', 15)} Publicar mi primer desayuno</button>
        </div>
      `;
      return;
    }

    const q = (document.getElementById('seller-product-search')?.value || '').trim().toLowerCase();
    const filtered = allProducts.filter(p => {
      const isAvailable = p.isAvailable !== false;
      if (this.sellerProductFilter === 'active' && !isAvailable) return false;
      if (this.sellerProductFilter === 'paused' && isAvailable) return false;
      if (q) {
        const hay = `${p.name || ''} ${p.description || ''} ${p.categoryName || ''} ${p.tag || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 32px 16px; color: var(--text-muted); background: rgba(255,255,255,0.02); border: 1px dashed var(--border-color); border-radius: 14px;">
          No hay productos que coincidan con este filtro.
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(p => {
      const isAvailable = p.isAvailable !== false;
      const optionsBadge = Array.isArray(p.options) && p.options.length > 0
        ? `<div class="seller-prod-options-chip">${this.icon('coffee', 12)} ${p.options.length} opciones</div>`
        : '';
      const extrasBadge = Array.isArray(p.extras) && p.extras.length > 0
        ? `<div class="seller-prod-options-chip is-extras">${this.icon('sparkles', 12)} +${p.extras.length} extras pagos</div>`
        : '';
      return `
      <div class="seller-prod-card ${isAvailable ? '' : 'is-paused'}" id="seller-card-${window.app.escapeHTML(String(p.id))}">
        <div class="seller-prod-img-box">
          <img src="${window.app.escapeHTML(window.app.safeImageUrl(p.image))}" alt="${window.app.escapeHTML(p.name)}" loading="lazy">
          <span class="seller-prod-category-badge">${window.app.escapeHTML(p.categoryName || p.category)}</span>
          <span class="seller-prod-stock-pill ${isAvailable ? 'available' : 'paused'}">
            ${isAvailable ? 'Disponible' : 'Pausado · Sin stock'}
          </span>
        </div>
        <div class="seller-prod-body">
          <h4>${window.app.escapeHTML(p.name)}</h4>
          <p>${window.app.escapeHTML(p.description || 'Sin descripción')}</p>
          ${(optionsBadge || extrasBadge) ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px;">${optionsBadge}${extrasBadge}</div>` : ''}
          <div class="seller-prod-meta">
            <span class="seller-prod-price">$${Number(p.price).toLocaleString('es-AR')}</span>
            <span class="seller-prod-portion">${window.app.escapeHTML(p.portion || '1-2 personas')}</span>
          </div>
          <div class="seller-prod-actions seller-prod-actions-enhanced">
            <button type="button" class="btn-card-stock ${isAvailable ? 'is-available' : 'is-paused'}" onclick="window.sellerPortal.toggleProductAvailability(${this.escapeJSAttribute(p.id)}, ${!isAvailable})" title="${isAvailable ? 'Pausar producto (sin stock)' : 'Reactivar producto en la tienda'}">
              ${this.icon(isAvailable ? 'pause' : 'play', 13)}
              <span>${isAvailable ? 'Pausar' : 'Activar'}</span>
            </button>
            <button type="button" class="btn-card-edit" onclick="window.sellerPortal.openEditProductModal(${this.escapeJSAttribute(p.id)})" title="Editar producto completo">
              ${this.icon('edit', 13)}
              <span>Editar</span>
            </button>
            <button type="button" class="btn-card-dup" onclick="window.sellerPortal.openDuplicateProductModal(${this.escapeJSAttribute(p.id)})" title="Duplicar producto">
              ${this.icon('copy', 13)}
            </button>
            <button type="button" class="btn-card-delete" onclick="window.sellerPortal.deleteProduct(${this.escapeJSAttribute(p.id)}, ${this.escapeJSAttribute(p.name)})" title="Eliminar producto">
              ${this.icon('trash', 13)}
            </button>
          </div>
        </div>
      </div>
    `;
    }).join('');
  }

  async toggleProductAvailability(productId, nextAvailable) {
    try {
      const res = await fetch(`/api/seller/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ isAvailable: Boolean(nextAvailable) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cambiar la disponibilidad.');

      const idx = this.sellerProductsCache.findIndex(p => p.id === productId);
      if (idx >= 0) this.sellerProductsCache[idx] = { ...this.sellerProductsCache[idx], isAvailable: Boolean(nextAvailable) };
      window.productManager?.syncWithBackend?.();
      this.renderFilteredSellerProducts();
      window.gmSound?.(nextAvailable ? 'success' : 'tap');
      window.app?.showToast(
        nextAvailable ? 'Producto reactivado en tu vidriera' : 'Producto pausado · Oculto para compradores',
        nextAvailable ? 'success' : 'info'
      );
    } catch (err) {
      window.app?.showToast(err.message || 'Error al actualizar stock', 'error');
    }
  }

  openEditProductModal(productId) {
    const product = this.sellerProductsCache.find(p => p.id === productId);
    if (!product) return;
    window.adminManager?.loadProductForEdit(product, { duplicate: false });
    window.app?.openModal('admin-product-modal');
  }

  openDuplicateProductModal(productId) {
    const product = this.sellerProductsCache.find(p => p.id === productId);
    if (!product) return;
    window.adminManager?.loadProductForEdit(product, { duplicate: true });
    window.app?.openModal('admin-product-modal');
  }

  async renderSellerOrders(manualRefresh = false, silentPoll = false) {
    const container = document.getElementById('seller-orders-list');
    if (!container || !this.currentBusiness) return;

    try {
      const res = await fetch(`/api/seller/orders?businessId=${this.currentBusiness.id}`, {
        headers: this.getAuthHeaders()
      });
      if (!res.ok) throw new Error(`No se pudieron cargar los pedidos (${res.status}).`);
      const orders = await res.json();
      const safeOrders = Array.isArray(orders) ? orders : [];

      // Detectar pedidos nuevos durante polling silencioso
      if (silentPoll && this._knownOrderIds.size > 0) {
        const newPendingOrders = safeOrders.filter(o => o.status === 'pendiente' && !this._knownOrderIds.has(o.id));
        if (newPendingOrders.length > 0) {
          window.gmSound?.('orderSuccess');
          window.app?.showToast('¡Tenés un nuevo pedido pendiente de confirmar!', 'success');
          this.sendBrowserOrderNotification(newPendingOrders[0]);
        }
      }
      this._knownOrderIds = new Set(safeOrders.map(o => o.id));
      this.sellerOrdersCache = safeOrders;

      const countEl = document.getElementById('stat-total-orders');
      if (countEl) countEl.textContent = safeOrders.length;

      // Actualizar KPI de ventas registradas del local (neto merchantPayout o total)
      const revenue = safeOrders
        .filter(o => !['reembolsado'].includes(o.status))
        .reduce((sum, o) => sum + (Number(o.merchantPayout || o.subtotal || o.total || 0)), 0);
      const revEl = document.getElementById('stat-business-rating');
      const revLblEl = document.getElementById('stat-business-rating-label');
      if (revEl) revEl.textContent = `$${revenue.toLocaleString('es-AR')}`;
      if (revLblEl) revLblEl.textContent = 'Neto registrado';

      // Actualizar badge de pedidos pendientes en la pestaña
      const pendingCount = safeOrders.filter(o => (o.status || 'pendiente') === 'pendiente').length;
      const pendingBadge = document.getElementById('seller-pending-orders-badge');
      if (pendingBadge) {
        pendingBadge.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
        pendingBadge.textContent = pendingCount > 9 ? '9+' : String(pendingCount);
      }

      // Actualizar conteos en los chips de filtro
      const filterBar = document.getElementById('seller-orders-filter-bar');
      if (filterBar) {
        const counts = {
          all: safeOrders.length,
          pendiente: pendingCount,
          en_preparacion: safeOrders.filter(o => o.status === 'en_preparacion').length,
          despachado: safeOrders.filter(o => o.status === 'despachado').length,
          entregado: safeOrders.filter(o => o.status === 'entregado').length
        };
        const labels = {
          all: 'Todos',
          pendiente: 'Pendientes',
          en_preparacion: 'En preparación',
          despachado: 'En camino / Listos',
          entregado: 'Entregados'
        };
        filterBar.querySelectorAll('[data-order-filter]').forEach(btn => {
          const key = btn.dataset.orderFilter;
          btn.textContent = `${labels[key] || key}${counts[key] ? ` (${counts[key]})` : ''}`;
        });
      }

      this.renderFilteredSellerOrders();
      if (manualRefresh) {
        window.app?.showToast('Pedidos actualizados', 'success');
      }
    } catch (e) {
      if (!silentPoll) {
        container.innerHTML = '<div style="color: #F87171;">No se pudieron cargar los pedidos. Comprueba tu conexión e inténtalo nuevamente.</div>';
      }
      console.warn('Error cargando pedidos:', e);
    }
  }

  setSellerOrderFilter(filter, btn) {
    this.sellerOrderFilter = filter || 'all';
    document.querySelectorAll('#seller-orders-filter-bar .dispute-filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    window.gmSound?.('tap');
    this.renderFilteredSellerOrders();
  }

  renderFilteredSellerOrders() {
    const container = document.getElementById('seller-orders-list');
    if (!container || !this.currentBusiness) return;

    const allOrders = this.sellerOrdersCache || [];
    if (allOrders.length === 0) {
      container.innerHTML = `
        <div style="background: rgba(255,255,255,0.03); border: 1px solid var(--border-color); border-radius: 14px; padding: 36px 20px; text-align: center; color: var(--text-muted);">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(200,169,106,0.1);color:var(--primary);margin-bottom:10px;">${this.icon('package', 22)}</div>
          <strong style="color: var(--text-main); display: block; margin-bottom: 4px;">Aún no tenés pedidos recibidos</strong>
          <span style="font-size: 0.84rem; display: block; max-width: 420px; margin: 0 auto 14px;">Cuando los clientes realicen pedidos a tu local, aparecerán acá en tiempo real con botón de aceptación rápida y acceso a WhatsApp.</span>
          <button type="button" class="seller-action-pill" style="margin: 0 auto;" onclick="window.sellerPortal.copyStoreShareLink()">
            ${this.icon('link', 14)} Compartir link de mi tienda
          </button>
        </div>
      `;
      return;
    }

    const filtered = this.sellerOrderFilter === 'all'
      ? allOrders
      : allOrders.filter(o => (o.status || 'pendiente') === this.sellerOrderFilter);

    if (filtered.length === 0) {
      container.innerHTML = '<div style="text-align: center; padding: 28px; color: var(--text-muted); border: 1px dashed var(--border-color); border-radius: 12px;">No hay pedidos en este estado.</div>';
      return;
    }

    const statusHuman = {
      pendiente: 'Pendiente',
      en_preparacion: 'En preparación',
      despachado: 'En camino / Listo',
      entregado: 'Entregado',
      en_disputa: 'En disputa',
      reembolsado: 'Reembolsado',
      disputa_cerrada: 'Disputa cerrada'
    };

    const nextStepMap = (status, deliveryType) => {
      if (status === 'pendiente') return { next: 'en_preparacion', label: 'Aceptar y preparar', icon: 'chef' };
      if (status === 'en_preparacion') return { next: 'despachado', label: deliveryType === 'pickup' ? 'Marcar listo para retirar' : 'Marcar en camino', icon: 'delivery' };
      if (status === 'despachado') return { next: 'entregado', label: deliveryType === 'pickup' ? 'Confirmar retiro' : 'Marcar entregado', icon: 'check-circle' };
      return null;
    };

    container.innerHTML = filtered.map(o => {
      const servicePercent = this.getStandardServiceFeePercent();
      const safeOrderId = /^[A-Za-z0-9_-]{1,80}$/.test(String(o.id)) ? String(o.id) : '';
      const validOrderStatuses = ['pendiente', 'en_preparacion', 'despachado', 'entregado', 'en_disputa', 'reembolsado', 'disputa_cerrada'];
      const status = validOrderStatuses.includes(o.status) ? o.status : 'pendiente';
      const customerWaPhone = window.formatWhatsAppPhone
        ? window.formatWhatsAppPhone(o.customerPhone, '')
        : String(o.customerPhone || '').replace(/\D/g, '');
      const nextStep = nextStepMap(status, o.deliveryType);
      const gift = o.giftDetails && o.giftDetails.isGift ? o.giftDetails : null;

      const itemsMarkup = (Array.isArray(o.items) ? o.items : []).map(item => {
        const extrasList = Array.isArray(item.customization?.extras) && item.customization.extras.length > 0
          ? `<div style="margin-left: 12px; color: var(--primary); font-size: 0.78rem;">+ Extras: ${item.customization.extras.map(ex => `${window.app.escapeHTML(ex.name)} ($${Number(ex.price || 0).toLocaleString('es-AR')})`).join(', ')}</div>`
          : '';
        return `
        <div style="margin-top: 5px;">
          <strong>${Number(item.quantity) || 0}x ${window.app.escapeHTML(item.product?.name || 'Producto')}</strong>
          ${item.customization?.beverage ? ` · Infusión: ${window.app.escapeHTML(item.customization.beverage)}` : ''}
          ${item.customization?.flavor ? ` · Opción: ${window.app.escapeHTML(item.customization.flavor)}` : ''}
          ${item.customization?.dedication ? ` · Tarjeta: "${window.app.escapeHTML(item.customization.dedication)}"${item.customization.isAnonymous ? ' (Anónimo)' : (item.customization.cardSignature ? ` — De: ${window.app.escapeHTML(item.customization.cardSignature)}` : '')}` : ''}
          ${item.customization?.note ? ` · Nota: ${window.app.escapeHTML(item.customization.note)}` : ''}
          ${item.customization?.candle ? ' · Velita incluida' : ''}
          ${extrasList}
        </div>
      `;
      }).join('');

      const giftMarkup = gift ? `
        <div class="seller-order-gift-banner">
          <div class="gm-inline-label" style="font-weight: 700; color: var(--primary); margin-bottom: 4px;">
            ${this.icon('gift', 15)}
            <span>DESAYUNO REGALO SORPRESA</span>
          </div>
          <div><strong>Recibe:</strong> ${window.app.escapeHTML(gift.recipientName || 'A confirmar')}${gift.recipientPhone ? ` · Tel: ${window.app.escapeHTML(gift.recipientPhone)}` : ''}</div>
          <div><strong>Coordinación:</strong> ${gift.contactPreference === 'notify_recipient' ? 'Se puede avisar sutilmente al destinatario antes de entregar' : 'Sorpresa total (coordinar solo con el comprador)'}</div>
          ${gift.cardMessage ? `<div><strong>Tarjeta impresa:</strong> "${window.app.escapeHTML(gift.cardMessage)}" ${gift.isAnonymous ? '<em>(Anónimo)</em>' : (gift.cardSignature ? `— De: ${window.app.escapeHTML(gift.cardSignature)}` : '')}</div>` : ''}
        </div>
      ` : '';

      const waStatusMsg = status === 'pendiente'
        ? `Hola ${o.customerName || ''}, somos ${this.currentBusiness.name} (GOD MARKET). ¡Recibimos tu pedido #${safeOrderId} y ya lo estamos confirmando!`
        : status === 'en_preparacion'
          ? `Hola ${o.customerName || ''}, te avisamos desde ${this.currentBusiness.name} que ya estamos preparando tu pedido #${safeOrderId}.`
          : status === 'despachado'
            ? `Hola ${o.customerName || ''}, tu pedido #${safeOrderId} de ${this.currentBusiness.name} ${o.deliveryType === 'pickup' ? 'ya está listo para retirar' : 'salió en camino'}!`
            : `Hola ${o.customerName || ''}, te escribimos desde ${this.currentBusiness.name} por tu pedido #${safeOrderId}.`;

      return `
      <div class="seller-order-card ${status === 'pendiente' ? 'is-urgent-pending' : ''}">
        <div class="seller-order-header">
          <div>
            <strong style="color: #FFF; font-size: 0.96rem;">Pedido #${window.app.escapeHTML(String(o.id))}</strong>
            <div style="font-size: 0.76rem; color: #8CA093;">${window.app.escapeHTML(new Date(o.createdAt).toLocaleString('es-AR'))} · ${o.deliveryType === 'pickup' ? 'Retiro en local' : 'Envío a domicilio'}</div>
          </div>
          <span class="status-badge status-${status}">${window.app.escapeHTML(statusHuman[status] || status)}</span>
        </div>

        ${giftMarkup}

        <div style="font-size: 0.85rem; color: #E5EBE7; background: rgba(0,0,0,0.25); padding: 12px; border-radius: 10px; line-height: 1.55;">
          <strong>Comprador:</strong> ${window.app.escapeHTML(o.customerName || 'Cliente')} (${window.app.escapeHTML(o.customerPhone || 'Sin tel')})<br>
          <strong>Entrega:</strong> ${o.deliveryType === 'pickup' ? 'Retiro en local' : 'Envío a domicilio'} — ${window.app.escapeHTML(o.customerAddress || o.address || 'Garín')}<br>
          ${o.deliveryTime ? `<strong>Fecha / Franja:</strong> <span style="color: var(--primary); font-weight: 600;">${window.app.escapeHTML(o.deliveryTime)}</span><br>` : ''}
          ${o.comments ? `<strong>Indicaciones:</strong> ${window.app.escapeHTML(o.comments)}<br>` : ''}
          <strong>Productos:</strong>${itemsMarkup || ' Sin detalle'}<br>
          <strong>Total del pedido (pago a verificar por fuera):</strong> <span style="color: var(--primary); font-weight: 700;">$${Number(o.total || 0).toLocaleString('es-AR')}</span>
          ${o.isPromoOrder || (Number(o.serviceFee || 0) === 0 && Number(o.waivedServiceFee || 0) > 0)
            ? `<div style="margin-top: 4px; font-size: 0.78rem; color: var(--success); font-weight: 600;">Mes bonificado activo: 0% cargo de servicio (recibís el 100% de tu precio habitual)</div>`
            : (Number(o.serviceFee || 0) > 0
              ? `<div style="margin-top: 4px; font-size: 0.78rem; color: var(--text-muted);">Neto de tu local (precio + envío): <strong style="color:var(--text-main);">$${Number(o.merchantPayout || (Number(o.total || 0) - Number(o.serviceFee || 0))).toLocaleString('es-AR')}</strong> · Cargo GOD MARKET (${servicePercent}%): $${Number(o.serviceFee).toLocaleString('es-AR')}.</div>`
              : '')}
        </div>

        <div class="seller-order-actions-row">
          ${safeOrderId && nextStep ? `
            <button type="button" class="btn-order-next-step" onclick="window.sellerPortal.updateOrderStatus(${this.escapeJSAttribute(safeOrderId)}, ${this.escapeJSAttribute(nextStep.next)})">
              ${this.icon(nextStep.icon, 15)}
              <span>${nextStep.label}</span>
            </button>
          ` : ''}

          ${customerWaPhone ? `
            <a href="https://api.whatsapp.com/send?phone=${customerWaPhone}&text=${encodeURIComponent(waStatusMsg)}" target="_blank" rel="noopener noreferrer" class="seller-action-pill" style="background: rgba(104, 185, 142, 0.14); border-color: rgba(104, 185, 142, 0.34); color: var(--success);">
              ${this.icon('whatsapp', 14)} Avisar por WhatsApp
            </a>
          ` : ''}

          ${safeOrderId ? `
            <button type="button" class="seller-action-pill" onclick="window.sellerPortal.printOrderComanda(${this.escapeJSAttribute(safeOrderId)})" title="Imprimir comanda de cocina y tarjeta dedicatoria">
              ${this.icon('printer', 14)} Comanda
            </button>
          ` : ''}

          ${safeOrderId ? `
            <select aria-label="Cambiar estado del pedido" onchange="window.sellerPortal.updateOrderStatus(${this.escapeJSAttribute(safeOrderId)}, this.value)" style="background: rgba(0,0,0,0.35); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 8px; padding: 7px 10px; font-size: 0.8rem; margin-left: auto;">
              <option value="pendiente" ${status === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="en_preparacion" ${status === 'en_preparacion' ? 'selected' : ''}>En preparación</option>
              <option value="despachado" ${status === 'despachado' ? 'selected' : ''}>En camino / Listo</option>
              <option value="entregado" ${status === 'entregado' ? 'selected' : ''}>Entregado</option>
              ${status === 'en_disputa' ? '<option value="en_disputa" selected>En disputa</option>' : ''}
              ${status === 'reembolsado' ? '<option value="reembolsado" selected>Reembolsado</option>' : ''}
              ${status === 'disputa_cerrada' ? '<option value="disputa_cerrada" selected>Disputa cerrada</option>' : ''}
            </select>
          ` : '<span>Pedido sin identificador válido</span>'}
        </div>
      </div>
    `;
    }).join('');
  }

  printOrderComanda(orderId) {
    const order = (this.sellerOrdersCache || []).find(o => o.id === orderId);
    if (!order || !this.currentBusiness) return;
    const esc = v => window.app ? window.app.escapeHTML(String(v || '')) : String(v || '');
    const gift = order.giftDetails && order.giftDetails.isGift ? order.giftDetails : null;

    const itemLines = (order.items || []).map(it => {
      const extrasStr = Array.isArray(it.customization?.extras) && it.customization.extras.length > 0
        ? `<div style="margin-left:14px;font-size:12px;">+ Extras: ${it.customization.extras.map(ex => esc(ex.name)).join(', ')}</div>`
        : '';
      return `
        <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px dashed #999;">
          <strong style="font-size:15px;">${Number(it.quantity) || 1}x ${esc(it.product?.name || 'Producto')}</strong>
          ${it.customization?.beverage ? `<div style="font-size:12px;">• Infusión: ${esc(it.customization.beverage)}</div>` : ''}
          ${it.customization?.flavor ? `<div style="font-size:12px;">• Opción: ${esc(it.customization.flavor)}</div>` : ''}
          ${it.customization?.candle ? `<div style="font-size:12px;">• INCLUIR VELITA DE CUMPLEAÑOS</div>` : ''}
          ${it.customization?.note ? `<div style="font-size:12px;">• Nota cocina: ${esc(it.customization.note)}</div>` : ''}
          ${extrasStr}
        </div>
      `;
    }).join('');

    const itemDedications = (order.items || [])
      .filter(it => it.customization && it.customization.dedication)
      .map(it => ({
        text: it.customization.dedication,
        sign: it.customization.isAnonymous ? 'Anónimo' : (it.customization.cardSignature || '')
      }));
    const cardToPrint = gift && gift.cardMessage
      ? { text: gift.cardMessage, sign: gift.isAnonymous ? 'Anónimo' : (gift.cardSignature || '') }
      : (itemDedications[0] || null);

    const cardBoxHtml = cardToPrint ? `
      <div style="margin-top:18px;border:2px dashed #333;padding:16px;text-align:center;border-radius:8px;">
        <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px;">TARJETA DEDICATORIA PARA RECORTAR</div>
        <div style="font-family:Georgia,serif;font-style:italic;font-size:18px;line-height:1.4;margin-bottom:8px;">“${esc(cardToPrint.text)}”</div>
        ${cardToPrint.sign ? `<div style="font-size:13px;font-weight:bold;">— ${esc(cardToPrint.sign)}</div>` : ''}
      </div>
    ` : '';

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Comanda #${esc(order.id)}</title>
      <style>body{font-family:Arial,sans-serif;max-width:380px;margin:16px auto;color:#111;line-height:1.45;}h2{margin:0 0 4px;}@media print{.no-print{display:none;}}</style>
    </head><body>
      <div class="no-print" style="margin-bottom:12px;text-align:right;"><button onclick="window.print()" style="padding:8px 14px;font-weight:bold;cursor:pointer;">Imprimir comanda</button></div>
      <h2>${esc(this.currentBusiness.name)}</h2>
      <div style="font-size:13px;margin-bottom:10px;"><strong>COMANDA #${esc(order.id)}</strong> · ${esc(new Date(order.createdAt).toLocaleString('es-AR'))}</div>
      <div style="padding:8px;border:1px solid #111;margin-bottom:12px;font-size:13px;">
        <div><strong>Entrega:</strong> ${order.deliveryType === 'pickup' ? 'RETIRO EN LOCAL' : 'ENVÍO A DOMICILIO'}</div>
        <div><strong>Horario:</strong> ${esc(order.deliveryTime || 'Lo antes posible')}</div>
        <div><strong>Dirección:</strong> ${esc(order.customerAddress || 'Retiro en local')}</div>
        <div><strong>Comprador:</strong> ${esc(order.customerName)} (${esc(order.customerPhone)})</div>
        ${gift ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #999;"><strong>*** REGALO SORPRESA ***</strong><br>Recibe: ${esc(gift.recipientName)}${gift.recipientPhone ? ` (${esc(gift.recipientPhone)})` : ''}<br>Aviso: ${gift.contactPreference === 'notify_recipient' ? 'Avisar sutilmente al destinatario' : 'SORPRESA TOTAL (solo avisar comprador)'}</div>` : ''}
        ${order.comments ? `<div style="margin-top:6px;"><strong>Indicaciones:</strong> ${esc(order.comments)}</div>` : ''}
      </div>
      <div>${itemLines}</div>
      <div style="font-size:15px;font-weight:bold;margin-top:10px;">Total: $${Number(order.total || 0).toLocaleString('es-AR')} (${esc(order.paymentMethod)})</div>
      ${cardBoxHtml}
    </body></html>`;

    const win = window.open('', '_blank', 'width=460,height=680');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
    } else {
      const plain = `COMANDA #${order.id} · ${order.deliveryTime || 'Lo antes posible'}\nCliente: ${order.customerName} (${order.customerPhone})\nDirección: ${order.customerAddress}\nTotal: $${Number(order.total || 0).toLocaleString('es-AR')}`;
      navigator.clipboard?.writeText(plain);
      window.app?.showToast('Comanda copiada al portapapeles', 'success');
    }
  }

  async updateOrderStatus(orderId, status) {
    try {
      const response = await fetch(`/api/seller/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ status })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el estado del pedido.');
      window.gmSound?.('success');
      this.renderSellerOrders();
    } catch (error) {
      alert(error.message || 'Error actualizando estado del pedido');
      this.renderSellerOrders();
    }
  }

  openAddProductModal() {
    window.adminManager?.resetFormForCreate?.();
    if (window.adminManager && typeof window.adminManager.populateBusinessSelect === 'function') {
      window.adminManager.populateBusinessSelect();
    }
    // Seleccionar automáticamente el negocio actual en el select
    const sel = document.getElementById('prod-business');
    if (sel && this.currentBusiness) {
      sel.value = this.currentBusiness.id;
    }
    const priceHint = document.getElementById('prod-price-promo-hint');
    if (priceHint && this.currentBusiness) {
      const servicePercent = this.getStandardServiceFeePercent();
      const pState = window.productManager && typeof window.productManager.getBusinessPromoState === 'function'
        ? window.productManager.getBusinessPromoState(this.currentBusiness)
        : { isPromoActive: Boolean(this.currentBusiness.isPromoActive), promoState: this.currentBusiness.promoState };
      if (pState.isPromoActive) {
        priceHint.style.color = 'var(--success)';
        priceHint.innerHTML = pState.promoState === 'pending_first_product'
          ? '<strong>Este primer producto activará tus 30 días bonificados.</strong> Cargá el mismo precio habitual de tu cafetería: tus clientes comprarán con 0% de cargo de servicio.'
          : `<strong>Mes Lanzamiento activo (0% servicio):</strong> cargá el mismo precio habitual de tu cafetería. El comprador paga exactamente este precio sin el ${servicePercent}% adicional.`;
      } else {
        priceHint.style.color = 'var(--text-muted)';
        priceHint.innerHTML = `Cargá el precio habitual de tu cafetería (recibís el 100% de este valor). El ${servicePercent}% de servicio de GOD MARKET se adiciona al comprador en el carrito.`;
      }
    }
    if (window.app && typeof window.app.openModal === 'function') {
      window.app.openModal('admin-product-modal');
    }
  }

  async editProductPrompt(productId, currentPrice) {
    const newPriceStr = prompt(`Ingrese el nuevo precio para el producto (actual: $${currentPrice}):`, currentPrice);
    if (!newPriceStr) return;
    const newPrice = parseFloat(newPriceStr);
    if (isNaN(newPrice) || newPrice <= 0) {
      alert('Precio inválido');
      return;
    }

    try {
      const res = await fetch(`/api/seller/products/${productId}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ price: newPrice })
      });
      if (res.ok) {
        if (window.productManager) {
          window.productManager.updateProduct?.(productId, { price: newPrice });
          window.productManager.syncWithBackend?.();
        }
        if (window.app && typeof window.app.showToast === 'function') {
          window.gmSound?.('success');
          window.app.showToast('Precio actualizado correctamente');
        }
        this.renderSellerProducts();
      }
    } catch (e) {
      alert('Error actualizando precio');
    }
  }

  async deleteProduct(productId, name) {
    if (!confirm(`¿Estás seguro de que deseas eliminar "${name}" del catálogo?`)) return;

    try {
      const res = await fetch(`/api/seller/products/${productId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      });
      if (res.ok) {
        if (window.productManager) {
          window.productManager.deleteProduct?.(productId);
          window.productManager.syncWithBackend?.();
        }
        if (window.app && typeof window.app.showToast === 'function') {
          window.gmSound?.('remove');
          window.app.showToast(`"${name}" eliminado del catálogo`);
        }
        this.renderSellerProducts();
      }
    } catch (e) {
      alert('Error eliminando producto');
    }
  }

  switchTab(tabName) {
    this.collapseAllSellerMaps();
    this.activeTab = tabName;
    window.gmSound?.('tap');
    document.querySelectorAll('.seller-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.seller-tab-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `tab-pane-${tabName}`);
    });

    if (tabName === 'products') this.renderSellerProducts();
    if (tabName === 'orders') this.renderSellerOrders();
    if (tabName === 'coverage') this.initDashboardCoverageMap();
    if (tabName === 'promo') this.renderSellerOwnPromoOverview();
    if (tabName === 'disputes') this.loadDisputes();
  }

  renderSellerOwnPromoOverview() {
    const container = document.getElementById('seller-own-promo-overview');
    if (!container || !this.currentBusiness) return;

    const state = this.getLiveCurrentBusinessPromoState();
    const servicePercent = this.getStandardServiceFeePercent();
    const samplePrice = 20000;
    const traditionalNet = Math.round(samplePrice * 0.72); // Apps tradicionales cobran ~28% al comercio

    let statusTitle = 'Tu negocio siempre conserva el 100% de su precio de mostrador';
    let statusBody = `En GOD MARKET nunca descontamos comisiones de tu venta. En un desayuno de $${samplePrice.toLocaleString('es-AR')}, recibís $${samplePrice.toLocaleString('es-AR')} completos (frente a ~$${traditionalNet.toLocaleString('es-AR')} en apps tradicionales que descuentan ~28%).`;
    if (state && state.promoState === 'pending_first_product') {
      statusTitle = '¡Tenés 30 días de 0% servicio listos para activar!';
      statusBody = `Cuando subas tu 1° desayuno con foto, arranca tu mes de lanzamiento: tus clientes pagan exactamente tu precio de local sin el ${servicePercent}% de servicio.`;
    } else if (state && state.promoState === 'active') {
      statusTitle = 'Tu Mes Lanzamiento (0% servicio) está activo';
      statusBody = `Tus clientes compran al mismo precio que en tu local sin recargos. Compartí el link de tu tienda en redes para aprovechar cada día del beneficio.`;
    }

    container.innerHTML = `
      <div class="seller-benefit-grid">
        <div class="seller-benefit-card highlight">
          <div class="gm-inline-label" style="color: var(--primary); font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 8px;">
            ${this.icon('award', 14)}
            <span>Estado de tu beneficio</span>
          </div>
          <h4 style="color: var(--cream); font-size: 1.08rem; margin-bottom: 8px;">${statusTitle}</h4>
          <p style="color: var(--cream-muted); font-size: 0.84rem; line-height: 1.55; margin-bottom: 14px;">${statusBody}</p>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button type="button" class="btn-add-prod" style="padding: 8px 14px; font-size: 0.82rem;" onclick="window.sellerPortal.copyStoreShareLink()">
              ${this.icon('link', 14)} Copiar link de mi tienda
            </button>
            <button type="button" class="seller-action-pill" onclick="window.sellerPortal.shareStoreOnWhatsApp()">
              ${this.icon('whatsapp', 14)} Difundir en WhatsApp
            </button>
          </div>
        </div>

        <div class="seller-benefit-card">
          <div class="gm-inline-label" style="color: var(--success); font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 8px;">
            ${this.icon('cash', 14)}
            <span>Simulador de ganancia real</span>
          </div>
          <div class="seller-margin-compare">
            <div class="margin-row">
              <span>Tu desayuno publicado</span>
              <strong>$${samplePrice.toLocaleString('es-AR')}</strong>
            </div>
            <div class="margin-row is-good">
              <span>Recibís en GOD MARKET (0% comisión al local)</span>
              <strong>$${samplePrice.toLocaleString('es-AR')}</strong>
            </div>
            <div class="margin-row is-muted">
              <span>Recibirías en apps tradicionales (~28% comisión)</span>
              <span>$${traditionalNet.toLocaleString('es-AR')}</span>
            </div>
          </div>
          <p style="font-size: 0.76rem; color: var(--text-muted); margin-top: 10px; line-height: 1.45;">
            Ahorrás <strong>$${(samplePrice - traditionalNet).toLocaleString('es-AR')}</strong> por cada box vendido y podés recibir transferencia directa a tu alias.
          </p>
        </div>
      </div>
    `;
  }

  async toggleAdminToolsPrompt() {
    const adminContainer = document.getElementById('promo-admin-container');
    if (adminContainer) adminContainer.style.display = 'block';
    await this.loadPromoAdmin();
    this.syncAdminTabVisibility();
  }

  // ============================================================================
  // COBERTURA & RADIO DE ENTREGAS EN DASHBOARD
  // ============================================================================

  initDashboardCoverageMap() {
    const mapContainer = document.getElementById('dash-radius-map');
    if (!mapContainer || !this.currentBusiness) return;

    this.dashLat = this.currentBusiness.lat !== undefined ? this.currentBusiness.lat : -34.42157;
    this.dashLng = this.currentBusiness.lng !== undefined ? this.currentBusiness.lng : -58.73665;
    this.dashRadius = this.currentBusiness.deliveryRadiusKm !== undefined ? this.currentBusiness.deliveryRadiusKm : 5.0;

    const nameInput = document.getElementById('dash-profile-name');
    const taglineInput = document.getElementById('dash-profile-tagline');
    const descInput = document.getElementById('dash-profile-description');
    const addrInput = document.getElementById('dash-coverage-address');
    const neighInput = document.getElementById('dash-coverage-neighborhood');
    if (nameInput) nameInput.value = this.currentBusiness.name || '';
    if (taglineInput) taglineInput.value = this.currentBusiness.tagline || '';
    if (descInput) descInput.value = this.currentBusiness.description || '';
    this.dashCovers = Array.isArray(this.currentBusiness.covers) && this.currentBusiness.covers.length > 0
      ? [...this.currentBusiness.covers]
      : [this.currentBusiness.cover || 'assets/images/hero_breakfast.webp'];
    this.pendingCoverUrl = null;
    this.renderDashCoversGallery();
    if (addrInput) addrInput.value = this.currentBusiness.address || '';
    if (neighInput) neighInput.value = this.currentBusiness.neighborhood || '';
    const transferAliasInput = document.getElementById('dash-transfer-alias');
    const transferHolderInput = document.getElementById('dash-transfer-holder');
    if (transferAliasInput) transferAliasInput.value = this.currentBusiness.transferAlias || '';
    if (transferHolderInput) transferHolderInput.value = this.currentBusiness.transferAccountHolder || '';
    const phoneInput = document.getElementById('dash-coverage-phone');
    const deliveryFeeInput = document.getElementById('dash-coverage-delivery-fee');
    const freeShippingInput = document.getElementById('dash-coverage-free-shipping');
    const scheduleInput = document.getElementById('dash-coverage-schedule');
    const deliveryTimeInput = document.getElementById('dash-coverage-delivery-time');
    const scheduledToggle = document.getElementById('dash-accepts-scheduled');
    const cutoffSelect = document.getElementById('dash-cutoff-hour');
    const dailyLimitInput = document.getElementById('dash-daily-limit');
    if (phoneInput) phoneInput.value = this.currentBusiness.phone || '';
    if (deliveryFeeInput) deliveryFeeInput.value = this.currentBusiness.deliveryFee !== undefined ? this.currentBusiness.deliveryFee : 1500;
    if (freeShippingInput) freeShippingInput.value = this.currentBusiness.freeShippingFrom !== undefined ? this.currentBusiness.freeShippingFrom : 45000;
    if (scheduleInput) scheduleInput.value = this.currentBusiness.schedule || '';
    this.populateScheduleBuilder('dash', this.currentBusiness);
    if (deliveryTimeInput) deliveryTimeInput.value = this.currentBusiness.deliveryTime || '';
    if (scheduledToggle) scheduledToggle.checked = this.currentBusiness.acceptsScheduledOrders !== false;
    if (cutoffSelect) cutoffSelect.value = (this.currentBusiness.orderCutoffHour !== null && this.currentBusiness.orderCutoffHour !== undefined) ? String(this.currentBusiness.orderCutoffHour) : '';
    if (dailyLimitInput) dailyLimitInput.value = this.currentBusiness.dailyOrderLimit !== undefined ? this.currentBusiness.dailyOrderLimit : 0;

    this.updateDashboardRadius(this.dashRadius);
    if (!window.L) return;

    if (!this.dashMap) {
      this.dashMap = L.map('dash-radius-map', {
        zoomControl: true,
        attributionControl: false
      }).setView([this.dashLat, this.dashLng], 13);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19
      }).addTo(this.dashMap);

      const customIcon = L.divIcon({
        className: 'custom-seller-map-pin',
        html: `<div class="custom-seller-pin">${this.avatarIcon(this.currentBusiness.avatar, 18)}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 38]
      });

      this.dashMarker = L.marker([this.dashLat, this.dashLng], {
        draggable: true,
        icon: customIcon
      }).addTo(this.dashMap);

      this.dashCircle = L.circle([this.dashLat, this.dashLng], {
        radius: this.dashRadius * 1000,
        color: '#C8A96A',
        weight: 2,
        fillColor: '#4E9F77',
        fillOpacity: 0.22
      }).addTo(this.dashMap);

      this.dashMarker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.setDashboardCoords(pos.lat, pos.lng);
      });

      this.dashMap.on('click', (e) => {
        this.setDashboardCoords(e.latlng.lat, e.latlng.lng);
      });
    } else {
      this.dashMarker.setLatLng([this.dashLat, this.dashLng]);
      this.dashCircle.setLatLng([this.dashLat, this.dashLng]);
      this.dashCircle.setRadius(this.dashRadius * 1000);
    }

    setTimeout(() => {
      if (this.dashMap) {
        this.dashMap.invalidateSize();
        this.fitSellerMapToCircle(this.dashMap, this.dashCircle, false);
      }
    }, 200);
  }

  setDashboardCoords(lat, lng) {
    this.dashLat = parseFloat(lat.toFixed(5));
    this.dashLng = parseFloat(lng.toFixed(5));

    if (this.dashMarker) this.dashMarker.setLatLng([this.dashLat, this.dashLng]);
    if (this.dashCircle) this.dashCircle.setLatLng([this.dashLat, this.dashLng]);
  }

  updateDashboardRadius(km, opts = {}) {
    this.dashRadius = km;
    const slider = document.getElementById('dash-radius-slider');
    const valBadge = document.getElementById('dash-radius-val');

    if (slider) slider.value = km;
    if (valBadge) valBadge.textContent = `${km.toFixed(1)} km`;

    if (this.dashCircle) {
      this.dashCircle.setRadius(km * 1000);
      this.fitSellerMapToCircle(this.dashMap, this.dashCircle, opts.animate !== false);
    }

    document.querySelectorAll('#dash-map-shell .radius-chip').forEach(chip => {
      chip.classList.toggle('active', parseFloat(chip.textContent) === km);
    });
  }

  detectDashboardLocationGPS() {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta geolocalización GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.setDashboardCoords(pos.coords.latitude, pos.coords.longitude);
        this.fitSellerMapToCircle(this.dashMap, this.dashCircle, true);
        if (window.app && typeof window.app.showToast === 'function') {
          window.app.showToast('Ubicación actualizada por GPS', 'success');
        }
      },
      (err) => {
        console.warn('GPS error:', err);
        alert('No se pudo obtener la ubicación GPS automáticamente. Podés hacer clic en el mapa para marcar tu local.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }

  renderDashCoversGallery() {
    const container = document.getElementById('dash-covers-gallery');
    const countEl = document.getElementById('dash-covers-count');
    if (!container) return;
    if (!Array.isArray(this.dashCovers) || this.dashCovers.length === 0) {
      this.dashCovers = [this.currentBusiness?.cover || 'assets/images/hero_breakfast.webp'];
    }
    if (countEl) {
      countEl.textContent = `${this.dashCovers.length} de 6 fotos · La N° 1 es tu portada principal`;
    }
    const addTileHtml = this.dashCovers.length < 6 ? `
      <button type="button" class="dash-cover-upload-tile" onclick="document.getElementById('dash-cover-file-input')?.click()" title="Subir fotos propias desde tu celular o PC">
        <span class="upload-tile-icon">${this.icon('camera', 20)}</span>
        <strong>Subir mi foto</strong>
        <small>Hasta ${6 - this.dashCovers.length} más</small>
      </button>
    ` : '';
    container.innerHTML = addTileHtml + this.dashCovers.map((url, idx) => `
      <div class="dash-cover-card ${idx === 0 ? 'is-primary' : ''}">
        <span class="cover-order-badge">${idx === 0 ? '1 · Principal' : idx + 1}</span>
        <img src="${window.app.escapeHTML(window.app.safeImageUrl(url, 'assets/images/hero_breakfast.webp'))}" alt="Portada ${idx + 1}">
        <div class="dash-cover-card-actions">
          ${idx > 0 ? `<button type="button" onclick="window.sellerPortal.makeDashCoverPrimary(${idx})" title="Usar como portada principal">Principal</button>` : '<span class="dash-cover-primary-lbl">Activa</span>'}
          ${this.dashCovers.length > 1 ? `<button type="button" class="danger" onclick="window.sellerPortal.removeDashCover(${idx})" title="Quitar foto">Quitar</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  makeDashCoverPrimary(index) {
    if (!Array.isArray(this.dashCovers) || index <= 0 || index >= this.dashCovers.length) return;
    const [picked] = this.dashCovers.splice(index, 1);
    this.dashCovers.unshift(picked);
    this.renderDashCoversGallery();
    window.gmSound?.('tap');
    window.app?.showToast('Portada principal cambiada. Tocá "Guardar cambios" para aplicar.', 'info');
  }

  removeDashCover(index) {
    if (!Array.isArray(this.dashCovers) || this.dashCovers.length <= 1) return;
    this.dashCovers.splice(index, 1);
    this.renderDashCoversGallery();
    window.gmSound?.('remove');
  }

  async handleCoverPhotoUpload(input) {
    const files = Array.from((input && input.files) || []);
    if (!files.length) return;
    const remaining = Math.max(0, 6 - this.dashCovers.length);
    if (remaining === 0) {
      window.app?.showToast('Ya tenés 6 fotos en tu galería. Quitá alguna para sumar otra.', 'warn');
      input.value = '';
      return;
    }
    window.app?.showToast('Subiendo fotos de portada...', 'info');
    let added = 0;
    for (const file of files.slice(0, remaining)) {
      try {
        const uploadedUrl = await window.cloudinaryService.uploadImage(file);
        if (uploadedUrl && !this.dashCovers.includes(uploadedUrl)) {
          this.dashCovers.push(uploadedUrl);
          added += 1;
        }
      } catch (_) {}
    }
    input.value = '';
    this.renderDashCoversGallery();
    if (added > 0) {
      window.gmSound?.('success');
      window.app?.showToast(`${added} ${added === 1 ? 'foto sumada' : 'fotos sumadas'}. Tocá "Guardar cambios" para publicar.`, 'success');
    } else {
      window.app?.showToast('No se pudo cargar la imagen de portada.', 'error');
    }
  }

  async saveCoverageSettings() {
    if (!this.currentBusiness) return;

    const name = document.getElementById('dash-profile-name')?.value.trim() || this.currentBusiness.name;
    const tagline = document.getElementById('dash-profile-tagline')?.value.trim() || this.currentBusiness.tagline;
    const description = document.getElementById('dash-profile-description')?.value.trim() || this.currentBusiness.description;
    const address = document.getElementById('dash-coverage-address')?.value.trim() || this.currentBusiness.address;
    const neighborhood = document.getElementById('dash-coverage-neighborhood')?.value.trim() || this.currentBusiness.neighborhood;
    const transferAlias = document.getElementById('dash-transfer-alias')?.value.trim() || '';
    const transferAccountHolder = document.getElementById('dash-transfer-holder')?.value.trim() || '';
    const phoneVal = document.getElementById('dash-coverage-phone')?.value.trim() || this.currentBusiness.phone || '';
    const feeRaw = document.getElementById('dash-coverage-delivery-fee')?.value;
    const deliveryFee = feeRaw !== undefined && feeRaw !== '' && Number.isFinite(Number(feeRaw))
      ? Math.max(0, Number(feeRaw))
      : (this.currentBusiness.deliveryFee !== undefined ? this.currentBusiness.deliveryFee : 1500);
    const freeShipRaw = document.getElementById('dash-coverage-free-shipping')?.value;
    const freeShippingFrom = freeShipRaw !== undefined && freeShipRaw !== '' && Number.isFinite(Number(freeShipRaw))
      ? Math.max(0, Number(freeShipRaw))
      : (this.currentBusiness.freeShippingFrom !== undefined ? this.currentBusiness.freeShippingFrom : 45000);
    const acceptsScheduledOrders = document.getElementById('dash-accepts-scheduled')?.checked !== false;
    const cutoffRaw = document.getElementById('dash-cutoff-hour')?.value ?? '';
    const orderCutoffHour = cutoffRaw === '' ? null : parseInt(cutoffRaw, 10);
    const dailyLimitRaw = document.getElementById('dash-daily-limit')?.value;
    const dailyOrderLimit = dailyLimitRaw !== undefined && dailyLimitRaw !== '' && Number.isFinite(Number(dailyLimitRaw))
      ? Math.max(0, Math.floor(Number(dailyLimitRaw)))
      : (this.currentBusiness.dailyOrderLimit || 0);
    const schedData = this.getScheduleData('dash');
    if (!schedData.valid) {
      window.app?.showToast(schedData.error || 'Revisá tu horario de atención.', 'warn');
      return;
    }
    const schedule = schedData.schedule || document.getElementById('dash-coverage-schedule')?.value.trim() || this.currentBusiness.schedule || '';
    const deliveryTime = document.getElementById('dash-coverage-delivery-time')?.value.trim() || this.currentBusiness.deliveryTime || '';
    const btn = document.getElementById('btn-save-dash-coverage');

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Guardando cambios...';
    }

    const safeCovers = Array.isArray(this.dashCovers) && this.dashCovers.length > 0
      ? [...this.dashCovers]
      : [this.currentBusiness.cover || 'assets/images/hero_breakfast.webp'];

    const updates = {
      name,
      tagline,
      description,
      cover: safeCovers[0],
      covers: safeCovers,
      lat: this.dashLat,
      lng: this.dashLng,
      deliveryRadiusKm: this.dashRadius,
      address,
      neighborhood,
      transferAlias,
      transferAccountHolder,
      phone: phoneVal,
      deliveryFee,
      freeShippingFrom,
      acceptsScheduledOrders,
      orderCutoffHour,
      dailyOrderLimit,
      schedule,
      scheduleMode: schedData.scheduleMode,
      scheduleDays: schedData.scheduleDays,
      scheduleSlots: schedData.scheduleSlots,
      deliveryTime
    };

    try {
      const res = await fetch('/api/seller/profile', {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          businessId: this.currentBusiness.id,
          updates
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al actualizar');

      this.currentBusiness = data.business;
      this.pendingCoverUrl = null;
      localStorage.setItem('godmarket_business', JSON.stringify(this.currentBusiness));

      // Actualizar en el catálogo en memoria de la app cliente
      if (window.productManager) {
        const existing = window.productManager.businesses.find(b => b.id === this.currentBusiness.id);
        if (existing) {
          Object.assign(existing, this.currentBusiness);
          window.productManager.saveBusinesses(window.productManager.businesses);
        }
        window.productManager.syncWithBackend?.();
      }

      this.renderDashboardHeader();

      if (window.app && typeof window.app.showToast === 'function') {
        window.gmSound?.('success');
        window.app.showToast(`Perfil y envíos guardados · Radio: ${this.dashRadius} km`, 'success');
      }
    } catch (err) {
      console.error('Error guardando cobertura:', err);
      window.app?.showToast(err.message || 'Error al guardar cambios', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${this.icon('save', 16)} <span>Guardar perfil, envíos y pagos</span>`;
      }
    }
  }

  viewStoreAsCustomer() {
    this.showCustomerMarketplace();
    if (this.currentBusiness && window.app) {
      if (typeof window.app.setBusiness === 'function') {
        window.app.setBusiness(this.currentBusiness.id);
      } else if (typeof window.app.filterByBusiness === 'function') {
        window.app.filterByBusiness(this.currentBusiness.id);
      }
      window.app.showToast(`Viendo tu vidriera "${this.currentBusiness.name}" como cliente`);
    }
  }

  logout() {
    if (!confirm('¿Deseas cerrar la sesión de vendedor?')) return;
    if (this.ordersPollInterval) {
      clearInterval(this.ordersPollInterval);
      this.ordersPollInterval = null;
    }
    this.clearSavedSession();
    localStorage.setItem('godmarket_role', 'cliente');
    this.showCustomerMarketplace();
    if (window.app && typeof window.app.showToast === 'function') {
      window.app.showToast('Sesión cerrada. Volviste a la tienda como cliente.');
    }
  }


  // ────────────────────────────────────────────────────────────
  // PROGRAMA COMERCIOS FUNDADORES: MINUTERO 30 DÍAS & PANEL ADMIN
  // ────────────────────────────────────────────────────────────

  updateFoundingPromoCallouts() {
    const authBanner = document.getElementById('promo-slots-auth-banner');
    const onboardBanner = document.getElementById('promo-slots-onboard-banner');
    const p = this.promoProgram;

    if (!p || !p.enabled || p.remainingSlots <= 0) {
      if (authBanner) authBanner.style.display = 'none';
      if (onboardBanner) onboardBanner.style.display = 'none';
      return;
    }

    const days = Number(p.promoDurationDays) || 30;
    const slotsLabel = `BENEFICIO COMERCIO FUNDADOR · QUEDAN ${p.remainingSlots} DE ${p.maxPromoBusinesses} CUPOS`;

    if (authBanner) {
      authBanner.style.display = 'block';
      const badge = authBanner.querySelector('.founding-promo-badge');
      if (badge) badge.textContent = slotsLabel;
    }
    if (onboardBanner) {
      onboardBanner.style.display = 'block';
      const badge = onboardBanner.querySelector('.founding-promo-badge');
      if (badge) badge.textContent = `${slotsLabel} (${days} DÍAS 0% SERVICIO)`;
    }
  }

  getLiveCurrentBusinessPromoState() {
    if (!this.currentBusiness) return null;
    if (window.productManager && typeof window.productManager.getBusinessPromoState === 'function') {
      return window.productManager.getBusinessPromoState(this.currentBusiness);
    }
    const expMs = this.currentBusiness.promoExpiresAt ? new Date(this.currentBusiness.promoExpiresAt).getTime() : 0;
    const msRemaining = expMs ? Math.max(0, expMs - Date.now()) : 0;
    return {
      promoEligible: Boolean(this.currentBusiness.promoEligible),
      promoState: !this.currentBusiness.promoEligible
        ? 'standard'
        : (!this.currentBusiness.promoStartedAt ? 'pending_first_product' : (msRemaining > 0 ? 'active' : 'expired')),
      isPromoActive: Boolean(this.currentBusiness.promoEligible && (!this.currentBusiness.promoStartedAt || msRemaining > 0)),
      promoDurationDays: Number(this.currentBusiness.promoDurationDays) || 30,
      promoStartedAt: this.currentBusiness.promoStartedAt || null,
      promoExpiresAt: this.currentBusiness.promoExpiresAt || null,
      promoMsRemaining: msRemaining
    };
  }

  formatDurationParts(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return {
      days: String(days).padStart(2, '0'),
      hours: String(hours).padStart(2, '0'),
      minutes: String(minutes).padStart(2, '0'),
      seconds: String(seconds).padStart(2, '0')
    };
  }

  startPromoCountdownTicker() {
    if (this.promoTickerInterval) {
      clearInterval(this.promoTickerInterval);
    }
    this.promoTickerInterval = setInterval(() => {
      const portal = document.getElementById('seller-portal-view');
      if (!portal || !portal.classList.contains('active')) return;
      this.renderPromoCountdownBanner(false);
    }, 1000);
  }

  renderPromoCountdownBanner(forceFullRender = false) {
    const banner = document.getElementById('seller-promo-timer-banner');
    if (!banner || !this.currentBusiness) return;

    const state = this.getLiveCurrentBusinessPromoState();
    if (!state) {
      banner.style.display = 'none';
      return;
    }

    banner.style.display = 'block';
    const durationDays = Number(state.promoDurationDays) || 30;
    const totalMs = durationDays * 24 * 60 * 60 * 1000;

    // Si ya está renderizado en modo 'active' y no pedimos full render, solo actualizamos los números del minutero sin parpadeo
    if (!forceFullRender && state.promoState === 'active' && this._lastRenderedPromoState === 'active') {
      const parts = this.formatDurationParts(state.promoMsRemaining);
      const dEl = document.getElementById('promo-cd-days');
      const hEl = document.getElementById('promo-cd-hours');
      const mEl = document.getElementById('promo-cd-mins');
      const sEl = document.getElementById('promo-cd-secs');
      const barEl = document.getElementById('promo-cd-progress-fill');
      if (dEl && hEl && mEl && sEl) {
        dEl.textContent = parts.days;
        hEl.textContent = parts.hours;
        mEl.textContent = parts.minutes;
        sEl.textContent = parts.seconds;
        if (barEl) {
          const pct = Math.max(2, Math.min(100, (state.promoMsRemaining / totalMs) * 100));
          barEl.style.width = pct.toFixed(1) + '%';
        }
        return;
      }
    }

    this._lastRenderedPromoState = state.promoState;

    if (state.promoState === 'pending_first_product') {
      const slotInfo = this.currentBusiness.promoSlotNumber ? ` · Comercio Fundador #${this.currentBusiness.promoSlotNumber}` : '';
      const servicePercent = this.getStandardServiceFeePercent();
      banner.className = 'seller-promo-timer-banner state-pending';
      banner.innerHTML = `
        <div class="promo-timer-top">
          <div>
            <span class="promo-timer-pill pending">${this.icon('award', 13)} MES BONIFICADO LISTO PARA ACTIVAR${slotInfo}</span>
            <h4 class="promo-timer-heading">${durationDays} días completos con 0% Cargo de Servicio (${servicePercent}% bonificado para tus clientes)</h4>
            <p class="promo-timer-desc">
              <strong>No perdés ni un solo día por registrarte antes:</strong> tu reloj de ${durationDays} días queda en pausa y <strong>comienza recién cuando subís tu primer producto con foto</strong>. Publicá tus productos al mismo precio habitual de tu local.
            </p>
          </div>
          <div class="promo-countdown-boxes paused" title="El reloj comenzará cuando publiques tu 1° producto">
            <div class="cd-box"><span>${String(durationDays).padStart(2, '0')}</span><small>DÍAS</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span>00</span><small>HS</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span>00</span><small>MIN</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span>00</span><small>SEG</small></div>
          </div>
        </div>
        <div class="promo-timer-actions">
          <button type="button" class="btn-activate-promo-upload" onclick="window.sellerPortal.openAddProductModal()">
            ${this.icon('upload', 15)} Subir mi 1° producto con foto y activar los ${durationDays} días
          </button>
        </div>
      `;
      return;
    }

    if (state.promoState === 'active') {
      const parts = this.formatDurationParts(state.promoMsRemaining);
      const servicePercent = this.getStandardServiceFeePercent();
      const pct = Math.max(2, Math.min(100, (state.promoMsRemaining / totalMs) * 100));
      const expStr = state.promoExpiresAt
        ? new Date(state.promoExpiresAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
        : '';
      const slotInfo = this.currentBusiness.promoSlotNumber ? ` · Comercio Fundador #${this.currentBusiness.promoSlotNumber}` : '';

      banner.className = 'seller-promo-timer-banner state-active';
      banner.innerHTML = `
        <div class="promo-timer-top">
          <div>
            <span class="promo-timer-pill active">${this.icon('clock', 13)} MES LANZAMIENTO EN CURSO · 0% SERVICIO${slotInfo}</span>
            <h4 class="promo-timer-heading">Tus clientes compran al mismo precio habitual de tu local</h4>
            <p class="promo-timer-desc">
              El cargo por servicio del <strong>${servicePercent}% de GOD MARKET está 100% bonificado ($0)</strong> para tus compradores${expStr ? ` hasta el <strong>${window.app.escapeHTML(expStr)}</strong>` : ''}. Aprovechá para difundir tu tienda y sumar ventas sin recargos.
            </p>
          </div>
          <div class="promo-countdown-boxes live">
            <div class="cd-box"><span id="promo-cd-days">${parts.days}</span><small>DÍAS</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span id="promo-cd-hours">${parts.hours}</span><small>HS</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span id="promo-cd-mins">${parts.minutes}</span><small>MIN</small></div>
            <div class="cd-sep">:</div>
            <div class="cd-box"><span id="promo-cd-secs">${parts.seconds}</span><small>SEG</small></div>
          </div>
        </div>
        <div class="promo-progress-track">
          <div id="promo-cd-progress-fill" class="promo-progress-fill" style="width: ${pct.toFixed(1)}%;"></div>
        </div>
      `;
      return;
    }

    // Estado estándar o promoción finalizada luego de los 30 días
    const servicePercent = this.getStandardServiceFeePercent();
    banner.className = 'seller-promo-timer-banner state-standard';
    banner.innerHTML = `
      <div class="promo-timer-top">
        <div>
          <span class="promo-timer-pill standard">MODALIDAD ESTÁNDAR GOD MARKET ACTIVA</span>
          <h4 class="promo-timer-heading">${state.promoState === 'expired' ? 'Período promocional de 30 días completado' : 'Precios habituales de local protegidos'}</h4>
          <p class="promo-timer-desc">
            Seguís cobrando el <strong>100% del precio habitual</strong> publicado en tus productos. El cargo de servicio del <strong>${servicePercent}% de GOD MARKET</strong> es abonado directamente por el comprador al finalizar su pedido.
          </p>
        </div>
      </div>
    `;
  }

  async loadPromoAdmin() {
    const container = document.getElementById('promo-admin-container');
    if (!container) return;

    let adminToken = this.getAdminToken();
    if (!adminToken) {
      const token = prompt('Ingresá el token de administrador de GOD MARKET para gestionar los cupos y los 30 días:');
      if (!token) {
        container.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);">Ingresá tu token de administrador haciendo clic en "Actualizar panel".</div>';
        return;
      }
      localStorage.setItem('godmarket_admin_token', token);
      adminToken = token;
    }

    container.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);">Cargando panel de cafeterías fundadoras...</div>';

    try {
      const res = await fetch('/api/admin/promo', {
        headers: { 'x-admin-token': adminToken }
      });

      if (res.status === 403) {
        localStorage.removeItem('godmarket_admin_token');
        container.innerHTML = '<div style="text-align:center;padding:30px;color:var(--danger);">Token de administrador incorrecto. Presioná "Actualizar panel" para reintentar.</div>';
        return;
      }

      const data = await res.json();
      this.renderPromoAdminPanel(data);
    } catch (err) {
      container.innerHTML = '<div style="text-align:center;padding:30px;color:var(--danger);">Error de conexión al cargar el panel de promociones.</div>';
    }
  }

  renderPromoAdminPanel(data) {
    const container = document.getElementById('promo-admin-container');
    if (!container || !data) return;

    const settings = data.settings || { enabled: true, maxPromoBusinesses: 5, promoDurationDays: 30 };
    const configuredRate = Number(settings.standardServiceFeeRate);
    const servicePercent = Math.round((Number.isFinite(configuredRate) ? configuredRate : 0.2) * 100);
    const businesses = Array.isArray(data.businesses) ? data.businesses : [];
    const totalProducts = businesses.reduce((sum, b) => sum + (b.productsCount || 0), 0);
    const totalOrders = businesses.reduce((sum, b) => sum + (b.ordersCount || 0), 0);

    const bizCardsHtml = businesses.length === 0
      ? `<div style="text-align:center;padding:32px;background:var(--bg-surface);border-radius:16px;border:1px dashed var(--border-color);color:var(--text-muted);">Aún no hay cafeterías registradas. Las primeras <strong>${settings.maxPromoBusinesses}</strong> cafeterías recibirán automáticamente sus <strong>${settings.promoDurationDays} días sin el ${servicePercent}% de servicio</strong> al registrarse y subir su primera foto.</div>`
      : businesses.map(b => {
          let badgeHtml = `<span class="dispute-status-badge" style="background:rgba(255,255,255,0.06);color:var(--text-muted);">Estándar (${servicePercent}% al comprador)</span>`;
          let timerDetail = `El comprador abona el ${servicePercent}% de servicio GOD MARKET.`;

          if (b.promoState === 'pending_first_product') {
            badgeHtml = '<span class="dispute-status-badge" style="background:rgba(217,155,82,0.14);color:var(--warning);border:1px solid rgba(217,155,82,0.3);">Esperando 1° foto (' + (b.promoDurationDays || 30) + 'd listos)</span>';
            timerDetail = 'Registrado como fundador. Los 30 días arrancarán cuando suba su primer producto.';
          } else if (b.promoState === 'active') {
            const parts = this.formatDurationParts(b.promoMsRemaining || 0);
            badgeHtml = '<span class="dispute-status-badge" style="background:rgba(104,185,142,0.14);color:var(--success);border:1px solid rgba(104,185,142,0.3);">0% servicio · Quedan ' + parts.days + 'd ' + parts.hours + 'h ' + parts.minutes + 'm</span>';
            const expDate = b.promoExpiresAt ? new Date(b.promoExpiresAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
            timerDetail = `Vence el ${expDate} · Luego pasa automáticamente al ${servicePercent}% de servicio.`;
          } else if (b.promoState === 'expired') {
            badgeHtml = `<span class="dispute-status-badge" style="background:rgba(223,107,99,0.12);color:var(--danger);border:1px solid rgba(223,107,99,0.28);">30 días finalizados (${servicePercent}% activo)</span>`;
            timerDetail = `Completó su primer mes bonificado. Ahora opera con el ${servicePercent}% estándar.`;
          }

          return `
            <div class="dispute-card">
              <div class="dispute-card-header">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:10px;background:rgba(200,169,106,0.1);color:var(--primary);">${this.avatarIcon(b.avatar, 18)}</span>
                  <div>
                    <strong style="color:var(--text-main);font-size:0.95rem;">${window.app.escapeHTML(b.name)}</strong>
                    <div style="font-size:0.78rem;color:var(--text-muted);">${window.app.escapeHTML(b.neighborhood || 'Garín')} · ${b.productsCount || 0} productos · ${b.ordersCount || 0} pedidos</div>
                  </div>
                </div>
                ${badgeHtml}
              </div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:12px;">
                ${timerDetail}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="dispute-refund-btn" style="padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:600;cursor:pointer;"
                  onclick="window.sellerPortal.updateBusinessPromoAdmin(${this.escapeJSAttribute(b.id)}, 'start_30d')">
                  Activar / reiniciar 30 días
                </button>
                <button type="button" class="dispute-mark-btn" style="padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:600;cursor:pointer;"
                  onclick="window.sellerPortal.updateBusinessPromoAdmin(${this.escapeJSAttribute(b.id)}, 'pending_first_product')">
                  Esperar 1° producto (30d intactos)
                </button>
                <button type="button" class="dispute-filter-btn" style="padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:600;cursor:pointer;"
                  onclick="window.sellerPortal.updateBusinessPromoAdmin(${this.escapeJSAttribute(b.id)}, 'extend_15d')">
                  + Sumar 15 días
                </button>
                <button type="button" class="dispute-reject-btn" style="padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:600;cursor:pointer;"
                  onclick="window.sellerPortal.updateBusinessPromoAdmin(${this.escapeJSAttribute(b.id)}, 'end_promo')">
                  Pasar a ${servicePercent}% estándar
                </button>
              </div>
            </div>
          `;
        }).join('');

    container.innerHTML = `
      <!-- Métricas de Tracción para Venta Comercial a Otras Cafeterías -->
      <div class="promo-admin-metrics-grid">
        <div class="promo-metric-card">
          <span class="promo-metric-val">${businesses.length}</span>
          <span class="promo-metric-lbl">Cafeterías activas</span>
        </div>
        <div class="promo-metric-card">
          <span class="promo-metric-val" style="color:var(--success);">${data.usedSlots} / ${settings.maxPromoBusinesses}</span>
          <span class="promo-metric-lbl">Cupos fundadores usados</span>
        </div>
        <div class="promo-metric-card">
          <span class="promo-metric-val">${totalProducts}</span>
          <span class="promo-metric-lbl">Productos en carta</span>
        </div>
        <div class="promo-metric-card">
          <span class="promo-metric-val" style="color:var(--primary);">${totalOrders}</span>
          <span class="promo-metric-lbl">Pedidos generados</span>
        </div>
      </div>

      <!-- Configuración de Cupos (3 o 5 Cafeterías Fundadoras) -->
      <div class="dispute-card" style="margin-bottom: 18px; border-color: rgba(200,169,106,0.28);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px;">
          <div>
            <h4 style="color:var(--text-main);font-size:1rem;margin-bottom:2px;">Cupos de cafeterías con 1er mes sin el ${servicePercent}% de servicio</h4>
            <p style="font-size:0.8rem;color:var(--text-muted);margin:0;">Elegí cuántas cafeterías entran automáticamente con 30 días al 0% (quedan <strong>${data.remainingSlots}</strong> cupos libres).</p>
          </div>
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.82rem;color:var(--text-main);cursor:pointer;font-weight:600;">
            <input type="checkbox" id="admin-promo-enabled" ${settings.enabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary);" onchange="window.sellerPortal.savePromoSettingsAdmin()">
            Asignación automática activa
          </label>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="dispute-filter-btn ${settings.maxPromoBusinesses === 3 ? 'active' : ''}" onclick="window.sellerPortal.setPromoMaxQuick(3)">3 cafeterías</button>
          <button type="button" class="dispute-filter-btn ${settings.maxPromoBusinesses === 5 ? 'active' : ''}" onclick="window.sellerPortal.setPromoMaxQuick(5)">5 cafeterías</button>
          <button type="button" class="dispute-filter-btn ${settings.maxPromoBusinesses === 10 ? 'active' : ''}" onclick="window.sellerPortal.setPromoMaxQuick(10)">10 cafeterías</button>
          <div style="display:inline-flex;align-items:center;gap:6px;margin-left:auto;">
            <span style="font-size:0.78rem;color:var(--text-muted);">Cupos:</span>
            <input type="number" id="admin-promo-max-input" value="${settings.maxPromoBusinesses}" min="0" max="500" style="width:68px;background:var(--bg-elevated);border:1px solid var(--border-color);color:var(--text-main);border-radius:8px;padding:6px 8px;font-size:0.84rem;">
            <span style="font-size:0.78rem;color:var(--text-muted);">Días:</span>
            <input type="number" id="admin-promo-days-input" value="${settings.promoDurationDays || 30}" min="1" max="365" style="width:68px;background:var(--bg-elevated);border:1px solid var(--border-color);color:var(--text-main);border-radius:8px;padding:6px 8px;font-size:0.84rem;">
            <button type="button" class="btn-add-prod" style="padding:7px 14px;font-size:0.8rem;" onclick="window.sellerPortal.savePromoSettingsAdmin()">Guardar</button>
          </div>
        </div>
      </div>

      <h4 style="color:var(--text-main);font-size:0.95rem;margin-bottom:10px;">Estado del minutero de 30 días por cafetería</h4>
      <div>${bizCardsHtml}</div>
    `;
  }

  async setPromoMaxQuick(maxCount) {
    const input = document.getElementById('admin-promo-max-input');
    if (input) input.value = maxCount;
    await this.savePromoSettingsAdmin();
  }

  async savePromoSettingsAdmin() {
    const enabled = document.getElementById('admin-promo-enabled')?.checked ?? true;
    const maxPromoBusinesses = parseInt(document.getElementById('admin-promo-max-input')?.value || '5', 10);
    const promoDurationDays = parseInt(document.getElementById('admin-promo-days-input')?.value || '30', 10);

    try {
      const res = await fetch('/api/admin/promo/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': this.getAdminToken()
        },
        body: JSON.stringify({ enabled, maxPromoBusinesses, promoDurationDays })
      });
      if (res.ok) {
        if (window.app) window.app.showToast(`Cupos actualizados: ${maxPromoBusinesses} cafeterías (${promoDurationDays} días a 0%)`);
        await this.loadConfig();
        await this.loadPromoAdmin();
      }
    } catch (e) {
      if (window.app) window.app.showToast('Error guardando configuración de cupos', 'error');
    }
  }

  async updateBusinessPromoAdmin(businessId, action) {
    try {
      const res = await fetch('/api/admin/promo/business/' + encodeURIComponent(businessId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': this.getAdminToken()
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (this.currentBusiness && this.currentBusiness.id === businessId) {
          this.currentBusiness = data.business;
          localStorage.setItem('godmarket_business', JSON.stringify(data.business));
          this.renderPromoCountdownBanner(true);
        }
        if (window.productManager) {
          window.productManager.syncWithBackend();
        }
        if (window.app) window.app.showToast('Estado promocional de la cafetería actualizado');
        await this.loadPromoAdmin();
      } else {
        if (window.app) window.app.showToast(data.error || 'No se pudo actualizar', 'error');
      }
    } catch (e) {
      if (window.app) window.app.showToast('Error de conexión', 'error');
    }
  }

  // ────────────────────────────────────────────────────────────
  // CENTRO DE AYUDA — PANEL DE DISPUTAS (SOLO ADMIN/FAKU)
  // ────────────────────────────────────────────────────────────

  getAdminToken() {
    return localStorage.getItem('godmarket_admin_token') || '';
  }

  async loadDisputes() {
    const disputesList = document.getElementById('disputes-list');
    if (!disputesList) return;

    const adminToken = this.getAdminToken();
    if (!adminToken) {
      // Pedir token de admin
      const token = prompt('Ingresá el token de administrador de GOD MARKET:');
      if (!token) return;
      localStorage.setItem('godmarket_admin_token', token);
    }

    disputesList.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);">Cargando disputas...</div>';

    try {
      const res = await fetch('/api/admin/disputes', {
        headers: {
          'x-admin-token': localStorage.getItem('godmarket_admin_token') || ''
        }
      });

      if (res.status === 403) {
        localStorage.removeItem('godmarket_admin_token');
        disputesList.innerHTML = '<div style="text-align:center;padding:30px;color:var(--danger);">Token incorrecto. Intentá de nuevo.</div>';
        return;
      }

      const disputes = await res.json();
      this._allDisputes = disputes;
      this.renderDisputesList(disputes);

      // Actualizar badge en la pestaña
      const openCount = disputes.filter(d => d.status === 'abierta' || d.status === 'en_revision').length;
      const badge = document.getElementById('disputes-badge');
      if (badge) {
        badge.style.display = openCount > 0 ? 'inline-flex' : 'none';
        badge.textContent = openCount > 9 ? '9+' : String(openCount);
      }
    } catch (err) {
      disputesList.innerHTML = '<div style="text-align:center;padding:30px;color:var(--danger);">Error al cargar. Verificá la conexión.</div>';
    }
  }

  filterDisputes(filter, btn) {
    document.querySelectorAll('.dispute-filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    const all = this._allDisputes || [];
    const filtered = filter === 'all' ? all : all.filter(d => d.status === filter);
    this.renderDisputesList(filtered);
  }

  renderDisputesList(disputes) {
    const disputesList = document.getElementById('disputes-list');
    if (!disputesList) return;

    if (!disputes || disputes.length === 0) {
      disputesList.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);font-size:0.9rem;">No hay disputas en este estado.</div>';
      return;
    }

    const statusLabel = {
      abierta: { label: 'Abierta', color: '#DF6B63' },
      en_revision: { label: 'En revisión', color: '#D99B52' },
      reembolsada: { label: 'Reembolsada', color: '#68B98E' },
      rechazada: { label: 'Rechazada', color: '#8FA398' }
    };

    const reasonLabel = {
      no_response: 'Local no respondió',
      wrong_order: 'Pedido incorrecto',
      quality_issue: 'Problema de calidad',
      cancellation_revocation: 'Arrepentimiento de compra (Ley 24.240)',
      arrepentimiento: 'Arrepentimiento de compra (Ley 24.240)',
      other: 'Otro motivo'
    };

    const esc = (val) => window.app && typeof window.app.escapeHTML === 'function'
      ? window.app.escapeHTML(String(val || ''))
      : String(val || '');

    disputesList.innerHTML = disputes.map(d => {
      const st = statusLabel[d.status] || { label: esc(d.status), color: '#8FA398' };
      const dateStr = d.createdAt ? new Date(d.createdAt).toLocaleDateString('es-AR', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      }) : 'N/A';
      const canResolve = d.status === 'abierta' || d.status === 'en_revision';

      return `
        <div class="dispute-card" id="dispute-${esc(d.id)}">
          <div class="dispute-card-header">
            <div>
              <span class="dispute-id">${esc(d.id)}</span>
              <span class="dispute-order-ref">Pedido #${esc(d.orderId)}</span>
            </div>
            <span class="dispute-status-badge" style="background: ${st.color}20; color: ${st.color}; border: 1px solid ${st.color}40;">${st.label}</span>
          </div>

          <div class="dispute-card-body">
            <div class="dispute-info-row">
              <span class="dispute-info-label">Comprador:</span>
              <span>${esc(d.customerName || 'N/A')}${d.customerPhone ? ' · +' + esc(d.customerPhone) : ''}</span>
            </div>
            <div class="dispute-info-row">
              <span class="dispute-info-label">Total:</span>
              <span style="color: var(--primary); font-weight: 700;">$${Number(d.total || 0).toLocaleString('es-AR')}</span>
            </div>
            <div class="dispute-info-row">
              <span class="dispute-info-label">Motivo:</span>
              <span>${esc(reasonLabel[d.reason] || d.reason)}</span>
            </div>
            <div class="dispute-info-row">
              <span class="dispute-info-label">Fecha:</span>
              <span>${esc(dateStr)}</span>
            </div>
            ${d.resolutionNote ? `<div class="dispute-info-row"><span class="dispute-info-label">Nota:</span><span>${esc(d.resolutionNote)}</span></div>` : ''}
          </div>

          ${canResolve ? `
          <div class="dispute-card-actions">
            <button class="dispute-contact-btn" onclick="window.sellerPortal.contactDisputeCustomer(${this.escapeJSAttribute(d.customerPhone || '')}, ${this.escapeJSAttribute(d.orderId || '')})">
              ${this.icon('whatsapp', 14)} Contactar por WA
            </button>
            <button class="dispute-mark-btn" onclick="window.sellerPortal.openResolveDispute(${this.escapeJSAttribute(d.id || '')}, 'en_revision')">
              Marcar en revisión
            </button>
            <button class="dispute-refund-btn" onclick="window.sellerPortal.openResolveDispute(${this.escapeJSAttribute(d.id || '')}, 'reembolso')">
              Aprobar reembolso
            </button>
            <button class="dispute-reject-btn" onclick="window.sellerPortal.openResolveDispute(${this.escapeJSAttribute(d.id || '')}, 'rechazo')">
              Rechazar
            </button>
          </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  contactDisputeCustomer(phone, orderId) {
    if (!phone) {
      window.app.showToast('No hay número de WhatsApp para este comprador', 'warning');
      return;
    }
    const normalizedPhone = window.formatWhatsAppPhone
      ? window.formatWhatsAppPhone(phone, '')
      : ('549' + String(phone).replace(/\D/g, '').replace(/^549?/, ''));
    const text = 'Hola! Te contactamos desde GOD MARKET respecto a tu disputa por el pedido #' + orderId + '. Estamos revisando tu caso. En breve te informamos la resolucion. Gracias por tu paciencia!';
    const url = 'https://api.whatsapp.com/send?phone=' + normalizedPhone + '&text=' + encodeURIComponent(text);
    window.open(url, '_blank');
  }

  async openResolveDispute(disputeId, resolution) {
    let note = '';

    if (resolution === 'reembolso') {
      note = prompt('Aprobar reembolso — ingresá una nota (opcional, ej: "Reembolso aprobado, el local no confirmó"):') || '';
    } else if (resolution === 'rechazo') {
      note = prompt('Rechazar disputa — ingresá el motivo del rechazo:') || '';
      if (!note) {
        window.app.showToast('Debes ingresar un motivo para rechazar la disputa', 'warning');
        return;
      }
    } else if (resolution === 'en_revision') {
      note = 'En revisión por GOD MARKET';
    }

    const confirmMsg = resolution === 'reembolso'
      ? '¿Confirmas que se aprueba el REEMBOLSO para esta disputa?'
      : resolution === 'rechazo'
        ? '¿Confirmas que se RECHAZA esta disputa?'
        : '¿Marcar como "en revisión"?';

    if (!confirm(confirmMsg)) return;

    try {
      const res = await fetch('/api/admin/disputes/' + encodeURIComponent(disputeId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': localStorage.getItem('godmarket_admin_token') || ''
        },
        body: JSON.stringify({ resolution, resolutionNote: note })
      });

      const data = await res.json();
      if (data.success) {
        const labels = {
          reembolso: 'Reembolso aprobado',
          rechazo: 'Disputa rechazada',
          en_revision: 'Marcada en revisión'
        };
        window.app.showToast(labels[resolution] || 'Disputa actualizada');
        this.loadDisputes(); // Recargar
      } else {
        window.app.showToast(data.error || 'Error al resolver la disputa', 'error');
      }
    } catch (err) {
      window.app.showToast('Error de conexión al resolver la disputa', 'error');
    }
  }

  setupListeners() {
    const onboardingForm = document.getElementById('seller-onboarding-form');
    if (onboardingForm) {
      onboardingForm.addEventListener('submit', (e) => this.handleOnboardingSubmit(e));
    }

    // Navegación fluida por URL / Hash (#vendedor, /vendedor, popstate)
    window.addEventListener('hashchange', () => this.evaluateRolePresentation());
    window.addEventListener('popstate', () => this.evaluateRolePresentation());
  }
}

// Instancia global
window.sellerPortal = new SellerPortalManager();
