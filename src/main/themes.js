'use strict';

/* Temas visuales de Garlic.
 *
 * El identificador se guarda en state.json. `system` no es un tema de color:
 * el renderizador lo resuelve a claro u oscuro según el sistema operativo.
 */

const THEMES = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'system', label: 'Sistema' }
];

const THEME_IDS = new Set(THEMES.map((theme) => theme.id));

function isTheme(value) {
  return typeof value === 'string' && THEME_IDS.has(value);
}

function themeLabel(value) {
  const theme = THEMES.find((item) => item.id === value);
  return theme ? theme.label : THEMES[0].label;
}

module.exports = { THEMES, THEME_IDS, isTheme, themeLabel };
