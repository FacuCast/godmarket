const test = require('node:test');
const assert = require('node:assert/strict');
const { getSeasonalTheme } = require('../js/seasonal-theme');

function buenosAiresDate(value) {
  return new Date(`${value}T12:00:00-03:00`);
}

test('activates Christmas and New Year themes within their date ranges', () => {
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-12-07')), null);
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-12-08')).id, 'christmas');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-12-25')).id, 'christmas');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-12-26')).id, 'new-year');
  assert.equal(getSeasonalTheme(buenosAiresDate('2027-01-05')).id, 'new-year');
  assert.equal(getSeasonalTheme(buenosAiresDate('2027-01-06')).id, 'three-kings');
  assert.equal(getSeasonalTheme(buenosAiresDate('2027-01-07')), null);
});

test('activates Easter from Good Friday through Easter Monday', () => {
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-04-01')), null);
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-04-02')).id, 'malvinas');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-04-03')).id, 'easter');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-04-06')).id, 'easter');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-04-07')), null);
});

test('activates popular and commemorative Argentine dates', () => {
  const observances = [
    ['2026-01-06', 'three-kings'],
    ['2026-02-14', 'valentines'],
    ['2026-02-16', 'carnival'],
    ['2026-03-08', 'women-day'],
    ['2026-03-24', 'remembrance'],
    ['2026-04-02', 'malvinas'],
    ['2026-04-29', 'animals-day'],
    ['2026-05-01', 'labor-day'],
    ['2026-05-18', 'cockade-day'],
    ['2026-05-25', 'may-revolution'],
    ['2026-06-15', 'guemes'],
    ['2026-06-20', 'flag-day'],
    ['2026-06-21', 'fathers-day'],
    ['2026-07-09', 'independence-day'],
    ['2026-07-20', 'friendship-day'],
    ['2026-08-16', 'childrens-day'],
    ['2026-08-17', 'san-martin'],
    ['2026-09-04', 'immigrants-day'],
    ['2026-09-11', 'teachers-day'],
    ['2026-09-21', 'spring'],
    ['2026-10-12', 'cultural-diversity'],
    ['2026-10-18', 'mothers-day'],
    ['2026-11-10', 'tradition-day'],
    ['2026-11-23', 'sovereignty']
  ];

  observances.forEach(([date, id]) => {
    const theme = getSeasonalTheme(buenosAiresDate(date));
    assert.equal(theme.id, id, `${date} should activate ${id}`);
    assert.ok(theme.themeColor, `${id} should define its browser theme color`);
  });
});

test('does not activate a Halloween theme', () => {
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-10-31')), null);
});

test('uses the Buenos Aires calendar date for seasonal boundaries', () => {
  assert.equal(getSeasonalTheme(new Date('2026-12-08T02:59:59Z')), null);
  assert.equal(getSeasonalTheme(new Date('2026-12-08T03:00:00Z')).id, 'christmas');
});

test('keeps GOD MARKET brand identity color and defines ornament metadata on festive dates', () => {
  const dec8 = getSeasonalTheme(buenosAiresDate('2026-12-08'));
  assert.equal(dec8.id, 'christmas');
  assert.equal(dec8.ornamentGroup, 'christmas');
  assert.equal(dec8.themeColor, '#0E1B16');
  assert.ok(dec8.label.includes('8 Dic'));

  const july9 = getSeasonalTheme(buenosAiresDate('2026-07-09'));
  assert.equal(july9.ornamentGroup, 'patriotic');
  assert.equal(july9.themeColor, '#0E1B16');

  const dec30 = getSeasonalTheme(buenosAiresDate('2026-12-30'));
  assert.equal(dec30.id, 'new-year');
  assert.ok(dec30.label.includes('Fin de Año'));
  assert.ok(dec30.bannerText.includes('2027'));

  const jan1 = getSeasonalTheme(buenosAiresDate('2027-01-01'));
  assert.equal(jan1.id, 'new-year');
  assert.ok(jan1.label.includes('2027'));

  // Ventana previa comercial para fechas clave de desayunos en Argentina (sin romper fechas cívicas)
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-02-12')).id, 'valentines');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-10-15')).id, 'mothers-day');
  assert.equal(getSeasonalTheme(buenosAiresDate('2026-07-18')).id, 'friendship-day');
});
