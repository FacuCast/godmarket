(function (root) {
  const TIME_ZONE = 'America/Argentina/Buenos_Aires';
  const THEMES = {
    christmas: {
      themeColor: '#0E1B16'
    },
    newYear: {
      themeColor: '#111827'
    },
    easter: {
      themeColor: '#18231E'
    },
    threeKings: {
      themeColor: '#211D32'
    },
    carnival: {
      themeColor: '#24182D'
    },
    valentines: {
      themeColor: '#281A22'
    },
    womenDay: {
      themeColor: '#281A22'
    },
    remembrance: {
      themeColor: '#202933'
    },
    malvinas: {
      themeColor: '#14283A'
    },
    immigrantsDay: {
      themeColor: '#292117'
    },
    animalsDay: {
      themeColor: '#182A23'
    },
    laborDay: {
      themeColor: '#292117'
    },
    patriotic: {
      themeColor: '#14283A'
    },
    guemes: {
      themeColor: '#292018'
    },
    cockadeDay: {
      themeColor: '#14283A'
    },
    flagDay: {
      themeColor: '#14283A'
    },
    fathersDay: {
      themeColor: '#1C2635'
    },
    friendshipDay: {
      themeColor: '#2A2118'
    },
    childrensDay: {
      themeColor: '#182A26'
    },
    sanMartin: {
      themeColor: '#14283A'
    },
    teachersDay: {
      themeColor: '#1C2635'
    },
    spring: {
      themeColor: '#182A23'
    },
    culturalDiversity: {
      themeColor: '#2A2118'
    },
    mothersDay: {
      themeColor: '#281A22'
    },
    traditionDay: {
      themeColor: '#292117'
    },
    sovereignty: {
      themeColor: '#14283A'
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
      '5-25': ['may-revolution', THEMES.patriotic],
      '6-20': ['flag-day', THEMES.flagDay],
      '7-9': ['independence-day', THEMES.patriotic],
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
      return { id: 'christmas', ...THEMES.christmas };
    }
    return null;
  }

  function applySeasonalTheme(date) {
    const theme = getSeasonalTheme(date);
    const html = root.document.documentElement;
    const themeColor = root.document.querySelector('meta[name="theme-color"]');

    if (theme) {
      html.dataset.season = theme.id;
    } else {
      delete html.dataset.season;
    }

    if (themeColor) {
      themeColor.content = theme ? theme.themeColor : '#0E1B16';
    }

    return theme;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getSeasonalTheme };
  }

  if (root.document) applySeasonalTheme();
})(typeof window !== 'undefined' ? window : globalThis);
