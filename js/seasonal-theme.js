(function (root) {
  const TIME_ZONE = 'America/Argentina/Buenos_Aires';
  const BRAND_THEME_COLOR = '#0E1B16';

  const THEMES = {
    christmas: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'christmas',
      accentStyle: 'festive-gold',
      particles: 'snow-gold',
      label: 'Felices Fiestas',
      bannerText: 'Navidad en tu barrio · Pan dulce, boxes y desayunos artesanales',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    newYear: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'new-year',
      accentStyle: 'champagne',
      particles: 'sparkles-gold',
      label: 'Fin de Año',
      bannerText: 'Brindá y recibí el nuevo año con un desayuno artesanal en tu barrio',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    easter: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'easter',
      accentStyle: 'botanical',
      particles: 'sparkles-gold',
      label: 'Felices Pascuas',
      bannerText: 'Pascuas artesanales · Roscas, huevos y desayunos para compartir',
      ctaLabel: 'Ver carta',
      ctaCategory: 'desayunos'
    },
    threeKings: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'three-kings',
      accentStyle: 'champagne',
      particles: 'sparkles-gold',
      label: 'Día de Reyes',
      bannerText: 'Día de Reyes · Rosca artesanal y desayunos en familia',
      ctaLabel: 'Ver desayunos',
      ctaCategory: 'desayunos'
    },
    carnival: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'carnival',
      accentStyle: 'festive-gold',
      particles: 'confetti-soft',
      label: 'Carnaval',
      bannerText: 'Finde largo de Carnaval · Desayunos y meriendas sin apuro',
      ctaLabel: 'Explorar',
      ctaCategory: 'desayunos'
    },
    valentines: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      accentStyle: 'rose-gold',
      particles: 'petals-rose',
      label: 'San Valentín',
      bannerText: 'Sorprendé en San Valentín con un desayuno sorpresa y tarjeta dedicatoria',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    womenDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      accentStyle: 'rose-gold',
      particles: 'none',
      label: 'Día de la Mujer',
      bannerText: '8 de Marzo · Un detalle artesanal para agasajar y compartir',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    remembrance: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'remembrance',
      accentStyle: 'civic-solemn',
      particles: 'none',
      label: 'Memoria, Verdad y Justicia'
    },
    malvinas: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'none',
      label: 'Malvinas Argentinas'
    },
    immigrantsDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      accentStyle: 'champagne',
      particles: 'none',
      label: 'Día del Inmigrante'
    },
    animalsDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      accentStyle: 'botanical',
      particles: 'none',
      label: 'Día del Animal'
    },
    laborDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      accentStyle: 'champagne',
      particles: 'none',
      label: 'Día del Trabajador',
      bannerText: '1° de Mayo · Disfrutá un desayuno sin moverte de casa'
    },
    patriotic: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'sparkles-sky',
      label: 'Fecha Patria',
      bannerText: 'Sabores patrios en tu barrio · Pastelitos, facturas y café caliente',
      ctaLabel: 'Ver desayunos',
      ctaCategory: 'desayunos'
    },
    guemes: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      accentStyle: 'patriotic',
      particles: 'none',
      label: 'Gral. Güemes'
    },
    cockadeDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'none',
      label: 'Día de la Escarapela'
    },
    flagDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'sparkles-sky',
      label: 'Día de la Bandera'
    },
    fathersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      accentStyle: 'champagne',
      particles: 'sparkles-gold',
      label: 'Día del Padre',
      bannerText: 'Reservá el desayuno sorpresa para Papá con dedicatoria',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    friendshipDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      accentStyle: 'champagne',
      particles: 'sparkles-gold',
      label: 'Día del Amigo',
      bannerText: 'Celebrá el Día del Amigo compartiendo un box de desayuno o merienda',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    childrensDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      accentStyle: 'festive-gold',
      particles: 'confetti-soft',
      label: 'Día de la Niñez',
      bannerText: 'Desayunos, cookies y meriendas especiales para el Día de la Niñez',
      ctaLabel: 'Ver propuestas',
      ctaCategory: 'desayunos'
    },
    sanMartin: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'none',
      label: 'Gral. San Martín'
    },
    teachersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      accentStyle: 'champagne',
      particles: 'none',
      label: 'Día del Maestro',
      bannerText: 'Regalá un detalle dulce y artesanal en el Día del Maestro',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    spring: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      accentStyle: 'botanical',
      particles: 'petals-gold',
      label: 'Día de la Primavera',
      bannerText: '¡Feliz Primavera! Brunch, iced coffee y pastelería fresca de estación',
      ctaLabel: 'Ver brunch',
      ctaCategory: 'brunch'
    },
    culturalDiversity: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      accentStyle: 'champagne',
      particles: 'none',
      label: 'Diversidad Cultural'
    },
    mothersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      accentStyle: 'rose-gold',
      particles: 'petals-rose',
      label: 'Día de la Madre',
      bannerText: 'Reservá con tiempo el desayuno sorpresa para Mamá con tarjeta impresa',
      ctaLabel: 'Ver boxes',
      ctaCategory: 'boxes'
    },
    traditionDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      accentStyle: 'champagne',
      particles: 'none',
      label: 'Día de la Tradición',
      bannerText: 'Día de la Tradición · Mate, facturas, pastelitos y sabores nuestros',
      ctaLabel: 'Ver desayunos',
      ctaCategory: 'desayunos'
    },
    sovereignty: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      accentStyle: 'patriotic',
      particles: 'none',
      label: 'Soberanía Nacional'
    }
  };

  function getEasterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return Date.UTC(year, month - 1, day);
  }

  function getNthWeekday(year, month, weekday, occurrence) {
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const day = 1 + (weekday - firstWeekday + 7) % 7 + (occurrence - 1) * 7;
    return Date.UTC(year, month - 1, day);
  }

  function getObservedMovableHoliday(year, month, day) {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const shift = weekday === 2 || weekday === 3
      ? 1 - weekday
      : weekday === 4 || weekday === 5
        ? 8 - weekday
        : 0;
    return Date.UTC(year, month - 1, day + shift);
  }

  function getPreviewThemeFromUrl() {
    try {
      if (!root.location || !root.location.search) return null;
      const params = new URLSearchParams(root.location.search);
      const key = (params.get('temporada') || params.get('season') || '').trim().toLowerCase();
      if (!key) return null;
      const map = {
        'new-year': { id: 'new-year', ...THEMES.newYear, label: 'Fin de Año · ¡Feliz Año Nuevo!' },
        'fin-de-ano': { id: 'new-year', ...THEMES.newYear, label: 'Fin de Año · ¡Feliz Año Nuevo!' },
        'christmas': { id: 'christmas', ...THEMES.christmas },
        'navidad': { id: 'christmas', ...THEMES.christmas },
        'three-kings': { id: 'three-kings', ...THEMES.threeKings },
        'reyes': { id: 'three-kings', ...THEMES.threeKings },
        'valentines': { id: 'valentines', ...THEMES.valentines },
        'san-valentin': { id: 'valentines', ...THEMES.valentines },
        'carnival': { id: 'carnival', ...THEMES.carnival },
        'carnaval': { id: 'carnival', ...THEMES.carnival },
        'easter': { id: 'easter', ...THEMES.easter },
        'pascuas': { id: 'easter', ...THEMES.easter },
        'may-revolution': { id: 'may-revolution', ...THEMES.patriotic, label: '25 de Mayo' },
        '25-de-mayo': { id: 'may-revolution', ...THEMES.patriotic, label: '25 de Mayo' },
        'independence-day': { id: 'independence-day', ...THEMES.patriotic, label: '9 de Julio' },
        '9-de-julio': { id: 'independence-day', ...THEMES.patriotic, label: '9 de Julio' },
        'flag-day': { id: 'flag-day', ...THEMES.flagDay },
        'fathers-day': { id: 'fathers-day', ...THEMES.fathersDay },
        'dia-del-padre': { id: 'fathers-day', ...THEMES.fathersDay },
        'friendship-day': { id: 'friendship-day', ...THEMES.friendshipDay },
        'dia-del-amigo': { id: 'friendship-day', ...THEMES.friendshipDay },
        'childrens-day': { id: 'childrens-day', ...THEMES.childrensDay },
        'spring': { id: 'spring', ...THEMES.spring },
        'primavera': { id: 'spring', ...THEMES.spring },
        'mothers-day': { id: 'mothers-day', ...THEMES.mothersDay },
        'dia-de-la-madre': { id: 'mothers-day', ...THEMES.mothersDay },
        'tradition-day': { id: 'tradition-day', ...THEMES.traditionDay },
        'tradicion': { id: 'tradition-day', ...THEMES.traditionDay }
      };
      return map[key] || null;
    } catch (_) {
      return null;
    }
  }

  function getSeasonalTheme(date) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    }).formatToParts(date || new Date());
    const values = {};
    parts.forEach((part) => {
      if (part.type !== 'literal') values[part.type] = Number(part.value);
    });

    const year = values.year;
    const month = values.month;
    const day = values.day;
    const dateKey = Date.UTC(year, month - 1, day);
    const easterSunday = getEasterSunday(year);

    // 1. Fechas fijas exactas de Argentina (máxima prioridad)
    const fixedThemes = {
      '1-6': ['three-kings', THEMES.threeKings],
      '2-14': ['valentines', THEMES.valentines],
      '3-8': ['women-day', THEMES.womenDay],
      '3-24': ['remembrance', THEMES.remembrance],
      '4-2': ['malvinas', THEMES.malvinas],
      '4-29': ['animals-day', THEMES.animalsDay],
      '5-1': ['labor-day', THEMES.laborDay],
      '5-18': ['cockade-day', THEMES.cockadeDay],
      '5-25': ['may-revolution', { ...THEMES.patriotic, label: '25 de Mayo', bannerText: '25 de Mayo · Pastelitos, medialunas y tradición argentina' }],
      '6-20': ['flag-day', THEMES.flagDay],
      '7-9': ['independence-day', { ...THEMES.patriotic, label: '9 de Julio', bannerText: '9 de Julio · Independencia y sabores artesanales en tu barrio' }],
      '7-20': ['friendship-day', THEMES.friendshipDay],
      '9-4': ['immigrants-day', THEMES.immigrantsDay],
      '9-11': ['teachers-day', THEMES.teachersDay],
      '9-21': ['spring', THEMES.spring],
      '11-10': ['tradition-day', THEMES.traditionDay]
    };
    const fixedTheme = fixedThemes[`${month}-${day}`];
    if (fixedTheme) {
      return { id: fixedTheme[0], ...fixedTheme[1] };
    }

    // 2. Fechas móviles oficiales de Argentina
    const carnivalMonday = easterSunday - 48 * 86400000;
    if (dateKey === carnivalMonday || dateKey === carnivalMonday + 86400000) {
      return { id: 'carnival', ...THEMES.carnival };
    }
    const fathersDayDate = getNthWeekday(year, 6, 0, 3);
    if (dateKey === fathersDayDate) {
      return { id: 'fathers-day', ...THEMES.fathersDay };
    }
    const childrensDayDate = getNthWeekday(year, 8, 0, 3);
    if (dateKey === childrensDayDate) {
      return { id: 'childrens-day', ...THEMES.childrensDay };
    }
    const mothersDayDate = getNthWeekday(year, 10, 0, 3);
    if (dateKey === mothersDayDate) {
      return { id: 'mothers-day', ...THEMES.mothersDay };
    }
    if (dateKey === getObservedMovableHoliday(year, 6, 17)) {
      return { id: 'guemes', ...THEMES.guemes };
    }
    if (dateKey === getObservedMovableHoliday(year, 8, 17)) {
      return { id: 'san-martin', ...THEMES.sanMartin };
    }
    if (dateKey === getObservedMovableHoliday(year, 10, 12)) {
      return { id: 'cultural-diversity', ...THEMES.culturalDiversity };
    }
    if (dateKey === getObservedMovableHoliday(year, 11, 20)) {
      return { id: 'sovereignty', ...THEMES.sovereignty };
    }

    // 3. Ventanas festivas principales (Pascuas, Navidad, Fin de Año / Año Nuevo)
    if (dateKey >= easterSunday - 2 * 86400000 && dateKey <= easterSunday + 86400000) {
      return { id: 'easter', ...THEMES.easter };
    }
    if ((month === 12 && day >= 26) || (month === 1 && day <= 5)) {
      const nextYear = month === 12 ? year + 1 : year;
      const label = month === 12
        ? (day === 31 ? `¡Feliz ${nextYear}!` : `Fin de Año ${year}`)
        : `¡Feliz ${year}!`;
      const bannerText = month === 12
        ? `Despedí el ${year} y recibí el ${nextYear} con un desayuno artesanal en tu barrio`
        : `Empezá el ${year} con un desayuno fresco hecho en tu barrio`;
      return { id: 'new-year', ...THEMES.newYear, label, bannerText };
    }
    if (month === 12 && day >= 8 && day <= 25) {
      const label = day === 8 ? '8 Dic · Armado del árbol' : 'Felices Fiestas';
      return { id: 'christmas', ...THEMES.christmas, label };
    }

    // 4. Ventanas previas de reserva para fechas clave de desayunos sorpresa en Argentina
    if (month === 2 && day >= 10 && day <= 13) {
      return { id: 'valentines', ...THEMES.valentines, label: 'Semana de San Valentín' };
    }
    if (month === 5 && day === 24) {
      return { id: 'may-revolution', ...THEMES.patriotic, label: 'Víspera del 25 de Mayo', bannerText: '25 de Mayo · Reservá pastelitos, facturas y café caliente' };
    }
    if (dateKey >= fathersDayDate - 5 * 86400000 && dateKey < fathersDayDate) {
      return { id: 'fathers-day', ...THEMES.fathersDay, label: 'Semana del Padre' };
    }
    if (month === 7 && day === 8) {
      return { id: 'independence-day', ...THEMES.patriotic, label: 'Víspera del 9 de Julio', bannerText: '9 de Julio · Sabores patrios y pastelería artesanal' };
    }
    if (month === 7 && day >= 17 && day <= 19) {
      return { id: 'friendship-day', ...THEMES.friendshipDay, label: 'Semana del Amigo' };
    }
    if (dateKey >= childrensDayDate - 3 * 86400000 && dateKey < childrensDayDate) {
      return { id: 'childrens-day', ...THEMES.childrensDay, label: 'Semana de la Niñez' };
    }
    if (dateKey >= mothersDayDate - 5 * 86400000 && dateKey < mothersDayDate) {
      return { id: 'mothers-day', ...THEMES.mothersDay, label: 'Semana de Mamá' };
    }

    return null;
  }

  // ── Adornos vectoriales propios (verde pino, oro champán y acentos sutiles) ──
  function getMiniBadgeSvg(group) {
    switch (group) {
      case 'christmas':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 2.4l.8 1.9 2 .4-1.5 1.3.4 2-1.7-1-1.7 1 .4-2-1.5-1.3 2-.4L12 2.4z" fill="#F2D794"/>' +
          '<path d="M12 6.8L7.2 12.6h2.2L5.6 18.2h12.8l-3.8-5.6h2.2L12 6.8z" fill="#2E6B50" stroke="#C8A96A" stroke-width="1.35" stroke-linejoin="round"/>' +
          '<circle cx="10.4" cy="12.2" r="1" fill="#F4DD9D"/>' +
          '<circle cx="13.8" cy="15.2" r="1.1" fill="#C45753"/>' +
          '<circle cx="9.6" cy="15.8" r="0.95" fill="#F4DD9D"/>' +
          '<rect x="10.7" y="18.2" width="2.6" height="3.2" rx="0.6" fill="#C8A96A"/>' +
          '</svg>';

      case 'new-year':
        // Copas de brindis + destello de Fin de Año en oro champán
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M6.2 7.5L9.8 6.4L10.6 11.4C10.8 12.8 9.9 14.1 8.5 14.3C7.1 14.5 5.9 13.5 5.7 12.1L6.2 7.5Z" fill="rgba(242,215,148,0.28)" stroke="#E8CA82" stroke-width="1.35" stroke-linejoin="round"/>' +
          '<path d="M8.6 14.3L9.3 19M7.2 19.3L11.2 18.7" stroke="#C8A96A" stroke-width="1.3" stroke-linecap="round"/>' +
          '<path d="M17.8 7.5L14.2 6.4L13.4 11.4C13.2 12.8 14.1 14.1 15.5 14.3C16.9 14.5 18.1 13.5 18.3 12.1L17.8 7.5Z" fill="rgba(242,215,148,0.28)" stroke="#E8CA82" stroke-width="1.35" stroke-linejoin="round"/>' +
          '<path d="M15.4 14.3L14.7 19M12.8 18.7L16.8 19.3" stroke="#C8A96A" stroke-width="1.3" stroke-linecap="round"/>' +
          '<path d="M12 2L12.7 4.2L14.9 4.9L12.7 5.6L12 7.8L11.3 5.6L9.1 4.9L11.3 4.2L12 2Z" fill="#FFF3CC"/>' +
          '</svg>';

      case 'three-kings':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M4.5 17.5L3.5 8.5L8.2 12L12 6.5L15.8 12L20.5 8.5L19.5 17.5H4.5Z" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<circle cx="12" cy="4.2" r="1.1" fill="#FFF3CF"/>' +
          '</svg>';

      case 'easter':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 3.2C8.3 3.2 6 8.3 6 13.4C6 17.6 8.6 20.5 12 20.5C15.4 20.5 18 17.6 18 13.4C18 8.3 15.7 3.2 12 3.2Z" fill="rgba(200,169,106,0.18)" stroke="#E5C77E" stroke-width="1.5"/>' +
          '<path d="M6.8 12.5C8.5 11.2 10.2 13.8 12 12.5C13.8 11.2 15.5 13.8 17.2 12.5" stroke="#F2D794" stroke-width="1.35" stroke-linecap="round"/>' +
          '<circle cx="12" cy="8.2" r="1" fill="#F2D794"/>' +
          '</svg>';

      case 'patriotic':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<circle cx="12" cy="12" r="8.5" fill="#75B7DD" stroke="#C8A96A" stroke-width="1.2"/>' +
          '<circle cx="12" cy="12" r="5.3" fill="#F4EFE6"/>' +
          '<circle cx="12" cy="12" r="2.6" fill="#75B7DD"/>' +
          '<circle cx="12" cy="12" r="1.1" fill="#E6C36B"/>' +
          '</svg>';

      case 'romance':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 19.6C12 19.6 4.5 14.8 4.5 9.4C4.5 6.8 6.5 5 8.8 5C10.3 5 11.4 5.8 12 6.9C12.6 5.8 13.7 5 15.2 5C17.5 5 19.5 6.8 19.5 9.4C19.5 14.8 12 19.6 12 19.6Z" fill="rgba(214,132,146,0.28)" stroke="#E4B1BA" stroke-width="1.5" stroke-linejoin="round"/>' +
          '</svg>';

      case 'spring':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<circle cx="12" cy="7.2" r="2.6" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.2"/>' +
          '<circle cx="16.5" cy="10.5" r="2.6" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.2"/>' +
          '<circle cx="14.8" cy="15.8" r="2.6" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.2"/>' +
          '<circle cx="9.2" cy="15.8" r="2.6" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.2"/>' +
          '<circle cx="7.5" cy="10.5" r="2.6" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.2"/>' +
          '<circle cx="12" cy="12" r="2.2" fill="#F2D794"/>' +
          '</svg>';

      case 'remembrance':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M5 10.5L12 5L19 10.5L16.5 17.5L12 15.2L7.5 17.5L5 10.5Z" fill="rgba(244,239,230,0.18)" stroke="#F4EFE6" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path d="M9.8 16.5L12 19.5L14.2 16.5" stroke="#F4EFE6" stroke-width="1.3" stroke-linecap="round"/>' +
          '</svg>';

      case 'carnival':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M3 6.5C8 10.5 16 10.5 21 6.5" stroke="#C8A96A" stroke-width="1.4" stroke-linecap="round"/>' +
          '<polygon points="6,8.2 9.8,9.5 7.2,14" fill="#E5C77E"/>' +
          '<polygon points="10.4,9.6 13.6,9.6 12,14.8" fill="#68B98E"/>' +
          '<polygon points="14.2,9.5 18,8.2 16.8,14" fill="#D98B78"/>' +
          '</svg>';

      case 'tradition':
        // Mate argentino estilizado en oro champán
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M7 9.5C7 9.5 12 8.2 17 9.5C18.2 12.2 17.6 17.2 14.8 19.2H9.2C6.4 17.2 5.8 12.2 7 9.5Z" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path d="M13.5 9L17.5 3.8" stroke="#F2D794" stroke-width="1.5" stroke-linecap="round"/>' +
          '<path d="M8.5 19.2L7.5 21M15.5 19.2L16.5 21" stroke="#C8A96A" stroke-width="1.3" stroke-linecap="round"/>' +
          '</svg>';

      case 'family':
      default:
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 19V7" stroke="#C8A96A" stroke-width="1.4" stroke-linecap="round"/>' +
          '<path d="M12 14.5C8.5 14.5 6.2 12.2 6.2 9C9.4 9 11.8 11.1 12 14.5Z" fill="rgba(200,169,106,0.24)" stroke="#E5C77E" stroke-width="1.3"/>' +
          '<path d="M12 11.5C15.5 11.5 17.8 9.2 17.8 6C14.6 6 12.2 8.1 12 11.5Z" fill="rgba(200,169,106,0.24)" stroke="#E5C77E" stroke-width="1.3"/>' +
          '<circle cx="12" cy="5.2" r="1.2" fill="#F2D794"/>' +
          '</svg>';
    }
  }

  function getHeroOrnamentSvg(group) {
    switch (group) {
      case 'christmas':
        return '<svg viewBox="0 0 260 132" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs>' +
            '<radialGradient id="gmBaubleGold" cx="35%" cy="30%" r="68%">' +
              '<stop offset="0%" stop-color="#FFF7DE"/>' +
              '<stop offset="48%" stop-color="#D9B76B"/>' +
              '<stop offset="100%" stop-color="#8C6B29"/>' +
            '</radialGradient>' +
            '<radialGradient id="gmBaubleRuby" cx="35%" cy="30%" r="68%">' +
              '<stop offset="0%" stop-color="#E48882"/>' +
              '<stop offset="46%" stop-color="#A84245"/>' +
              '<stop offset="100%" stop-color="#5D1F23"/>' +
            '</radialGradient>' +
            '<linearGradient id="gmTreeGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#4A8E6E"/>' +
              '<stop offset="100%" stop-color="#1E4B38"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path d="M18 4 C86 24 176 26 254 6" stroke="#2D624B" stroke-width="3.2" stroke-linecap="round"/>' +
          '<g stroke="#3F7E62" stroke-width="1.7" stroke-linecap="round" opacity="0.9">' +
            '<path d="M36 9l-8 10M48 12l-6 12M62 15l-4 12M78 17l-7 11M94 19l-5 12M112 20l-6 12"/>' +
            '<path d="M132 21l-4 12M150 21l5 12M168 20l7 11M188 18l8 11M208 15l9 10M228 11l10 10"/>' +
            '<path d="M52 10l9 7M84 15l10 6M120 18l10 5M160 18l-9 7M196 14l-10 8M236 8l-11 9" stroke="#275641"/>' +
          '</g>' +
          '<g class="gm-ornament-glow">' +
            '<circle cx="46" cy="14" r="2.2" fill="#FFF3CC"/>' +
            '<circle cx="104" cy="21" r="2.4" fill="#FFE8A8"/>' +
            '<circle cx="164" cy="21" r="2.2" fill="#FFF3CC"/>' +
            '<circle cx="224" cy="13" r="2.4" fill="#FFE8A8"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="68" y1="16" x2="68" y2="50" stroke="#C8A96A" stroke-width="1" stroke-dasharray="2 2" opacity="0.78"/>' +
            '<path d="M68 48 L71.2 57.2 L80.5 60.5 L71.2 63.8 L68 73 L64.8 63.8 L55.5 60.5 L64.8 57.2 Z" fill="#F2D794" stroke="#B68F41" stroke-width="0.8"/>' +
            '<circle cx="68" cy="60.5" r="2" fill="#FFFBF0"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="126" y1="21" x2="126" y2="66" stroke="#C8A96A" stroke-width="1.1" opacity="0.85"/>' +
            '<rect x="122" y="65" width="8" height="4.5" rx="1.4" fill="#E6CA88" stroke="#9C7A33" stroke-width="0.7"/>' +
            '<circle cx="126" cy="84" r="15.5" fill="url(#gmBaubleGold)" stroke="rgba(255,247,222,0.45)" stroke-width="0.9"/>' +
            '<path d="M111.5 84 Q126 78 140.5 84" stroke="rgba(14,27,22,0.34)" stroke-width="1.2" fill="none"/>' +
            '<path d="M113 88 Q126 83 139 88" stroke="rgba(255,248,226,0.42)" stroke-width="1" fill="none"/>' +
            '<ellipse cx="121" cy="77.5" rx="3.5" ry="2.2" transform="rotate(-25 121 77.5)" fill="#FFFDF5" opacity="0.65"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="184" y1="18" x2="184" y2="54" stroke="#C8A96A" stroke-width="1.1" opacity="0.85"/>' +
            '<path d="M184 48 l1.5 3.4 3.6.7 -2.7 2.4 .7 3.5 -3.1-1.8 -3.1 1.8 .7-3.5 -2.7-2.4 3.6-.7 Z" fill="#FFF2CA"/>' +
            '<path d="M184 57 L171 74 H176.5 L167 90 H201 L191.5 74 H197 L184 57 Z" fill="url(#gmTreeGrad)" stroke="#D9B76B" stroke-width="1.4" stroke-linejoin="round"/>' +
            '<circle cx="180" cy="71" r="1.7" fill="#FFF2CA"/>' +
            '<circle cx="188.5" cy="77" r="1.8" fill="#D96B68"/>' +
            '<circle cx="177.5" cy="82.5" r="1.7" fill="#F2D794"/>' +
            '<circle cx="187" cy="85" r="1.5" fill="#FFF2CA"/>' +
            '<rect x="181.2" y="90" width="5.6" height="6" rx="1.2" fill="#C8A96A"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="232" y1="11" x2="232" y2="45" stroke="#C8A96A" stroke-width="1" opacity="0.82"/>' +
            '<rect x="229" y="44" width="6" height="3.8" rx="1.2" fill="#E6CA88"/>' +
            '<circle cx="232" cy="58" r="11" fill="url(#gmBaubleRuby)" stroke="rgba(244,221,157,0.42)" stroke-width="0.9"/>' +
            '<circle cx="228.5" cy="54" r="2.2" fill="#FFF5F0" opacity="0.52"/>' +
          '</g>' +
          '</svg>';

      case 'new-year':
        // Fin de Año / Año Nuevo: guirnalda de luces doradas + fuegos artificiales art-déco + copas de brindis champán
        return '<svg viewBox="0 0 280 142" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs>' +
            '<radialGradient id="gmNyGlow" cx="50%" cy="50%" r="50%">' +
              '<stop offset="0%" stop-color="#FFF5D4" stop-opacity="0.65"/>' +
              '<stop offset="100%" stop-color="#C8A96A" stop-opacity="0"/>' +
            '</radialGradient>' +
            '<linearGradient id="gmChampagneGrad" x1="0%" y1="0%" x2="0%" y2="100%">' +
              '<stop offset="0%" stop-color="#FFF2C4" stop-opacity="0.55"/>' +
              '<stop offset="100%" stop-color="#C8A96A" stop-opacity="0.18"/>' +
            '</linearGradient>' +
          '</defs>' +
          // Guirnalda superior curva con micro-luces cálidas
          '<path d="M16 4 C96 28 190 28 272 6" stroke="rgba(232,202,130,0.58)" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M36 9 C112 34 198 32 268 12" stroke="rgba(232,202,130,0.28)" stroke-width="1" stroke-dasharray="3 5"/>' +
          '<g class="gm-ornament-glow">' +
            '<circle cx="52" cy="14" r="2.4" fill="#FFF4CF"/>' +
            '<circle cx="96" cy="22" r="2.6" fill="#F2D794"/>' +
            '<circle cx="144" cy="25" r="2.4" fill="#FFF4CF"/>' +
            '<circle cx="192" cy="23" r="2.6" fill="#F2D794"/>' +
            '<circle cx="240" cy="15" r="2.4" fill="#FFF4CF"/>' +
          '</g>' +

          // Estallido principal de fuegos artificiales dorados (derecha)
          '<circle cx="218" cy="64" r="34" fill="url(#gmNyGlow)" class="gm-ornament-glow"/>' +
          '<g stroke="#F4DC9A" stroke-linecap="round" class="gm-ny-burst">' +
            '<line x1="218" y1="34" x2="218" y2="48" stroke-width="1.4"/>' +
            '<line x1="218" y1="80" x2="218" y2="94" stroke-width="1.4"/>' +
            '<line x1="188" y1="64" x2="202" y2="64" stroke-width="1.4"/>' +
            '<line x1="234" y1="64" x2="248" y2="64" stroke-width="1.4"/>' +
            '<line x1="197" y1="43" x2="207" y2="53" stroke-width="1.25"/>' +
            '<line x1="229" y1="75" x2="239" y2="85" stroke-width="1.25"/>' +
            '<line x1="239" y1="43" x2="229" y2="53" stroke-width="1.25"/>' +
            '<line x1="207" y1="75" x2="197" y2="85" stroke-width="1.25"/>' +
            '<line x1="206" y1="37" x2="211" y2="48" stroke-width="0.9" opacity="0.72"/>' +
            '<line x1="230" y1="37" x2="225" y2="48" stroke-width="0.9" opacity="0.72"/>' +
            '<line x1="245" y1="53" x2="234" y2="58" stroke-width="0.9" opacity="0.72"/>' +
            '<line x1="191" y1="53" x2="202" y2="58" stroke-width="0.9" opacity="0.72"/>' +
            '<circle cx="218" cy="64" r="3.2" fill="#FFF7DF" stroke="none"/>' +
            '<circle cx="218" cy="31" r="1.5" fill="#FFF4CF" stroke="none"/>' +
            '<circle cx="249" cy="64" r="1.5" fill="#FFF4CF" stroke="none"/>' +
            '<circle cx="195" cy="41" r="1.4" fill="#E8C778" stroke="none"/>' +
            '<circle cx="241" cy="87" r="1.4" fill="#E8C778" stroke="none"/>' +
          '</g>' +

          // Copas de brindis de Fin de Año colgando con elegancia (centro-izq)
          '<g class="gm-ornament-sway-a">' +
            '<line x1="138" y1="24" x2="138" y2="50" stroke="#C8A96A" stroke-width="1" stroke-dasharray="2 2" opacity="0.72"/>' +
            '<path d="M118 60 L132 56 L135 76 C135.8 81.2 132.4 85.8 127.4 86.5 C122.4 87.2 118 83.6 117.4 78.5 L118 60 Z" fill="url(#gmChampagneGrad)" stroke="#E8CA82" stroke-width="1.45" stroke-linejoin="round"/>' +
            '<path d="M127.4 86.5 L130 105 M122 106.2 L137.5 103.8" stroke="#C8A96A" stroke-width="1.4" stroke-linecap="round"/>' +
            '<path d="M158 60 L144 56 L141 76 C140.2 81.2 143.6 85.8 148.6 86.5 C153.6 87.2 158 83.6 158.6 78.5 L158 60 Z" fill="url(#gmChampagneGrad)" stroke="#E8CA82" stroke-width="1.45" stroke-linejoin="round"/>' +
            '<path d="M148.6 86.5 L146 105 M138.5 103.8 L154 106.2" stroke="#C8A96A" stroke-width="1.4" stroke-linecap="round"/>' +
            // Destello del brindis entre copas
            '<path d="M138 39 L140.2 46.2 L147.5 48.5 L140.2 50.8 L138 58 L135.8 50.8 L128.5 48.5 L135.8 46.2 Z" fill="#FFF6D6"/>' +
            '<circle cx="126" cy="70" r="1.4" fill="#FFF5D4"/>' +
            '<circle cx="150" cy="71" r="1.4" fill="#FFF5D4"/>' +
          '</g>' +

          // Estrella colgante izquierda
          '<g class="gm-ornament-sway-b">' +
            '<line x1="74" y1="18" x2="74" y2="52" stroke="#C8A96A" stroke-width="1" opacity="0.78"/>' +
            '<path d="M74 49 L77.4 59.5 L88 63 L77.4 66.5 L74 77 L70.6 66.5 L60 63 L70.6 59.5 Z" fill="#F4DD9D" stroke="#C8A96A" stroke-width="0.8"/>' +
          '</g>' +

          // Destellos flotantes
          '<g class="gm-ornament-glow">' +
            '<circle cx="42" cy="48" r="1.8" fill="#F5DF9E"/>' +
            '<circle cx="104" cy="44" r="1.6" fill="#FFF5D6"/>' +
            '<circle cx="176" cy="96" r="2" fill="#E8C778"/>' +
            '<circle cx="256" cy="98" r="1.8" fill="#FFF5D6"/>' +
          '</g>' +
          '</svg>';

      case 'three-kings':
        return '<svg viewBox="0 0 240 116" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M40 44 Q118 22 198 34" stroke="rgba(232,202,137,0.45)" stroke-width="1.2" stroke-dasharray="2 5"/>' +
          '<g class="gm-ornament-glow">' +
            '<path d="M196 20 L199.5 31 L210.5 34.5 L199.5 38 L196 49 L192.5 38 L181.5 34.5 L192.5 31 Z" fill="#FFF2CA"/>' +
            '<circle cx="146" cy="28" r="2" fill="#E5C77E"/>' +
            '<circle cx="110" cy="32" r="1.6" fill="#FFF2CA"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="138" y1="0" x2="138" y2="54" stroke="#C8A96A" stroke-width="1" opacity="0.72"/>' +
            '<path d="M122 72 L120 56 L129 63 L138 53 L147 63 L156 56 L154 72 Z" fill="rgba(200,169,106,0.28)" stroke="#E6CA88" stroke-width="1.5" stroke-linejoin="round"/>' +
          '</g>' +
          '</svg>';

      case 'patriotic':
        // Cinta celeste y blanca con Escarapela + Sol de Mayo dorado
        return '<svg viewBox="0 0 260 124" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M36 4 C104 28 182 28 256 6" stroke="#75B7DD" stroke-width="4.2" stroke-linecap="round" opacity="0.82"/>' +
          '<path d="M40 9.5 C106 32.5 182 32.5 256 11.5" stroke="#F4EFE6" stroke-width="2.8" stroke-linecap="round" opacity="0.88"/>' +
          '<path d="M44 15 C108 37 182 37 256 17" stroke="#75B7DD" stroke-width="4.2" stroke-linecap="round" opacity="0.82"/>' +
          // Sol de Mayo sutil a la izquierda
          '<g class="gm-ornament-glow" stroke="#E8C778" stroke-linecap="round">' +
            '<circle cx="118" cy="64" r="9.5" fill="rgba(232,199,120,0.22)" stroke-width="1.4"/>' +
            '<line x1="118" y1="47" x2="118" y2="52" stroke-width="1.3"/>' +
            '<line x1="118" y1="76" x2="118" y2="81" stroke-width="1.3"/>' +
            '<line x1="101" y1="64" x2="106" y2="64" stroke-width="1.3"/>' +
            '<line x1="130" y1="64" x2="135" y2="64" stroke-width="1.3"/>' +
            '<line x1="106" y1="52" x2="109.5" y2="55.5" stroke-width="1.2"/>' +
            '<line x1="126.5" y1="72.5" x2="130" y2="76" stroke-width="1.2"/>' +
            '<line x1="130" y1="52" x2="126.5" y2="55.5" stroke-width="1.2"/>' +
            '<line x1="109.5" y1="72.5" x2="106" y2="76" stroke-width="1.2"/>' +
          '</g>' +
          // Escarapela argentina colgante
          '<g class="gm-ornament-sway-a">' +
            '<line x1="194" y1="24" x2="194" y2="54" stroke="#C8A96A" stroke-width="1.1"/>' +
            '<circle cx="194" cy="72" r="17.5" fill="#75B7DD" stroke="#E5C77E" stroke-width="1.5"/>' +
            '<circle cx="194" cy="72" r="11.2" fill="#F4EFE6"/>' +
            '<circle cx="194" cy="72" r="5.5" fill="#75B7DD"/>' +
            '<circle cx="194" cy="72" r="2.4" fill="#E8C778"/>' +
          '</g>' +
          '</svg>';

      case 'easter':
        return '<svg viewBox="0 0 240 118" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M26 6 C96 24 172 24 238 8" stroke="#3F7E62" stroke-width="2.4" stroke-linecap="round"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="118" y1="19" x2="118" y2="52" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M118 52 C110 52 105 63 105 73 C105 82 110.8 87.5 118 87.5 C125.2 87.5 131 82 131 73 C131 63 126 52 118 52 Z" fill="rgba(200,169,106,0.22)" stroke="#E5C77E" stroke-width="1.5"/>' +
            '<path d="M107 71 Q112.5 67 118 71 T129 71" stroke="#F4DD9D" stroke-width="1.4" fill="none"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="186" y1="17" x2="186" y2="44" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M186 44 C180 44 176.5 52 176.5 60 C176.5 66.8 180.6 71 186 71 C191.4 71 195.5 66.8 195.5 60 C195.5 52 192 44 186 44 Z" fill="rgba(104,185,142,0.22)" stroke="#8AD0AA" stroke-width="1.4"/>' +
          '</g>' +
          '</svg>';

      case 'romance':
        return '<svg viewBox="0 0 250 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M32 6 C106 24 178 24 246 8" stroke="#E4B1BA" stroke-width="1.5" opacity="0.72"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="126" y1="19" x2="126" y2="52" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M126 80 C126 80 110 70 110 59 C110 53.8 114.2 50 119 50 C122.2 50 124.7 51.8 126 54.2 C127.3 51.8 129.8 50 133 50 C137.8 50 142 53.8 142 59 C142 70 126 80 126 80 Z" fill="rgba(214,132,146,0.34)" stroke="#E7B3BC" stroke-width="1.5"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="194" y1="16" x2="194" y2="46" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M194 66 C194 66 183 59 183 51.5 C183 47.8 185.8 45.2 189.2 45.2 C191.4 45.2 193.1 46.4 194 48.1 C194.9 46.4 196.6 45.2 198.8 45.2 C202.2 45.2 205 47.8 205 51.5 C205 59 194 66 194 66 Z" fill="rgba(200,169,106,0.28)" stroke="#E5C77E" stroke-width="1.35"/>' +
          '</g>' +
          '<g class="gm-ornament-glow">' +
            '<circle cx="82" cy="36" r="1.8" fill="#F2D794"/>' +
            '<circle cx="162" cy="40" r="2" fill="#E7B3BC"/>' +
            '<circle cx="226" cy="42" r="1.7" fill="#F2D794"/>' +
          '</g>' +
          '</svg>';

      case 'remembrance':
        return '<svg viewBox="0 0 220 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<g opacity="0.85">' +
            '<path d="M150 28 L172 14 L194 28 L186 50 L172 42 L158 50 L150 28 Z" fill="rgba(244,239,230,0.12)" stroke="#F4EFE6" stroke-width="1.5" stroke-linejoin="round"/>' +
            '<path d="M164 46 L172 56 L180 46" stroke="#F4EFE6" stroke-width="1.3" stroke-linecap="round"/>' +
          '</g>' +
          '</svg>';

      case 'carnival':
        return '<svg viewBox="0 0 240 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M26 8 C96 36 172 36 238 10" stroke="#C8A96A" stroke-width="1.5"/>' +
          '<polygon points="58,18 82,24 67,44" fill="rgba(229,199,126,0.85)"/>' +
          '<polygon points="94,26 118,29 104,50" fill="rgba(104,185,142,0.82)"/>' +
          '<polygon points="130,29 154,28 142,50" fill="rgba(217,139,120,0.82)"/>' +
          '<polygon points="166,26 190,21 181,43" fill="rgba(229,199,126,0.85)"/>' +
          '<polygon points="200,19 222,13 214,35" fill="rgba(104,185,142,0.82)"/>' +
          '</svg>';

      case 'tradition':
        // Laureles dorados + Mate argentino elegante
        return '<svg viewBox="0 0 240 116" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M36 6 C106 24 176 24 238 8" stroke="#C8A96A" stroke-width="1.6" stroke-linecap="round" opacity="0.72"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="176" y1="22" x2="176" y2="52" stroke="#C8A96A" stroke-width="1.1"/>' +
            '<path d="M162 60 C162 60 176 56.5 190 60 C193 67 191.5 79.5 184 85 H168 C160.5 79.5 159 67 162 60 Z" fill="rgba(200,169,106,0.24)" stroke="#E5C77E" stroke-width="1.5" stroke-linejoin="round"/>' +
            '<path d="M180 58 L192 43" stroke="#F4DD9D" stroke-width="1.8" stroke-linecap="round"/>' +
          '</g>' +
          '<g stroke="#E5C77E" stroke-width="1.2" fill="rgba(200,169,106,0.22)">' +
            '<ellipse cx="104" cy="24" rx="8" ry="4" transform="rotate(-24 104 24)"/>' +
            '<ellipse cx="136" cy="26" rx="9" ry="4.5" transform="rotate(18 136 26)"/>' +
            '<ellipse cx="212" cy="18" rx="7.5" ry="3.8" transform="rotate(14 212 18)"/>' +
          '</g>' +
          '</svg>';

      case 'spring':
      case 'family':
      default:
        return '<svg viewBox="0 0 240 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M36 6 C106 24 176 24 238 8" stroke="#3F7E62" stroke-width="2.2" stroke-linecap="round"/>' +
          '<g stroke="#E5C77E" stroke-width="1.2" fill="rgba(200,169,106,0.22)">' +
            '<ellipse cx="98" cy="24" rx="8" ry="4" transform="rotate(-24 98 24)"/>' +
            '<ellipse cx="136" cy="26" rx="9" ry="4.5" transform="rotate(18 136 26)"/>' +
            '<ellipse cx="176" cy="24" rx="8.5" ry="4" transform="rotate(-18 176 24)"/>' +
            '<ellipse cx="212" cy="18" rx="7.5" ry="3.8" transform="rotate(14 212 18)"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="176" y1="22" x2="176" y2="52" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M176 50 L179 58 L187 61 L179 64 L176 72 L173 64 L165 61 L173 58 Z" fill="#F2D794"/>' +
          '</g>' +
          '</svg>';
    }
  }

  function buildHeroParticlesMarkup(mode) {
    if (!mode || mode === 'none') return '';
    // Partículas ligeras posicionadas de forma determinista para cero saltos de layout
    const specs = [
      { left: '8%', top: '18%', size: 5, delay: '0s', dur: '6.2s' },
      { left: '19%', top: '72%', size: 4, delay: '1.1s', dur: '7.4s' },
      { left: '34%', top: '24%', size: 6, delay: '0.6s', dur: '5.8s' },
      { left: '48%', top: '82%', size: 4, delay: '2.0s', dur: '6.9s' },
      { left: '61%', top: '30%', size: 5, delay: '1.5s', dur: '6.1s' },
      { left: '72%', top: '74%', size: 6, delay: '0.3s', dur: '7.2s' },
      { left: '83%', top: '48%', size: 4, delay: '2.4s', dur: '5.9s' },
      { left: '92%', top: '28%', size: 5, delay: '0.9s', dur: '6.7s' },
      { left: '26%', top: '46%', size: 4, delay: '1.8s', dur: '7.6s' },
      { left: '54%', top: '16%', size: 5, delay: '2.9s', dur: '6.4s' }
    ];
    return specs.map((p, idx) =>
      `<span class="gm-season-particle gm-p-${mode} gm-p-v${idx % 3}" style="left:${p.left};top:${p.top};width:${p.size}px;height:${p.size}px;animation-delay:${p.delay};animation-duration:${p.dur};"></span>`
    ).join('');
  }

  function clearOrnaments(doc) {
    if (!doc) return;
    doc.querySelectorAll('.gm-season-hero-ornament, .gm-season-particles, .gm-season-greeting-bar, .gm-season-pill, .gm-season-footer-ornament, .gm-season-medallion-pin, .gm-season-brand-charm').forEach((el) => {
      el.remove();
    });
  }

  function renderOrnaments(theme) {
    const doc = root.document;
    if (!doc || !doc.body) return;

    clearOrnaments(doc);
    if (!theme) return;

    const group = theme.ornamentGroup || 'christmas';
    const miniSvg = getMiniBadgeSvg(group);
    const heroSvg = getHeroOrnamentSvg(group);

    // 1. Decoración del Hero Banner (partículas sutiles + adorno colgante + sello + cinta festiva)
    const hero = doc.getElementById('hero-banner') || doc.querySelector('.hero-banner-god');
    if (hero) {
      const particlesHtml = buildHeroParticlesMarkup(theme.particles);
      if (particlesHtml) {
        const particleLayer = doc.createElement('div');
        particleLayer.className = 'gm-season-particles';
        particleLayer.setAttribute('aria-hidden', 'true');
        particleLayer.innerHTML = particlesHtml;
        hero.insertBefore(particleLayer, hero.firstChild);
      }

      const heroDecor = doc.createElement('div');
      heroDecor.className = 'gm-season-hero-ornament';
      heroDecor.setAttribute('aria-hidden', 'true');
      heroDecor.innerHTML = heroSvg;
      hero.insertBefore(heroDecor, hero.firstChild);

      const eyebrow = hero.querySelector('.hero-eyebrow');
      if (eyebrow && theme.label) {
        const pill = doc.createElement('span');
        pill.className = 'gm-season-pill';
        pill.innerHTML = `${miniSvg}<span>${theme.label}</span>`;
        eyebrow.appendChild(pill);
      }

      // Cinta de saludo editorial en fechas festivas comerciales (nunca en fechas solemnes)
      if (theme.bannerText) {
        const bar = doc.createElement('div');
        bar.className = 'gm-season-greeting-bar';
        const ctaHtml = theme.ctaLabel && theme.ctaCategory
          ? `<button type="button" class="gm-season-greeting-cta" onclick="window.app && window.app.setCategory('${theme.ctaCategory}'); const el = document.getElementById('products-section-container'); if (el) el.scrollIntoView({behavior:'smooth'});">${theme.ctaLabel}</button>`
          : '';
        bar.innerHTML = `<span class="gm-season-greeting-icon">${miniSvg}</span><span class="gm-season-greeting-text">${theme.bannerText}</span>${ctaHtml}`;
        hero.appendChild(bar);
      }
    }

    // 2. Micro-adorno sutil junto al logo en el header de escritorio
    const headerBrand = doc.querySelector('.app-header .brand-godmarket');
    if (headerBrand) {
      const charm = doc.createElement('span');
      charm.className = 'gm-season-brand-charm';
      charm.setAttribute('aria-hidden', 'true');
      charm.title = theme.label || '';
      charm.innerHTML = miniSvg;
      headerBrand.appendChild(charm);
    }

    // 3. Adorno editorial sutil en el encabezado del footer
    const footerBrand = doc.querySelector('.gm-footer .gm-footer-brand');
    if (footerBrand && footerBrand.parentNode) {
      const footerDecor = doc.createElement('div');
      footerDecor.className = 'gm-season-footer-ornament';
      footerDecor.setAttribute('aria-hidden', 'true');
      footerDecor.innerHTML = `${miniSvg}<span class="gm-season-footer-label">${theme.label || ''}</span>`;
      footerBrand.parentNode.insertBefore(footerDecor, footerBrand);
    }

    // 4. Insignia festiva en el medallón de apertura Splash y banner de instalación PWA
    doc.querySelectorAll('.gm-splash-logo-frame, .pwa-logo-medallion').forEach((medallion) => {
      const pin = doc.createElement('span');
      pin.className = 'gm-season-medallion-pin';
      pin.setAttribute('aria-hidden', 'true');
      pin.innerHTML = miniSvg;
      medallion.appendChild(pin);
    });
  }

  function applySeasonalTheme(date) {
    const previewTheme = !date ? getPreviewThemeFromUrl() : null;
    const theme = previewTheme || getSeasonalTheme(date);
    const doc = root.document;
    if (!doc) return theme;

    const html = doc.documentElement;
    const themeColor = doc.querySelector('meta[name="theme-color"]');

    if (theme) {
      html.dataset.season = theme.id;
      html.dataset.seasonAccent = theme.accentStyle || 'champagne';
    } else {
      delete html.dataset.season;
      delete html.dataset.seasonAccent;
    }

    if (themeColor) {
      themeColor.content = theme ? theme.themeColor : BRAND_THEME_COLOR;
    }

    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', () => renderOrnaments(theme), { once: true });
    } else {
      renderOrnaments(theme);
    }

    return theme;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getSeasonalTheme };
  }

  if (root.document) {
    root.seasonalTheme = {
      getSeasonalTheme,
      applySeasonalTheme,
      renderOrnaments
    };
    applySeasonalTheme();
  }
})(typeof window !== 'undefined' ? window : globalThis);
