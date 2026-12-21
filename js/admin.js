/**
 * GOD MARKET - PORTAL DE PUBLICACIÓN PARA CAFETERÍAS Y NEGOCIOS
 * Permite que los negocios publiquen nuevos desayunos, meriendas o boxes en el Marketplace
 */

class AdminManager {
  constructor() {
    this.selectedImageFile = null;
    this.selectedPresetImage = "assets/images/hero_breakfast.webp";
    this.editingProductId = null;
    this.initListeners();
  }

  initListeners() {
    const form = document.getElementById('add-product-form');
    if (form) {
      form.addEventListener('submit', (e) => this.handleProductSubmit(e));
    }

    // Selector de Negocio
    const businessSelect = document.getElementById('prod-business');
    const newBusinessFields = document.getElementById('new-business-fields');
    if (businessSelect && newBusinessFields) {
      businessSelect.addEventListener('change', (e) => {
        newBusinessFields.style.display = (e.target.value === 'new_business') ? 'grid' : 'none';
      });
    }

    // Presets de imágenes de desayunos/meriendas
    document.querySelectorAll('.preset-img-chip').forEach(chip => {
      chip.addEventListener('click', (e) => {
        document.querySelectorAll('.preset-img-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const imgUrl = chip.dataset.img;
        this.selectedPresetImage = imgUrl;
        this.selectedImageFile = null;

        const previewImg = document.getElementById('upload-preview-img');
        const uploadBox = document.getElementById('cloudinary-upload-box');
        if (previewImg && uploadBox) {
          previewImg.src = imgUrl;
          previewImg.style.display = 'block';
          uploadBox.querySelector('.upload-prompt')?.classList.add('hidden');
        }
      });
    });

    // Input de archivo de imagen
    const fileInput = document.getElementById('product-image-input');
    const uploadBox = document.getElementById('cloudinary-upload-box');
    const previewImg = document.getElementById('upload-preview-img');

    if (uploadBox && fileInput) {
      uploadBox.addEventListener('click', () => fileInput.click());

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          this.selectedImageFile = file;
          this.selectedPresetImage = null;
          document.querySelectorAll('.preset-img-chip').forEach(c => c.classList.remove('active'));

          const reader = new FileReader();
          reader.onload = (event) => {
            if (previewImg) {
              previewImg.src = event.target.result;
              previewImg.style.display = 'block';
            }
            uploadBox.querySelector('.upload-prompt')?.classList.add('hidden');
          };
          reader.readAsDataURL(file);
        }
      });
    }

    // Formulario de credenciales de Cloudinary
    const cloudinaryForm = document.getElementById('cloudinary-config-form');
    if (cloudinaryForm) {
      cloudinaryForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const cloudName = document.getElementById('cfg-cloud-name').value;
        const uploadPreset = document.getElementById('cfg-upload-preset').value;
        window.cloudinaryService.saveConfig(cloudName, uploadPreset);
        window.app.showToast("Configuración de Cloudinary guardada");
        window.app.closeModal('cloudinary-modal');
      });
    }
  }

  resetFormForCreate() {
    this.editingProductId = null;
    const form = document.getElementById('add-product-form');
    if (form) form.reset();
    const editingInput = document.getElementById('prod-editing-id');
    if (editingInput) editingInput.value = '';
    const titleEl = document.getElementById('admin-product-modal-title');
    if (titleEl) titleEl.textContent = 'Publicar desayuno / producto';
    const subEl = document.getElementById('admin-product-modal-sub');
    if (subEl) subEl.textContent = 'Publicá tu propuesta en el catálogo del marketplace y empezá a recibir pedidos.';
    const submitBtn = document.getElementById('btn-save-product');
    if (submitBtn) submitBtn.innerHTML = '<span>Publicar en GOD MARKET</span>';

    const allowGift = document.getElementById('prod-allow-gift-card');
    if (allowGift) allowGift.checked = true;
    const optInput = document.getElementById('prod-options');
    if (optInput) optInput.value = '';
    const extrasList = document.getElementById('prod-extras-list');
    if (extrasList) extrasList.innerHTML = '';
    document.querySelectorAll('#prod-dietary-chips .dietary-chip-btn').forEach(btn => btn.classList.remove('active'));

    this.selectedImageFile = null;
    this.selectedPresetImage = 'assets/images/hero_breakfast.webp';
    document.querySelectorAll('.preset-img-chip').forEach((c, idx) => c.classList.toggle('active', idx === 0));
    const previewImg = document.getElementById('upload-preview-img');
    if (previewImg) {
      previewImg.src = this.selectedPresetImage;
      previewImg.style.display = 'block';
    }
    document.querySelector('#cloudinary-upload-box .upload-prompt')?.classList.add('hidden');
  }

  loadProductForEdit(product, { duplicate = false } = {}) {
    if (!product) return;
    this.resetFormForCreate();
    this.populateBusinessSelect();

    this.editingProductId = duplicate ? null : product.id;
    const editingInput = document.getElementById('prod-editing-id');
    if (editingInput) editingInput.value = this.editingProductId || '';

    const titleEl = document.getElementById('admin-product-modal-title');
    if (titleEl) titleEl.textContent = duplicate ? 'Duplicar producto' : 'Editar producto';
    const subEl = document.getElementById('admin-product-modal-sub');
    if (subEl) {
      subEl.textContent = duplicate
        ? 'Creá una nueva versión a partir de este desayuno ajustando nombre, precio o contenido.'
        : 'Actualizá fotos, descripción, precio u opciones de tu propuesta en tiempo real.';
    }
    const submitBtn = document.getElementById('btn-save-product');
    if (submitBtn) {
      submitBtn.innerHTML = duplicate
        ? '<span>Publicar copia en GOD MARKET</span>'
        : '<span>Guardar cambios del producto</span>';
    }

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val ?? '';
    };
    setVal('prod-business', product.businessId || '');
    setVal('prod-name', duplicate ? `${product.name} (Copia)` : product.name);
    setVal('prod-category', product.category || 'desayunos');
    setVal('prod-price', product.price || '');
    setVal('prod-tag', product.tag || '');
    setVal('prod-portion', product.portion || '');
    setVal('prod-desc', product.description || '');
    setVal('prod-options', Array.isArray(product.options) ? product.options.join(', ') : '');
    const extrasList = document.getElementById('prod-extras-list');
    if (extrasList) {
      extrasList.innerHTML = '';
      if (Array.isArray(product.extras)) {
        product.extras.forEach(ex => this.addExtraRow(ex.name || '', ex.price || 0));
      }
    }

    const allowGift = document.getElementById('prod-allow-gift-card');
    if (allowGift) allowGift.checked = product.allowGiftCard !== false;

    const tags = Array.isArray(product.dietaryTags) ? product.dietaryTags : [];
    document.querySelectorAll('#prod-dietary-chips .dietary-chip-btn').forEach(btn => {
      btn.classList.toggle('active', tags.includes(btn.dataset.dietary));
    });

    this.selectedImageFile = null;
    this.selectedPresetImage = product.image || 'assets/images/hero_breakfast.webp';
    document.querySelectorAll('.preset-img-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.img === this.selectedPresetImage);
    });
    const previewImg = document.getElementById('upload-preview-img');
    if (previewImg) {
      previewImg.src = window.app ? window.app.safeImageUrl(this.selectedPresetImage) : this.selectedPresetImage;
      previewImg.style.display = 'block';
    }
    document.querySelector('#cloudinary-upload-box .upload-prompt')?.classList.add('hidden');
  }

  addExtraRow(name = '', price = '') {
    const list = document.getElementById('prod-extras-list');
    if (!list) return;
    if (list.children.length >= 10) {
      window.app?.showToast('Podés cargar hasta 10 adicionales pagos por producto.', 'warn');
      return;
    }
    const esc = window.app && typeof window.app.escapeHTML === 'function'
      ? (v) => window.app.escapeHTML(String(v ?? ''))
      : (v) => String(v ?? '');
    const row = document.createElement('div');
    row.className = 'prod-extra-editor-row';
    row.innerHTML = `
      <input type="text" class="form-control prod-extra-name" maxlength="60" placeholder="Ej: Taza personalizada" value="${esc(name)}">
      <input type="number" class="form-control prod-extra-price" min="0" max="500000" step="100" placeholder="Precio $" value="${price !== '' && price !== null && price !== undefined ? esc(price) : ''}">
      <button type="button" class="prod-extra-remove-btn" onclick="this.parentElement.remove()" aria-label="Quitar adicional" title="Quitar adicional">×</button>
    `;
    list.appendChild(row);
  }

  collectExtrasFromForm() {
    const list = document.getElementById('prod-extras-list');
    if (!list) return [];
    const extras = [];
    list.querySelectorAll('.prod-extra-editor-row').forEach(row => {
      const name = row.querySelector('.prod-extra-name')?.value.trim() || '';
      const priceVal = Number(row.querySelector('.prod-extra-price')?.value);
      if (name && Number.isFinite(priceVal) && priceVal >= 0) {
        extras.push({ name, price: Math.round(priceVal) });
      }
    });
    return extras.slice(0, 10);
  }

  populateBusinessSelect() {
    const select = document.getElementById('prod-business');
    if (!select) return;
    const newBusinessFields = document.getElementById('new-business-fields');
    if (newBusinessFields) newBusinessFields.style.display = 'none';
    const businessGroup = document.getElementById('prod-business-group');

    const currentSellerBiz = window.sellerPortal && window.sellerPortal.currentBusiness;
    if (currentSellerBiz && currentSellerBiz.id) {
      const esc = window.app && typeof window.app.escapeHTML === 'function'
        ? (v) => window.app.escapeHTML(String(v || ''))
        : (v) => String(v || '');
      select.innerHTML = `<option value="${esc(currentSellerBiz.id)}">${esc(currentSellerBiz.name)} (${esc(currentSellerBiz.neighborhood || 'Garín')})</option>`;
      select.value = currentSellerBiz.id;
      if (businessGroup) businessGroup.style.display = 'none';
      return;
    }

    if (businessGroup) businessGroup.style.display = 'block';
    const businesses = window.productManager.getAllBusinesses();
    const esc = window.app && typeof window.app.escapeHTML === 'function'
      ? (v) => window.app.escapeHTML(String(v || ''))
      : (v) => String(v || '');
    let options = businesses.map(b => `
      <option value="${esc(b.id)}">${esc(b.name)} (${esc(b.neighborhood)})</option>
    `).join('');

    options += `<option value="new_business">+ Registrar un nuevo negocio...</option>`;
    select.innerHTML = options;
  }

  async handleProductSubmit(e) {
    e.preventDefault();

    const businessSelect = document.getElementById('prod-business');
    const nameInput = document.getElementById('prod-name');
    const priceInput = document.getElementById('prod-price');
    const descInput = document.getElementById('prod-desc');

    const firstBiz = window.productManager?.getAllBusinesses()[0];
    const businessVal = businessSelect ? businessSelect.value : (firstBiz?.id || 'atelier-cafe-palermo');
    const name = nameInput ? nameInput.value.trim() : '';
    const price = priceInput ? parseFloat(priceInput.value) : 0;
    const description = descInput ? descInput.value.trim() : '';

    if (!name || name.length < 3) {
      window.app.showToast("El título del producto debe tener al menos 3 caracteres.", 'warn');
      if (nameInput) nameInput.focus();
      return;
    }

    if (isNaN(price) || price <= 0) {
      window.app.showToast("Ingresá un precio válido en pesos argentinos.", 'warn');
      if (priceInput) priceInput.focus();
      return;
    }

    if (!description || description.length < 5) {
      window.app.showToast("La descripción debe tener al menos 5 caracteres.", 'warn');
      if (descInput) descInput.focus();
      return;
    }

    // Determinar negocio
    let targetBusinessId = businessVal;
    let targetBusinessName = firstBiz ? firstBiz.name : "Atelier Café";
    let targetBusinessNeighborhood = "Garín";
    let targetBusinessAvatar = "store";

    if (businessVal === 'new_business') {
      const newNameInput = document.getElementById('new-biz-name');
      const newZoneInput = document.getElementById('new-biz-neighborhood');
      const newName = newNameInput ? newNameInput.value.trim() : '';
      const newZone = newZoneInput ? newZoneInput.value.trim() : 'Garín';

      if (!newName || newName.length < 2) {
        window.app.showToast("Ingresá el nombre de la nueva pastelería.", 'warn');
        if (newNameInput) newNameInput.focus();
        return;
      }

      const created = window.productManager.addBusiness({
        name: newName,
        neighborhood: newZone,
        tagline: "Pastelería y Cafetería Artesanal",
        avatar: "store",
        badge: "Nuevo en GOD MARKET"
      });

      targetBusinessId = created.id;
      targetBusinessName = created.name;
      targetBusinessNeighborhood = created.neighborhood;
      targetBusinessAvatar = created.avatar;
    } else {
      const bObj = window.productManager.getBusinessById(businessVal);
      if (bObj) {
        targetBusinessId = bObj.id;
        targetBusinessName = bObj.name;
        targetBusinessNeighborhood = bObj.neighborhood;
        targetBusinessAvatar = bObj.avatar;
      }
    }

    const submitBtn = document.getElementById('btn-save-product');
    const originalBtnText = submitBtn.innerHTML;
    const isEditing = Boolean(this.editingProductId);
    submitBtn.innerHTML = isEditing ? '<span>Guardando cambios...</span>' : '<span>Publicando en el marketplace...</span>';
    submitBtn.disabled = true;

    try {
      let imageUrl = this.selectedPresetImage || "assets/images/hero_breakfast.webp";
      
      if (this.selectedImageFile) {
        imageUrl = await window.cloudinaryService.uploadImage(this.selectedImageFile);
      }

      const category = document.getElementById('prod-category').value;
      const tag = document.getElementById('prod-tag').value.trim() || 'Nuevo';
      const portion = document.getElementById('prod-portion').value.trim() || 'Para 1 o 2 personas';
      const optionsRaw = document.getElementById('prod-options')?.value || '';
      const options = optionsRaw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      const extras = this.collectExtrasFromForm();
      const dietaryTags = Array.from(document.querySelectorAll('#prod-dietary-chips .dietary-chip-btn.active'))
        .map(btn => btn.dataset.dietary)
        .filter(Boolean);
      const allowGiftCard = document.getElementById('prod-allow-gift-card')?.checked !== false;

      const categoryNames = {
        desayunos: 'Desayunos Sorpresa',
        meriendas: 'Meriendas y Té',
        brunch: 'Brunch y Salado',
        boxes: 'Boxes de Regalo'
      };

      const productPayload = {
        name,
        businessId: targetBusinessId,
        businessName: targetBusinessName,
        businessNeighborhood: targetBusinessNeighborhood,
        businessAvatar: targetBusinessAvatar,
        category,
        categoryName: categoryNames[category] || 'Desayuno Artesanal',
        price,
        tag,
        portion,
        description,
        image: imageUrl,
        options,
        extras,
        dietaryTags,
        allowGiftCard
      };

      const authHeaders = (window.sellerPortal && typeof window.sellerPortal.getAuthHeaders === 'function')
        ? window.sellerPortal.getAuthHeaders()
        : { 'Content-Type': 'application/json' };
      const endpoint = isEditing
        ? `/api/seller/products/${encodeURIComponent(this.editingProductId)}`
        : '/api/seller/products';
      const response = await fetch(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        headers: authHeaders,
        body: JSON.stringify(productPayload)
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo guardar el producto.');
      }

      if (isEditing) {
        window.productManager.updateProduct?.(this.editingProductId, result.product);
        window.productManager.syncWithBackend?.();
        if (window.sellerPortal && typeof window.sellerPortal.renderSellerProducts === 'function') {
          window.sellerPortal.renderSellerProducts();
        }
        window.gmSound?.('success');
        window.app.showToast(`"${name}" actualizado correctamente`, 'success');
      } else {
        // Actualizar el catálogo local y el estado del contador de 30 días si acaba de activarse
        if (result.business) {
          window.productManager.addBusiness(result.business);
          if (window.sellerPortal) {
            window.sellerPortal.currentBusiness = result.business;
            try {
              localStorage.setItem('godmarket_business', JSON.stringify(result.business));
            } catch (e) {}
            if (typeof window.sellerPortal.renderPromoCountdownBanner === 'function') {
              window.sellerPortal.renderPromoCountdownBanner(true);
            }
          }
        }
        window.productManager.addProduct(result.product);
        if (window.sellerPortal && typeof window.sellerPortal.renderSellerProducts === 'function') {
          window.sellerPortal.renderSellerProducts();
        }

        if (result.promoActivatedNow) {
          window.gmSound?.('orderSuccess');
          window.app.showToast(`"${name}" publicado. Comenzaron tus 30 días con 0% cargo de servicio.`, 'success');
        } else {
          window.gmSound?.('success');
          window.app.showToast(`"${name}" publicado en ${targetBusinessName}`, 'success');
        }
      }

      window.app.renderBusinessesSlider();
      window.app.renderStoresCards?.();
      window.app.renderBusinessSpotlight?.();
      window.app.renderProducts();
      window.app.closeModal('admin-product-modal');

      this.resetFormForCreate();

    } catch (error) {
      console.error("Error al guardar producto:", error);
      window.app.showToast(error.message || "Ocurrió un error al guardar el producto", 'error');
    } finally {
      submitBtn.innerHTML = originalBtnText;
      submitBtn.disabled = false;
    }
  }

  openCloudinarySettings() {
    const cfg = window.cloudinaryService.config;
    const nameInput = document.getElementById('cfg-cloud-name');
    const presetInput = document.getElementById('cfg-upload-preset');
    if (nameInput) nameInput.value = cfg.cloudName || '';
    if (presetInput) presetInput.value = cfg.uploadPreset || '';
    window.app.openModal('cloudinary-modal');
  }
}

// Instancia global
window.adminManager = new AdminManager();
