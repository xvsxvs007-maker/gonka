// П'ять машинок (їдуть вправо). carSVG(номер, ім'я) повертає SVG з ім'ям на кузові.
const CARS = [
  { title: 'Спорткар', body: 'M4 34 L6 22 L30 19 L48 8 L76 8 L94 20 L126 24 L128 34 Z', glass: 'M40 19 L51 11 L73 11 L84 19 Z' },
  { title: 'Седан', body: 'M4 34 L5 21 L24 19 L40 4 L84 4 L100 19 L124 22 L127 34 Z', glass: 'M33 18 L44 8 L80 8 L90 18 Z' },
  { title: 'Джип', body: 'M4 34 L4 3 L86 3 L98 17 L124 20 L127 34 Z', glass: 'M12 8 L82 8 L90 17 L12 17 Z' },
  { title: 'Ретро', body: 'M4 34 Q4 19 24 19 Q34 1 62 2 Q88 3 94 19 Q126 18 127 34 Z', glass: 'M34 18 Q42 7 61 7 Q80 8 84 18 Z' },
  { title: 'Фургон', body: 'M4 34 L4 2 L98 2 L122 18 L127 22 L127 34 Z', glass: 'M94 6 L114 18 L94 18 Z' },
];
// 10 кольорів (такий самий порядок у server.js)
const PAINTS = [['Червоний', '#e53948'], ['Синій', '#2457e6'], ['Зелений', '#1f9d55'], ['Фіолетовий', '#8e44ec'], ['Помаранчевий', '#f57c00'],
  ['Жовтий', '#f5c800'], ['Рожевий', '#ff5fb0'], ['Бірюзовий', '#12b8c9'], ['Білий', '#f1f1f1'], ['Чорний', '#1c1c22']];
function carSVG(i, paint, name) {
  const c = CARS[i] || CARS[0];
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 132 46" xmlns="http://www.w3.org/2000/svg">
    <path d="${c.body}" fill="${(PAINTS[paint] || PAINTS[0])[1]}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="${c.glass}" fill="#bfe6ff"/>
    <g fill="#111" stroke="#ddd" stroke-width="3"><circle cx="28" cy="36" r="8"/><circle cx="102" cy="36" r="8"/></g>
    <text x="65" y="30.5" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="12"
      fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke"></text></svg>`;
  const svg = t.content.firstElementChild, text = svg.querySelector('text');
  text.textContent = name || '';
  if ((name || '').length > 8) { text.setAttribute('textLength', '80'); text.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
  return svg;
}
