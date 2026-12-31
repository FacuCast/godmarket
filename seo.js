/**
 * GOD MARKET — Motor de SEO Técnico, Sitemap Dinámico y Páginas SSR Indexables
 * Genera:
 *  - /sitemap.xml dinámico con páginas locales y cada tienda activa en Supabase
 *  - Landings locales de alta intención (/desayunos-a-domicilio-garin, escobar, maschwitz, benavidez, cumpleaños, vender)
 *  - Páginas SSR indexables por comercio (/tienda/:id) con Schema.org Bakery + Product + AggregateRating
 *  - Enriquecimiento dinámico de Open Graph / JSON-LD en GET / y GET /?tienda=:id
 */

const SITE_ORIGIN = 'https://somosgodmarket.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/images/og_banner.png`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\>');
}

function toAbsoluteImageUrl(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (!val || val.startsWith('data:')) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(val)) return val;
  return `${SITE_ORIGIN}/${val.replace(/^\/+/, '')}`;
}

function formatArs(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0';
  return `$${Math.round(num).toLocaleString('es-AR')}`;
}

function formatIsoDate(value) {
  try {
    const d = value ? new Date(value) : new Date();
    if (!Number.isFinite(d.getTime())) return new Date().toISOString().slice(0, 10);
    return d.toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const SEO_LANDING_PAGES = [
  {
    slug: 'desayunos-a-domicilio-garin',
    priority: '0.90',
    eyebrow: 'Garín · Partido de Escobar',
    title: 'Desayunos a domicilio en Garín | Boxes sorpresa y pastelería — GOD MARKET',
    h1: 'Desayunos a domicilio y sorpresa en Garín',
    description: 'Pedí desayunos sorpresa a domicilio, boxes de regalo, café de especialidad y pastelería artesanal en Garín. Programá fecha, horario y tarjeta dedicatoria.',
    intro: 'Descubrí cafeterías, pastelerías artesanales y emprendimientos de desayunos sorpresa en Garín. Elegí combos dulces o salados, sumá extras y tarjeta dedicatoria, y coordiná envío a domicilio o retiro en el local.',
    zoneKeyword: 'garin',
    ctaHref: '/?categoria=desayunos',
    ctaLabel: 'Ver desayunos disponibles en Garín',
    highlights: [
      { title: 'Envío directo desde locales de Garín', text: 'Cada comercio entrega con su propia logística dentro de su radio en Garín centro, barrios cerrados y zonas cercanas.' },
      { title: 'Programá tu desayuno sorpresa', text: 'Elegí entrega inmediata o reservá fecha y franja horaria matutina (07:30 a 12:00 hs) con mensaje impreso y opción anónima.' },
      { title: 'Precios claros y trato directo', text: 'Pagás por transferencia directa al local, Mercado Pago o efectivo contra entrega, con seguimiento y soporte por WhatsApp.' }
    ],
    faqs: [
      { q: '¿Cómo pedir un desayuno sorpresa a domicilio en Garín?', a: 'Elegí tu local o box favorito en GOD MARKET, personalizá la infusión, adicionales y tarjeta dedicatoria, seleccioná "Es un regalo sorpresa" en el checkout e indicá fecha y franja horaria de entrega.' },
      { q: '¿Con cuánta anticipación conviene reservar un desayuno en Garín?', a: 'Podés pedir en el día según disponibilidad de cada comercio o reservar con anticipación para mañana y fechas especiales respetando el horario límite informado en el perfil del local.' },
      { q: '¿Puedo retirar el desayuno en el local sin costo de envío?', a: 'Sí, todos los comercios permiten elegir modalidad Retiro en local sin cargo adicional.' }
    ]
  },
  {
    slug: 'desayunos-a-domicilio-escobar',
    priority: '0.90',
    eyebrow: 'Belén de Escobar y alrededores',
    title: 'Desayunos a domicilio en Escobar | Boxes regalo y cafeterías — GOD MARKET',
    h1: 'Desayunos sorpresa y cafeterías a domicilio en Escobar',
    description: 'Explorá desayunos a domicilio, boxes de cumpleaños, café de especialidad y pastelería en Belén de Escobar y Partido de Escobar. Reservá online fácil.',
    intro: 'Conectamos clientes de Belén de Escobar y todo el Partido de Escobar con cafeterías y pastelerías independientes de la zona. Armá tu desayuno o merienda online y programá la entrega puerta a puerta.',
    zoneKeyword: 'escobar',
    ctaHref: '/?categoria=desayunos',
    ctaLabel: 'Explorar locales en Escobar',
    highlights: [
      { title: 'Cobertura en el Partido de Escobar', text: 'Visualizá en segundos qué locales llegan a tu dirección en Belén de Escobar, Garín, Maschwitz y alrededores.' },
      { title: 'Desayunos, brunch y meriendas artesanales', text: 'Medialunas de manteca, croissants, budines, tortas individuales, café de especialidad y boxes completos para compartir.' },
      { title: 'Atención en horario corrido y cortado', text: 'Consultá en tiempo real qué locales están abiertos en turno mañana o tarde, o dejá tu pedido reservado para el próximo turno.' }
    ],
    faqs: [
      { q: '¿Qué zonas de Escobar cubren los envíos de desayunos?', a: 'Cada cafetería define su radio de entrega en kilómetros alrededor de su local, cubriendo Garín, Belén de Escobar, Ingeniero Maschwitz, Maquinista Savio y barrios cercanos.' },
      { q: '¿Qué medios de pago aceptan los comercios de Escobar?', a: 'Podés abonar por transferencia bancaria / Mercado Pago o efectivo contra entrega o retiro, según las opciones habilitadas por cada local.' },
      { q: '¿Puedo incluir una dedicatoria para regalar un desayuno?', a: 'Sí, al elegir un box o en el checkout podés escribir tu mensaje personalizado con firma o enviarlo de forma anónima.' }
    ]
  },
  {
    slug: 'desayunos-a-domicilio-maschwitz',
    priority: '0.85',
    eyebrow: 'Ingeniero Maschwitz · Zona Norte',
    title: 'Desayunos a domicilio en Ingeniero Maschwitz | Café y pastelería — GOD MARKET',
    h1: 'Desayunos y meriendas a domicilio en Ingeniero Maschwitz',
    description: 'Pedí desayunos sorpresa, brunch, café de especialidad y pastelería artesanal en Ingeniero Maschwitz y alrededores. Programá tu entrega online.',
    intro: 'Encontrá propuestas artesanales de cafetería, patisserie y boxes de desayuno que llegan a Ingeniero Maschwitz y barrios de Zona Norte. Coordiná entregas matutinas o meriendas directamente con cada local.',
    zoneKeyword: 'maschwitz',
    ctaHref: '/?categoria=desayunos',
    ctaLabel: 'Ver propuestas para Maschwitz',
    highlights: [
      { title: 'Ideal para regalar en Zona Norte', text: 'Boxes de desayuno sorpresa con opciones dulces, saladas, sin TACC o vegetarianas según la carta de cada emprendimiento.' },
      { title: 'Mapa de cobertura transparente', text: 'Ingresá tu ubicación en Maschwitz y filtrá automáticamente los comercios que llegan hasta tu puerta.' },
      { title: 'Retiro rápido sin filas', text: 'Si preferís pasar a buscar tu pedido, seleccioná Retiro en local y ahorrá el envío.' }
    ],
    faqs: [
      { q: '¿Hay desayunos sorpresa con envío a Ingeniero Maschwitz?', a: 'Sí, podés cargar tu dirección en GOD MARKET y ver en el acto los comercios de la zona con cobertura hacia Maschwitz o disponibles para retiro.' },
      { q: '¿Se pueden programar desayunos para fines de semana y fechas especiales?', a: 'Sí, el checkout te permite elegir una fecha específica del calendario y seleccionar la franja horaria de mañana o tarde.' }
    ]
  },
  {
    slug: 'desayunos-a-domicilio-benavidez',
    priority: '0.85',
    eyebrow: 'Benavídez · Tigre y Escobar',
    title: 'Desayunos a domicilio en Benavídez | Boxes sorpresa y pastelería — GOD MARKET',
    h1: 'Desayunos sorpresa a domicilio en Benavídez y alrededores',
    description: 'Regalá desayunos a domicilio, pastelería artesanal y café de especialidad en Benavídez y límites con Garín y Escobar. Reservá fecha y tarjeta online.',
    intro: 'Si buscás regalar un desayuno sorpresa o disfrutar una merienda artesanal en Benavídez y zonas vecinas a Garín y Escobar, en GOD MARKET encontrás locales independientes listos para preparar tu pedido fresco.',
    zoneKeyword: 'benavidez',
    ctaHref: '/?categoria=desayunos',
    ctaLabel: 'Ver locales cercanos a Benavídez',
    highlights: [
      { title: 'Frescos y hechos en el día', text: 'Los comercios locales elaboran sus boxes, croissants y tortas al momento para mantener la calidad artesanal.' },
      { title: 'Coordinación sorpresa sin arruinar el regalo', text: 'Elegí si querés que el repartidor te avise solo a vos al llegar o haga un aviso sutil al destinatario.' },
      { title: 'Extras personalizables', text: 'Sumá tazas, globos, velita de cumpleaños, jugo exprimido o porciones extra según cada tienda.' }
    ],
    faqs: [
      { q: '¿Llegan los envíos de GOD MARKET a Benavídez?', a: 'Al ingresar tu dirección o usar GPS, la app calcula la distancia real desde cada local de Garín y alrededores para mostrarte quién entrega en tu zona.' },
      { q: '¿Puedo pedir un desayuno sorpresa sin que sepan quién lo envía?', a: 'Sí, tanto en el producto como en el checkout podés tildar la opción "Enviar como anónimo".' }
    ]
  },
  {
    slug: 'desayunos-sorpresa-cumpleanos',
    priority: '0.88',
    eyebrow: 'Regalos · Cumpleaños · Aniversarios',
    title: 'Desayunos sorpresa para cumpleaños y regalos | Envío a domicilio — GOD MARKET',
    h1: 'Desayunos sorpresa para cumpleaños, aniversarios y fechas especiales',
    description: 'Armá tu box de desayuno sorpresa con tarjeta dedicatoria, velita, adicionales y entrega programada en Garín, Escobar, Maschwitz y alrededores.',
    intro: 'Sorprendé a alguien especial desde primera hora de la mañana. En GOD MARKET podés elegir boxes artesanales de cumpleaños, aniversario, Día de la Madre o Día del Padre, escribir la tarjeta dedicatoria en vivo y programar la entrega exacta.',
    zoneKeyword: '',
    ctaHref: '/?categoria=boxes',
    ctaLabel: 'Ver boxes de desayuno para regalar',
    highlights: [
      { title: 'Modo "Es un regalo sorpresa"', text: 'Separamos tus datos de comprador de los datos de quien recibe, con opción de sorpresa total o aviso sutil.' },
      { title: 'Tarjeta dedicatoria con vista previa', text: 'Escribí tu mensaje, elegí cómo firmarlo (o dejalo anónimo) y el local lo recibe listo para imprimir junto a la comanda.' },
      { title: 'Franjas matutinas reales', text: 'Elegí entregar entre 07:30–09:00, 09:00–10:30, 10:30–12:00 o por la tarde para meriendas sorpresa.' }
    ],
    faqs: [
      { q: '¿Qué incluye un box de desayuno sorpresa?', a: 'Cada pastelería diseña sus propias cajas con café o infusión a elección, facturas, medialunas, budines, muffins, sándwiches de miga o avocado toast, y adicionales opcionales.' },
      { q: '¿Cómo se coordina un regalo sorpresa para que no se entere antes?', a: 'En el checkout marcás "Es un regalo sorpresa" y seleccionás "Sorpresa total" para que el local se comunique únicamente con vos antes de tocar timbre.' }
    ]
  },
  {
    slug: 'vender-desayunos',
    priority: '0.85',
    eyebrow: 'Portal para Cafeterías, Pastelerías y Emprendedores',
    title: 'Vendé tus desayunos y pastelería online con 0% comisión — GOD MARKET',
    h1: 'Vendé tus desayunos en Garín y Escobar conservando el 100% de tu precio',
    description: 'Creá gratis la vidriera digital de tu cafetería o emprendimiento de desayunos en GOD MARKET. 0% comisión al local, cobro directo a tu alias y pedidos ordenados.',
    intro: 'Si tenés una cafetería, pastelería o emprendimiento de desayunos sorpresa en Garín, Escobar o alrededores, GOD MARKET te da tu tienda online lista en 2 minutos: subís tus fotos, configurás radio de envío, horario corrido o cortado, y recibís pedidos listos para preparar.',
    zoneKeyword: '',
    ctaHref: '/#vendedor',
    ctaLabel: 'Crear mi tienda gratis ahora',
    highlights: [
      { title: '100% de tu precio de mostrador', text: 'A diferencia de apps que descuentan hasta 28–30%, en GOD MARKET nunca retenemos comisiones sobre tu precio habitual.' },
      { title: 'Pensado para desayunos y meriendas', text: 'Gestioná cupo máximo diario, horario límite para reservas de mañana, horario cortado (2 turnos), extras pagos y comandas con tarjeta dedicatoria lista para recortar.' },
      { title: 'Mes Lanzamiento 0% servicio', text: 'Los comercios fundadores tienen 30 días donde sus clientes compran sin ningún recargo (el reloj arranca recién cuando subís tu 1° foto).' }
    ],
    faqs: [
      { q: '¿Cuánto cuesta publicar mi cafetería o emprendimiento en GOD MARKET?', a: 'Registrarte y publicar tu catálogo es gratis y siempre cobrás el 100% de tu precio de mostrador directo a tu alias o en efectivo.' },
      { q: '¿Puedo configurar horario cortado si trabajo mañana y tarde?', a: 'Sí, podés configurar horario corrido o horario cortado (2 turnos) y la tienda se pausa y reabre automáticamente según tus horarios.' },
      { q: '¿Cómo recibo los pedidos de mis clientes?', a: 'Cada pedido llega organizado a tu panel con alertas y comanda imprimible, además de derivarse a tu WhatsApp con dirección, franja horaria y dedicatoria.' }
    ]
  }
];

function getLandingPageBySlug(slug) {
  return SEO_LANDING_PAGES.find(p => p.slug === slug) || null;
}

function renderSharedHead({ title, description, canonicalUrl, ogImage = DEFAULT_OG_IMAGE, ogType = 'website', jsonLdGraphs = [] }) {
  const jsonLdScripts = jsonLdGraphs
    .map(g => `<script type="application/ld+json">${safeJsonLd(g)}</script>`)
    .join('\n  ');

  return `<!DOCTYPE html>
<html lang="es-AR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta name="theme-color" content="#0E1B16">
  <meta name="geo.region" content="AR-B">
  <meta name="geo.placename" content="Garín, Partido de Escobar, Buenos Aires">

  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:site_name" content="GOD MARKET">
  <meta property="og:locale" content="es_AR">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">

  <link rel="icon" type="image/png" sizes="192x192" href="/assets/icons/icon-192.png?v=9">
  <link rel="stylesheet" href="/css/public-pages.css?v=2.0">
  ${jsonLdScripts}
</head>`;
}

function renderLandingPageHtml(page, db) {
  const canonicalUrl = `${SITE_ORIGIN}/${page.slug}`;
  const businesses = (db.getBusinesses ? db.getBusinesses() : [])
    .map(b => db.enrichBusinessWithPromo ? db.enrichBusinessWithPromo(b) : b);
  const allProducts = (db.getProducts ? db.getProducts() : [])
    .filter(p => p && p.isAvailable !== false);

  const prioritizedBusinesses = [...businesses].sort((a, b) => {
    if (!page.zoneKeyword) return 0;
    const aMatch = `${a.neighborhood || ''} ${a.address || ''}`.toLowerCase().includes(page.zoneKeyword) ? 1 : 0;
    const bMatch = `${b.neighborhood || ''} ${b.address || ''}`.toLowerCase().includes(page.zoneKeyword) ? 1 : 0;
    return bMatch - aMatch;
  });

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'GOD MARKET', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: page.h1, item: canonicalUrl }
    ]
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: page.faqs.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a }
    }))
  };

  const graphSchemas = [breadcrumbSchema, faqSchema];
  if (prioritizedBusinesses.length > 0) {
    graphSchemas.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: page.h1,
      itemListElement: prioritizedBusinesses.slice(0, 12).map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        url: `${SITE_ORIGIN}/tienda/${encodeURIComponent(b.id)}`
      }))
    });
  }

  const storesSectionHtml = prioritizedBusinesses.length > 0 ? `
      <section>
        <h2>Locales y emprendimientos disponibles</h2>
        <div class="seo-cards-grid">
          ${prioritizedBusinesses.slice(0, 8).map(b => {
            const coverSrc = toAbsoluteImageUrl(b.cover || (Array.isArray(b.covers) && b.covers[0]));
            const bizProducts = allProducts.filter(p => p.businessId === b.id);
            return `
            <article class="seo-store-card">
              <a href="/tienda/${encodeURIComponent(b.id)}" class="seo-card-media">
                <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(b.name)} — ${escapeHtml(b.neighborhood || 'Garín')}" loading="lazy">
              </a>
              <div class="seo-card-body">
                <h3><a href="/tienda/${encodeURIComponent(b.id)}">${escapeHtml(b.name)}</a></h3>
                <p class="seo-card-sub">${escapeHtml(b.tagline || 'Cafetería y pastelería artesanal')}</p>
                <div class="seo-card-meta">
                  <span>${escapeHtml(b.neighborhood || 'Garín')}</span>
                  ${b.schedule ? `<span>· ${escapeHtml(b.schedule)}</span>` : ''}
                  ${bizProducts.length > 0 ? `<span>· ${bizProducts.length} propuestas</span>` : ''}
                </div>
                <div class="seo-card-actions">
                  <a class="public-page-cta seo-btn-sm" href="/?tienda=${encodeURIComponent(b.id)}">Pedir online</a>
                  <a class="seo-link-muted" href="/tienda/${encodeURIComponent(b.id)}">Ver ficha y menú</a>
                </div>
              </div>
            </article>`;
          }).join('')}
        </div>
      </section>` : `
      <section class="seo-callout-box">
        <h2>¿Tenés una cafetería o emprendimiento de desayunos en esta zona?</h2>
        <p>Estamos sumando los primeros comercios fundadores con <strong>0% de comisión al local</strong> y 30 días sin cargo de servicio para tus clientes.</p>
        <a class="public-page-cta" href="/#vendedor">Sumar mi local gratis</a>
      </section>`;

  const relatedLinksHtml = SEO_LANDING_PAGES
    .filter(p => p.slug !== page.slug)
    .map(p => `<a class="seo-zone-pill" href="/${p.slug}">${escapeHtml(p.h1)}</a>`)
    .join('');

  return `${renderSharedHead({
    title: page.title,
    description: page.description,
    canonicalUrl,
    jsonLdGraphs: graphSchemas
  })}
<body>
  <header class="public-page-header">
    <a class="public-page-brand" href="/">GOD MARKET</a>
    <nav class="public-page-nav" aria-label="Navegación principal">
      <a href="/">Marketplace</a>
      <a href="/desayunos-a-domicilio-garin">Garín</a>
      <a href="/desayunos-a-domicilio-escobar">Escobar</a>
      <a href="/desayunos-sorpresa-cumpleanos">Boxes regalo</a>
      <a href="/vender-desayunos">Vender</a>
    </nav>
  </header>

  <main class="public-page-main">
    <article class="public-page-content seo-landing-article">
      <nav class="seo-breadcrumbs" aria-label="Ruta de navegación">
        <a href="/">Inicio</a> <span>/</span> <span>${escapeHtml(page.eyebrow)}</span>
      </nav>
      <p class="public-page-eyebrow">${escapeHtml(page.eyebrow)}</p>
      <h1>${escapeHtml(page.h1)}</h1>
      <p class="seo-lead">${escapeHtml(page.intro)}</p>
      <div class="seo-hero-cta-row">
        <a class="public-page-cta seo-cta-solid" href="${escapeHtml(page.ctaHref)}">${escapeHtml(page.ctaLabel)}</a>
        <a class="public-page-cta" href="/">Ir al catálogo completo</a>
      </div>

      <section class="seo-highlights-grid">
        ${page.highlights.map(h => `
          <div class="seo-highlight-card">
            <h2>${escapeHtml(h.title)}</h2>
            <p>${escapeHtml(h.text)}</p>
          </div>
        `).join('')}
      </section>

      ${storesSectionHtml}

      <section>
        <h2>Preguntas frecuentes</h2>
        <div class="seo-faq-list">
          ${page.faqs.map(item => `
            <details class="seo-faq-item">
              <summary>${escapeHtml(item.q)}</summary>
              <p>${escapeHtml(item.a)}</p>
            </details>
          `).join('')}
        </div>
      </section>

      <section>
        <h2>Otras zonas y opciones en GOD MARKET</h2>
        <div class="seo-zones-wrap">
          ${relatedLinksHtml}
        </div>
      </section>
    </article>
  </main>

  <footer class="public-page-footer">
    <nav aria-label="Información">
      <a href="/">Inicio</a>
      <a href="/sobre-nosotros.html">Sobre GOD MARKET</a>
      <a href="/contacto.html">Contacto</a>
      <a href="/terminos.html">Términos y condiciones</a>
    </nav>
  </footer>
</body>
</html>`;
}

function renderStorePageHtml(rawBusiness, db) {
  const business = db.enrichBusinessWithPromo ? db.enrichBusinessWithPromo(rawBusiness) : rawBusiness;
  const canonicalUrl = `${SITE_ORIGIN}/tienda/${encodeURIComponent(business.id)}`;
  const products = (db.getProductsByBusiness ? db.getProductsByBusiness(business.id) : [])
    .filter(p => p && p.isAvailable !== false);
  const reviews = db.getReviewsByBusiness ? db.getReviewsByBusiness(business.id) : [];

  const coverUrl = toAbsoluteImageUrl(business.cover || (Array.isArray(business.covers) && business.covers[0]));
  const neighborhood = business.neighborhood || 'Garín';
  const title = `${business.name} — Desayunos y pastelería en ${neighborhood} | GOD MARKET`;
  const description = [
    business.tagline || `Pedí desayunos, boxes y pastelería artesanal de ${business.name} en ${neighborhood}.`,
    business.schedule ? `Horario: ${business.schedule}.` : '',
    business.deliveryRadiusKm ? `Envíos hasta ${business.deliveryRadiusKm} km y retiro en local.` : ''
  ].filter(Boolean).join(' ').slice(0, 160);

  const bakerySchema = {
    '@context': 'https://schema.org',
    '@type': 'Bakery',
    '@id': `${canonicalUrl}#store`,
    name: business.name,
    description: business.description || business.tagline || `Local gastronómico en ${neighborhood}`,
    url: canonicalUrl,
    image: (Array.isArray(business.covers) && business.covers.length > 0
      ? business.covers.map(toAbsoluteImageUrl)
      : [coverUrl]),
    servesCuisine: ['Desayunos', 'Pastelería artesanal', 'Cafetería', 'Meriendas'],
    priceRange: '$$',
    address: {
      '@type': 'PostalAddress',
      streetAddress: business.address || neighborhood,
      addressLocality: neighborhood,
      addressRegion: 'Buenos Aires',
      addressCountry: 'AR'
    },
    ...(Number.isFinite(Number(business.lat)) && Number.isFinite(Number(business.lng)) ? {
      geo: {
        '@type': 'GeoCoordinates',
        latitude: Number(business.lat),
        longitude: Number(business.lng)
      }
    } : {}),
    ...(Number(business.reviews) > 0 && Number(business.rating) > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: Number(business.rating),
        reviewCount: Number(business.reviews),
        bestRating: 5,
        worstRating: 1
      }
    } : {}),
    ...(products.length > 0 ? {
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: `Carta de ${business.name}`,
        itemListElement: products.slice(0, 20).map(p => ({
          '@type': 'Offer',
          priceCurrency: 'ARS',
          price: Number(p.price) || 0,
          availability: 'https://schema.org/InStock',
          url: `${SITE_ORIGIN}/?tienda=${encodeURIComponent(business.id)}&producto=${encodeURIComponent(p.id)}`,
          itemOffered: {
            '@type': 'Product',
            name: p.name,
            description: p.description || p.categoryName || 'Desayuno artesanal',
            image: toAbsoluteImageUrl(p.image)
          }
        }))
      }
    } : {})
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'GOD MARKET', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: `Desayunos en ${neighborhood}`, item: `${SITE_ORIGIN}/desayunos-a-domicilio-garin` },
      { '@type': 'ListItem', position: 3, name: business.name, item: canonicalUrl }
    ]
  };

  const productsHtml = products.length > 0 ? `
      <section>
        <h2>Carta de ${escapeHtml(business.name)} (${products.length} ${products.length === 1 ? 'propuesta' : 'propuestas'})</h2>
        <div class="seo-products-grid">
          ${products.map(p => `
            <article class="seo-product-card">
              <img src="${escapeHtml(toAbsoluteImageUrl(p.image))}" alt="${escapeHtml(p.name)} — ${escapeHtml(business.name)}" loading="lazy">
              <div class="seo-card-body">
                <h3>${escapeHtml(p.name)}</h3>
                ${p.description ? `<p class="seo-card-sub">${escapeHtml(p.description)}</p>` : ''}
                <div class="seo-product-footer">
                  <strong class="seo-price">${escapeHtml(formatArs(p.price))}</strong>
                  <a class="public-page-cta seo-btn-sm" href="/?tienda=${encodeURIComponent(business.id)}&producto=${encodeURIComponent(p.id)}">Personalizar y pedir</a>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      </section>` : `
      <section class="seo-callout-box">
        <p>${escapeHtml(business.name)} está actualizando su carta. Entrá a la tienda para consultar disponibilidad o escribirles directo.</p>
        <a class="public-page-cta seo-cta-solid" href="/?tienda=${encodeURIComponent(business.id)}">Abrir tienda en GOD MARKET</a>
      </section>`;

  const reviewsHtml = reviews.length > 0 ? `
      <section>
        <h2>Opiniones verificadas (${reviews.length})</h2>
        <div class="seo-highlights-grid">
          ${reviews.slice(0, 6).map(r => `
            <div class="seo-highlight-card">
              <strong>${escapeHtml(r.customerName || 'Cliente')} · ${'★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))}</strong>
              ${r.comment ? `<p>“${escapeHtml(r.comment)}”</p>` : ''}
            </div>
          `).join('')}
        </div>
      </section>` : '';

  return `${renderSharedHead({
    title,
    description,
    canonicalUrl,
    ogImage: coverUrl,
    ogType: 'restaurant',
    jsonLdGraphs: [bakerySchema, breadcrumbSchema]
  })}
<body>
  <header class="public-page-header">
    <a class="public-page-brand" href="/">GOD MARKET</a>
    <nav class="public-page-nav" aria-label="Navegación principal">
      <a href="/">Marketplace</a>
      <a href="/desayunos-a-domicilio-garin">Garín</a>
      <a href="/desayunos-a-domicilio-escobar">Escobar</a>
      <a href="/desayunos-sorpresa-cumpleanos">Boxes regalo</a>
    </nav>
  </header>

  <main class="public-page-main">
    <article class="public-page-content seo-landing-article">
      <nav class="seo-breadcrumbs" aria-label="Ruta de navegación">
        <a href="/">Inicio</a> <span>/</span> <a href="/desayunos-a-domicilio-garin">Locales</a> <span>/</span> <span>${escapeHtml(business.name)}</span>
      </nav>

      <div class="seo-store-hero">
        <img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(business.name)} — ${escapeHtml(neighborhood)}" class="seo-store-hero-img">
        <div class="seo-store-hero-info">
          <p class="public-page-eyebrow">${escapeHtml(neighborhood)} · Buenos Aires</p>
          <h1>${escapeHtml(business.name)}</h1>
          <p class="seo-lead">${escapeHtml(business.tagline || 'Cafetería y pastelería artesanal')}</p>
          ${business.description ? `<p>${escapeHtml(business.description)}</p>` : ''}
          <div class="seo-store-pills">
            ${business.schedule ? `<span class="seo-zone-pill">Horario: ${escapeHtml(business.schedule)}</span>` : ''}
            ${business.deliveryTime ? `<span class="seo-zone-pill">Demora: ${escapeHtml(business.deliveryTime)}</span>` : ''}
            ${business.deliveryRadiusKm ? `<span class="seo-zone-pill">Envíos hasta ${escapeHtml(business.deliveryRadiusKm)} km</span>` : ''}
            ${Number(business.reviews) > 0 && Number(business.rating) > 0 ? `<span class="seo-zone-pill">★ ${Number(business.rating).toFixed(1)} (${business.reviews})</span>` : ''}
          </div>
          <div class="seo-hero-cta-row">
            <a class="public-page-cta seo-cta-solid" href="/?tienda=${encodeURIComponent(business.id)}">Pedir online en ${escapeHtml(business.name)}</a>
            <a class="public-page-cta" href="/">Ver otros locales</a>
          </div>
        </div>
      </div>

      ${productsHtml}
      ${reviewsHtml}
    </article>
  </main>

  <footer class="public-page-footer">
    <nav aria-label="Información">
      <a href="/">Inicio</a>
      <a href="/desayunos-a-domicilio-garin">Desayunos en Garín</a>
      <a href="/desayunos-a-domicilio-escobar">Desayunos en Escobar</a>
      <a href="/vender-desayunos">Vendé tus desayunos</a>
    </nav>
  </footer>
</body>
</html>`;
}

function buildDynamicSitemapXml(db) {
  const today = formatIsoDate(new Date());
  const urls = [
    { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.00' },
    ...SEO_LANDING_PAGES.map(p => ({
      loc: `${SITE_ORIGIN}/${p.slug}`,
      lastmod: today,
      changefreq: 'weekly',
      priority: p.priority
    }))
  ];

  const businesses = db && typeof db.getBusinesses === 'function' ? db.getBusinesses() : [];
  for (const b of businesses) {
    if (!b || !b.id) continue;
    urls.push({
      loc: `${SITE_ORIGIN}/tienda/${encodeURIComponent(b.id)}`,
      lastmod: formatIsoDate(b.updatedAt || b.createdAt || today),
      changefreq: 'daily',
      priority: '0.85'
    });
  }

  urls.push(
    { loc: `${SITE_ORIGIN}/sobre-nosotros.html`, lastmod: today, changefreq: 'monthly', priority: '0.60' },
    { loc: `${SITE_ORIGIN}/contacto.html`, lastmod: today, changefreq: 'monthly', priority: '0.60' },
    { loc: `${SITE_ORIGIN}/terminos.html`, lastmod: today, changefreq: 'monthly', priority: '0.50' }
  );

  const itemsXml = urls.map(u => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${escapeHtml(u.lastmod)}</lastmod>
    <changefreq>${escapeHtml(u.changefreq)}</changefreq>
    <priority>${escapeHtml(u.priority)}</priority>
  </url>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${itemsXml}
</urlset>`;
}

/**
 * Enriquecimiento SSR liviano de index.html:
 * - Si viene ?tienda=<id>, inyecta título, descripción, canonical y og:image de ese local (ideal para WhatsApp/IG).
 * - Inyecta JSON-LD dinámico con el directorio activo de comercios para que Google descubra cada /tienda/:id.
 */
function enhanceIndexHtml(rawHtml, reqQuery, db) {
  let html = rawHtml;
  const businesses = db && typeof db.getBusinesses === 'function' ? db.getBusinesses() : [];
  const requestedStoreId = reqQuery && typeof reqQuery.tienda === 'string' ? reqQuery.tienda.trim() : '';

  if (requestedStoreId) {
    const store = businesses.find(b => b && b.id === requestedStoreId);
    if (store) {
      const storeTitle = `${store.name} — Desayunos y pastelería en ${store.neighborhood || 'Garín'} | GOD MARKET`;
      const storeDesc = `${store.tagline || `Pedí online en ${store.name}`} · ${store.neighborhood || 'Garín'}${store.schedule ? ` · ${store.schedule}` : ''}.`.slice(0, 160);
      const storeImg = toAbsoluteImageUrl(store.cover || (Array.isArray(store.covers) && store.covers[0]));
      const storeCanonical = `${SITE_ORIGIN}/tienda/${encodeURIComponent(store.id)}`;

      html = html
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(storeTitle)}</title>`)
        .replace(/<meta name="description"[\s\S]*?>/i, `<meta name="description" content="${escapeHtml(storeDesc)}">`)
        .replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${escapeHtml(storeCanonical)}">`)
        .replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${escapeHtml(storeCanonical)}">`)
        .replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(storeTitle)}">`)
        .replace(/<meta property="og:description"[\s\S]*?>/i, `<meta property="og:description" content="${escapeHtml(storeDesc)}">`)
        .replace(/<meta property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeHtml(storeImg)}">`)
        .replace(/<meta property="og:image:secure_url"[^>]*>/i, `<meta property="og:image:secure_url" content="${escapeHtml(storeImg)}">`)
        .replace(/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(storeTitle)}">`)
        .replace(/<meta name="twitter:description"[\s\S]*?>/i, `<meta name="twitter:description" content="${escapeHtml(storeDesc)}">`)
        .replace(/<meta name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${escapeHtml(storeImg)}">`);
    }
  }

  if (businesses.length > 0) {
    const dynamicListSchema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Cafeterías y pastelerías activas en GOD MARKET',
      numberOfItems: businesses.length,
      itemListElement: businesses.slice(0, 30).map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        url: `${SITE_ORIGIN}/tienda/${encodeURIComponent(b.id)}`
      }))
    };
    const scriptTag = `\n  <script type="application/ld+json">${safeJsonLd(dynamicListSchema)}</script>\n</head>`;
    html = html.replace('</head>', scriptTag);
  }

  return html;
}

module.exports = {
  SEO_LANDING_PAGES,
  getLandingPageBySlug,
  renderLandingPageHtml,
  renderStorePageHtml,
  buildDynamicSitemapXml,
  enhanceIndexHtml
};
