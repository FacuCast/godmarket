(function (root) {
  const TIME_ZONE = 'America/Argentina/Buenos_Aires';
  const BRAND_THEME_COLOR = '#0E1B16';

  const THEMES = {
    christmas: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'christmas',
      label: 'Felices Fiestas'
    },
    newYear: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'new-year',
      label: 'Feliz Año Nuevo'
    },
    easter: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'easter',
      label: 'Felices Pascuas'
    },
    threeKings: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'three-kings',
      label: 'Día de Reyes'
    },
    carnival: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'carnival',
      label: 'Carnaval'
    },
    valentines: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      label: 'San Valentín'
    },
    womenDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      label: 'Día de la Mujer'
    },
    remembrance: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'remembrance',
      label: 'Memoria, Verdad y Justicia'
    },
    malvinas: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      label: 'Malvinas Argentinas'
    },
    immigrantsDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      label: 'Día del Inmigrante'
    },
    animalsDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      label: 'Día del Animal'
    },
    laborDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      label: 'Día del Trabajador'
    },
    patriotic: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      label: 'Fecha Patria'
    },
    guemes: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      label: 'Gral. Güemes'
    },
    cockadeDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      label: 'Día de la Escarapela'
    },
    flagDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      label: 'Día de la Bandera'
    },
    fathersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      label: 'Día del Padre'
    },
    friendshipDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      label: 'Día del Amigo'
    },
    childrensDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      label: 'Día de la Niñez'
    },
    sanMartin: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
      label: 'Gral. San Martín'
    },
    teachersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'family',
      label: 'Día del Maestro'
    },
    spring: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'spring',
      label: 'Día de la Primavera'
    },
    culturalDiversity: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      label: 'Diversidad Cultural'
    },
    mothersDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'romance',
      label: 'Día de la Madre'
    },
    traditionDay: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'tradition',
      label: 'Día de la Tradición'
    },
    sovereignty: {
      themeColor: BRAND_THEME_COLOR,
      ornamentGroup: 'patriotic',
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

    const fixedThemes = {
      '1-6': ['three-kings', THEMES.threeKings],
      '2-14': ['valentines', THEMES.valentines],
      '3-8': ['women-day', THEMES.womenDay],
      '3-24': ['remembrance', THEMES.remembrance],
      '4-2': ['malvinas', THEMES.malvinas],
      '4-29': ['animals-day', THEMES.animalsDay],
      '5-1': ['labor-day', THEMES.laborDay],
      '5-18': ['cockade-day', THEMES.cockadeDay],
      '5-25': ['may-revolution', { ...THEMES.patriotic, label: '25 de Mayo' }],
      '6-20': ['flag-day', THEMES.flagDay],
      '7-9': ['independence-day', { ...THEMES.patriotic, label: '9 de Julio' }],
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

    const carnivalMonday = easterSunday - 48 * 86400000;
    if (dateKey === carnivalMonday || dateKey === carnivalMonday + 86400000) {
      return { id: 'carnival', ...THEMES.carnival };
    }
    if (dateKey === getNthWeekday(year, 6, 0, 3)) {
      return { id: 'fathers-day', ...THEMES.fathersDay };
    }
    if (dateKey === getNthWeekday(year, 8, 0, 3)) {
      return { id: 'childrens-day', ...THEMES.childrensDay };
    }
    if (dateKey === getNthWeekday(year, 10, 0, 3)) {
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
    if (dateKey >= easterSunday - 2 * 86400000 && dateKey <= easterSunday + 86400000) {
      return { id: 'easter', ...THEMES.easter };
    }
    if ((month === 12 && day >= 26) || (month === 1 && day <= 5)) {
      return { id: 'new-year', ...THEMES.newYear };
    }
    if (month === 12 && day >= 8 && day <= 25) {
      const label = day === 8 ? '8 Dic · Armado del árbol' : 'Felices Fiestas';
      return { id: 'christmas', ...THEMES.christmas, label };
    }
    return null;
  }

  // ── Adornos vectoriales propios (en verde pino, oro champán y acentos sutiles) ──
  function getMiniBadgeSvg(group) {
    switch (group) {
      case 'christmas':
        // Arbolito navideño minimalista en pino y oro champán con estrellita superior
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 2.4l.8 1.9 2 .4-1.5 1.3.4 2-1.7-1-1.7 1 .4-2-1.5-1.3 2-.4L12 2.4z" fill="#F2D794"/>' +
          '<path d="M12 6.8L7.2 12.6h2.2L5.6 18.2h12.8l-3.8-5.6h2.2L12 6.8z" fill="#2E6B50" stroke="#C8A96A" stroke-width="1.35" stroke-linejoin="round"/>' +
          '<circle cx="10.4" cy="12.2" r="1" fill="#F4DD9D"/>' +
          '<circle cx="13.8" cy="15.2" r="1.1" fill="#C45753"/>' +
          '<circle cx="9.6" cy="15.8" r="0.95" fill="#F4DD9D"/>' +
          '<rect x="10.7" y="18.2" width="2.6" height="3.2" rx="0.6" fill="#C8A96A"/>' +
          '</svg>';

      case 'new-year':
        return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M12 2.5L13.7 9.3L20.5 11L13.7 12.7L12 19.5L10.3 12.7L3.5 11L10.3 9.3L12 2.5Z" fill="#F2D794" stroke="#C8A96A" stroke-width="1"/>' +
          '<circle cx="18.2" cy="5.5" r="1.2" fill="#F2D794"/>' +
          '<circle cx="6.2" cy="17.8" r="1" fill="#C8A96A"/>' +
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
        // Escarapela argentina sutil y elegante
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
        // Rama de pino botánico + adornos de arbolito colgantes (esferas dorada y bordó, arbolito y estrella)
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

          // Guirnalda superior curva de ramas de pino
          '<path d="M18 4 C86 24 176 26 254 6" stroke="#2D624B" stroke-width="3.2" stroke-linecap="round"/>' +
          '<g stroke="#3F7E62" stroke-width="1.7" stroke-linecap="round" opacity="0.9">' +
            '<path d="M36 9l-8 10M48 12l-6 12M62 15l-4 12M78 17l-7 11M94 19l-5 12M112 20l-6 12"/>' +
            '<path d="M132 21l-4 12M150 21l5 12M168 20l7 11M188 18l8 11M208 15l9 10M228 11l10 10"/>' +
            '<path d="M52 10l9 7M84 15l10 6M120 18l10 5M160 18l-9 7M196 14l-10 8M236 8l-11 9" stroke="#275641"/>' +
          '</g>' +

          // Lucecitas cálidas sutiles en la guirnalda
          '<g class="gm-ornament-glow">' +
            '<circle cx="46" cy="14" r="2.2" fill="#FFF3CC"/>' +
            '<circle cx="104" cy="21" r="2.4" fill="#FFE8A8"/>' +
            '<circle cx="164" cy="21" r="2.2" fill="#FFF3CC"/>' +
            '<circle cx="224" cy="13" r="2.4" fill="#FFE8A8"/>' +
          '</g>' +

          // Adorno colgante 1: Estrellita dorada del arbolito
          '<g class="gm-ornament-sway-a">' +
            '<line x1="68" y1="16" x2="68" y2="50" stroke="#C8A96A" stroke-width="1" stroke-dasharray="2 2" opacity="0.78"/>' +
            '<path d="M68 48 L71.2 57.2 L80.5 60.5 L71.2 63.8 L68 73 L64.8 63.8 L55.5 60.5 L64.8 57.2 Z" fill="#F2D794" stroke="#B68F41" stroke-width="0.8"/>' +
            '<circle cx="68" cy="60.5" r="2" fill="#FFFBF0"/>' +
          '</g>' +

          // Adorno colgante 2: Esfera navideña principal dorada champán
          '<g class="gm-ornament-sway-b">' +
            '<line x1="126" y1="21" x2="126" y2="66" stroke="#C8A96A" stroke-width="1.1" opacity="0.85"/>' +
            '<rect x="122" y="65" width="8" height="4.5" rx="1.4" fill="#E6CA88" stroke="#9C7A33" stroke-width="0.7"/>' +
            '<circle cx="126" cy="84" r="15.5" fill="url(#gmBaubleGold)" stroke="rgba(255,247,222,0.45)" stroke-width="0.9"/>' +
            '<path d="M111.5 84 Q126 78 140.5 84" stroke="rgba(14,27,22,0.34)" stroke-width="1.2" fill="none"/>' +
            '<path d="M113 88 Q126 83 139 88" stroke="rgba(255,248,226,0.42)" stroke-width="1" fill="none"/>' +
            '<ellipse cx="121" cy="77.5" rx="3.5" ry="2.2" transform="rotate(-25 121 77.5)" fill="#FFFDF5" opacity="0.65"/>' +
          '</g>' +

          // Adorno colgante 3: Arbolito de Navidad dorado/pino con estrellita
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

          // Adorno colgante 4: Esfera chica bordó satinado (toque cálido sin teñir el sitio)
          '<g class="gm-ornament-sway-b">' +
            '<line x1="232" y1="11" x2="232" y2="45" stroke="#C8A96A" stroke-width="1" opacity="0.82"/>' +
            '<rect x="229" y="44" width="6" height="3.8" rx="1.2" fill="#E6CA88"/>' +
            '<circle cx="232" cy="58" r="11" fill="url(#gmBaubleRuby)" stroke="rgba(244,221,157,0.42)" stroke-width="0.9"/>' +
            '<circle cx="228.5" cy="54" r="2.2" fill="#FFF5F0" opacity="0.52"/>' +
          '</g>' +
          '</svg>';

      case 'new-year':
        return '<svg viewBox="0 0 240 116" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M24 4 C92 22 164 24 234 6" stroke="rgba(200,169,106,0.42)" stroke-width="1.4" stroke-dasharray="3 5"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="94" y1="16" x2="94" y2="48" stroke="#C8A96A" stroke-width="1" opacity="0.75"/>' +
            '<path d="M94 45 L97.5 56 L108.5 59.5 L97.5 63 L94 74 L90.5 63 L79.5 59.5 L90.5 56 Z" fill="#F5DF9E"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="158" y1="18" x2="158" y2="58" stroke="#C8A96A" stroke-width="1.1" opacity="0.85"/>' +
            '<path d="M158 53 L162.5 67.5 L177 72 L162.5 76.5 L158 91 L153.5 76.5 L139 72 L153.5 67.5 Z" fill="#FFF3CE" stroke="#C8A96A" stroke-width="0.9"/>' +
          '</g>' +
          '<g class="gm-ornament-glow">' +
            '<circle cx="58" cy="34" r="2" fill="#F5DF9E"/>' +
            '<circle cx="128" cy="40" r="2.2" fill="#FFF5D6"/>' +
            '<circle cx="204" cy="42" r="2.6" fill="#E6C57A"/>' +
            '<circle cx="218" cy="64" r="1.8" fill="#FFF5D6"/>' +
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
        // Cinta sutil celeste y blanca con escarapela y destello dorado (sin teñir todo el sitio de azul)
        return '<svg viewBox="0 0 240 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M44 4 C104 26 174 26 238 6" stroke="#75B7DD" stroke-width="4" stroke-linecap="round" opacity="0.78"/>' +
          '<path d="M48 9 C106 30 174 30 238 11" stroke="#F4EFE6" stroke-width="2.5" stroke-linecap="round" opacity="0.82"/>' +
          '<path d="M52 14 C108 34 174 34 238 15" stroke="#75B7DD" stroke-width="4" stroke-linecap="round" opacity="0.78"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="176" y1="22" x2="176" y2="52" stroke="#C8A96A" stroke-width="1.1"/>' +
            '<circle cx="176" cy="68" r="16" fill="#75B7DD" stroke="#E5C77E" stroke-width="1.4"/>' +
            '<circle cx="176" cy="68" r="10.2" fill="#F4EFE6"/>' +
            '<circle cx="176" cy="68" r="5" fill="#75B7DD"/>' +
            '<circle cx="176" cy="68" r="2.2" fill="#E5C77E"/>' +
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
        return '<svg viewBox="0 0 240 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M36 6 C104 22 174 22 238 8" stroke="#C8A96A" stroke-width="1.4" opacity="0.65"/>' +
          '<g class="gm-ornament-sway-a">' +
            '<line x1="128" y1="18" x2="128" y2="52" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M128 78 C128 78 113 68.5 113 58 C113 53 117 49.5 121.5 49.5 C124.5 49.5 126.8 51.2 128 53.5 C129.2 51.2 131.5 49.5 134.5 49.5 C139 49.5 143 53 143 58 C143 68.5 128 78 128 78 Z" fill="rgba(214,132,146,0.30)" stroke="#E7B3BC" stroke-width="1.5"/>' +
          '</g>' +
          '<g class="gm-ornament-sway-b">' +
            '<line x1="188" y1="16" x2="188" y2="44" stroke="#C8A96A" stroke-width="1"/>' +
            '<path d="M188 62 C188 62 178 55.6 178 48.6 C178 45.2 180.6 43 183.6 43 C185.6 43 187.2 44.1 188 45.6 C188.8 44.1 190.4 43 192.4 43 C195.4 43 198 45.2 198 48.6 C198 55.6 188 62 188 62 Z" fill="rgba(200,169,106,0.26)" stroke="#E5C77E" stroke-width="1.3"/>' +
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

      case 'spring':
      case 'tradition':
      case 'family':
      default:
        return '<svg viewBox="0 0 240 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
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

  function clearOrnaments(doc) {
    if (!doc) return;
    doc.querySelectorAll('.gm-season-hero-ornament, .gm-season-pill, .gm-season-footer-ornament, .gm-season-medallion-pin, .gm-season-brand-charm').forEach((el) => {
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

    // 1. Adorno colgante superior derecho del Hero Banner
    const hero = doc.getElementById('hero-banner') || doc.querySelector('.hero-banner-god');
    if (hero) {
      const heroDecor = doc.createElement('div');
      heroDecor.className = 'gm-season-hero-ornament';
      heroDecor.setAttribute('aria-hidden', 'true');
      heroDecor.innerHTML = heroSvg;
      hero.insertBefore(heroDecor, hero.firstChild);

      // Sello discreto de la fecha en el eyebrow (misma tipografía del sitio)
      const eyebrow = hero.querySelector('.hero-eyebrow');
      if (eyebrow && theme.label) {
        const pill = doc.createElement('span');
        pill.className = 'gm-season-pill';
        pill.innerHTML = `${miniSvg}<span>${theme.label}</span>`;
        eyebrow.appendChild(pill);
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
      footerDecor.innerHTML = miniSvg;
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
    const theme = getSeasonalTheme(date);
    const doc = root.document;
    if (!doc) return theme;

    const html = doc.documentElement;
    const themeColor = doc.querySelector('meta[name="theme-color"]');

    if (theme) {
      html.dataset.season = theme.id;
    } else {
      delete html.dataset.season;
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
