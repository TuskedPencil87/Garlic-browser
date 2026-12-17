'use strict';

/* Creador de páginas .clove para Garlic — sin dependencias.
 *
 * Dos modos de edición (bloques y código puro) que se convierten entre sí.
 * El proyecto exportado se puede firmar aquí mismo (WebCrypto + ZIP) o con
 * tools/creador/build-clove.js (Node + Ed25519).
 */

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

const BASE_CSS = `/* CSS base del creador Garlic */
:root {
  --ink: #242424;
  --muted: #666;
  --line: #dedbd3;
  --panel: #f6f5f1;
  --accent: #3f5d45;
  color-scheme: light;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #fff;
  color: var(--ink);
  font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.clove-page { max-width: 74ch; margin: 48px auto; padding: 0 24px 72px; }
h1, h2, h3, h4 { line-height: 1.25; margin: 1.5em 0 .5em; }
h1 { font-size: 2.1rem; }
h2 { font-size: 1.55rem; }
h3 { font-size: 1.2rem; }
p { margin: 1em 0; }
.lead { font-size: 1.2rem; color: #444; }
ul, ol { padding-left: 1.4em; }
li { margin: .25em 0; }
a { color: var(--accent); text-underline-offset: 3px; }
blockquote {
  margin: 1.5em 0;
  padding: .2em 0 .2em 1em;
  border-left: 3px solid var(--line);
  color: var(--muted);
  font-style: italic;
}
.notice {
  margin: 1.5em 0;
  padding: 12px 16px;
  border-left: 4px solid var(--accent);
  border-radius: 4px;
  background: var(--panel);
}
pre, code {
  font-family: ui-monospace, Consolas, "Courier New", monospace;
  font-size: .9em;
}
pre {
  overflow-x: auto;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--panel);
  line-height: 1.55;
}
img, video {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 1.5em 0;
  border-radius: 4px;
}
figure { margin: 1.5em 0; }
figcaption { margin-top: -.9em; color: var(--muted); font-size: .9rem; text-align: center; }
button, .btn {
  display: inline-block;
  padding: 9px 16px;
  border: 1px solid var(--accent);
  border-radius: 4px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
button:hover, .btn:hover { filter: brightness(.94); }
hr { border: 0; border-top: 1px solid var(--line); margin: 2em 0; }
.spacer { height: 24px; }
.section { margin: 2em 0; }
.card {
  margin: 1em 0;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--panel);
}
.card > :first-child { margin-top: 0; }
.grid { display: grid; gap: 16px; margin: 1.5em 0; }
.grid > * { min-width: 0; }
.grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.field { margin: 12px 0; }
.field > span { display: block; margin-bottom: 4px; color: var(--muted); font-size: .9rem; }
input[type="text"], input[type="email"], input[type="password"], input[type="number"],
input[type="search"], input[type="url"], input[type="date"], textarea, select {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: #fff;
  color: inherit;
  font: inherit;
}
textarea { min-height: 96px; resize: vertical; }
.check { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
.check input { width: auto; }
table { width: 100%; margin: 1.5em 0; border-collapse: collapse; }
th, td { padding: 8px 10px; border: 1px solid var(--line); text-align: left; }
th { background: var(--panel); }
@media (max-width: 640px) {
  .clove-page { margin: 24px auto; }
  .grid-2, .grid-3 { grid-template-columns: 1fr; }
}`;

const PALETTE = [
  { group: 'Texto', items: [
    ['h1', 'Título H1'], ['h2', 'Título H2'], ['h3', 'Título H3'],
    ['lead', 'Introducción'], ['p', 'Párrafo'], ['quote', 'Cita'],
    ['list', 'Lista'], ['ordered', 'Lista numerada'], ['code', 'Bloque de código'],
    ['notice', 'Aviso destacado'], ['table', 'Tabla']
  ]},
  { group: 'Botones y enlaces', items: [
    ['button', 'Botón'], ['link', 'Enlace']
  ]},
  { group: 'Imágenes y multimedia', items: [
    ['image', 'Imagen'], ['video', 'Vídeo']
  ]},
  { group: 'Formularios', items: [
    ['form', 'Formulario'], ['input', 'Campo de texto'], ['textarea', 'Área de texto'],
    ['select', 'Selector'], ['checkbox', 'Casilla']
  ]},
  { group: 'Secciones y columnas', items: [
    ['section', 'Sección'], ['columns2', 'Dos columnas'], ['columns3', 'Tres columnas'],
    ['card', 'Tarjeta'], ['divider', 'Separador'], ['spacer', 'Espacio'],
    ['html', 'HTML libre']
  ]}
];

const LABELS = {};
for (const group of PALETTE) for (const [type, label] of group.items) LABELS[type] = label;

const TEXT_TYPES = new Set([
  'h1', 'h2', 'h3', 'lead', 'p', 'quote', 'list', 'ordered', 'code',
  'notice', 'table', 'button', 'link'
]);
const EDITABLE_INLINE = new Set([
  'h1', 'h2', 'h3', 'lead', 'p', 'quote', 'list', 'ordered', 'code',
  'notice', 'button', 'link'
]);
const CONTAINERS = new Set(['form', 'section', 'columns2', 'columns3', 'card']);
const FIELD_TYPES = new Set(['input', 'textarea', 'select', 'checkbox']);
const DEFAULT_CLOVES = ['sin-clasificar'];
const CLOVE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const KNOWN_PERMISSIONS = ['network', 'peel:structure', 'read:dom', 'classify'];
const STORAGE_KEY = 'garlic.creador.autosave.v1';
const MODE_KEY = 'garlic.creador.mode.v1';
const KEY_KEY = 'garlic.creador.key.v1';
const RESERVED_NAMES = new Set(['manifest.json', 'signature.sig']);
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

// ---------------------------------------------------------------------------
// Datos del autocompletado (sin dependencias, estilo VS Code)
// ---------------------------------------------------------------------------

const HTML_TAGS = [
  ['a', 'Enlace'], ['abbr', 'Abreviatura'], ['article', 'Artículo'], ['aside', 'Lateral'],
  ['audio', 'Audio'], ['blockquote', 'Cita'], ['body', 'Cuerpo'], ['br', 'Salto de línea'],
  ['button', 'Botón'], ['code', 'Código'], ['details', 'Desplegable'], ['div', 'Contenedor'],
  ['em', 'Énfasis'], ['figcaption', 'Pie de figura'], ['figure', 'Figura'], ['footer', 'Pie'],
  ['form', 'Formulario'], ['h1', 'Título 1'], ['h2', 'Título 2'], ['h3', 'Título 3'],
  ['h4', 'Título 4'], ['h5', 'Título 5'], ['h6', 'Título 6'], ['head', 'Cabecera'],
  ['header', 'Encabezado'], ['hr', 'Separador'], ['html', 'Documento'], ['iframe', 'Marco'],
  ['img', 'Imagen'], ['input', 'Campo'], ['label', 'Etiqueta'], ['li', 'Elemento de lista'],
  ['link', 'Recurso enlazado'], ['main', 'Contenido principal'], ['mark', 'Resaltado'],
  ['meta', 'Metadatos'], ['nav', 'Navegación'], ['ol', 'Lista numerada'], ['option', 'Opción'],
  ['p', 'Párrafo'], ['pre', 'Texto preformateado'], ['script', 'Script'], ['section', 'Sección'],
  ['select', 'Selector'], ['small', 'Texto pequeño'], ['source', 'Fuente multimedia'],
  ['span', 'Texto en línea'], ['strong', 'Negrita'], ['style', 'Estilos'], ['summary', 'Resumen'],
  ['table', 'Tabla'], ['tbody', 'Cuerpo de tabla'], ['td', 'Celda'], ['textarea', 'Área de texto'],
  ['tfoot', 'Pie de tabla'], ['th', 'Cabecera de celda'], ['thead', 'Cabecera de tabla'],
  ['time', 'Fecha u hora'], ['title', 'Título del documento'], ['tr', 'Fila'], ['ul', 'Lista'],
  ['video', 'Vídeo']
];
const HTML_VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr']);
const HTML_ATTRIBUTES = [
  ['class', 'Clase CSS'], ['id', 'Identificador'], ['href', 'Destino'], ['src', 'Origen'],
  ['alt', 'Texto alternativo'], ['title', 'Título'], ['target', 'Destino de apertura'],
  ['rel', 'Relación'], ['type', 'Tipo'], ['name', 'Nombre'], ['value', 'Valor'],
  ['placeholder', 'Marcador'], ['required', 'Obligatorio'], ['disabled', 'Deshabilitado'],
  ['checked', 'Marcado'], ['selected', 'Seleccionado'], ['for', 'Asociado a'], ['width', 'Ancho'],
  ['height', 'Alto'], ['style', 'Estilo en línea'], ['role', 'Rol ARIA'],
  ['aria-label', 'Etiqueta accesible'], ['aria-hidden', 'Oculto para lectores'],
  ['loading', 'Carga diferida'], ['controls', 'Controles'], ['autoplay', 'Reproducción automática'],
  ['loop', 'Repetir'], ['muted', 'Silenciado'], ['poster', 'Miniatura'], ['action', 'Acción'],
  ['method', 'Método'], ['colspan', 'Columnas abarcadas'], ['rowspan', 'Filas abarcadas'],
  ['datetime', 'Fecha y hora'], ['download', 'Descargar']
];
const HTML_BOOLEAN_ATTRIBUTES = new Set(['required', 'disabled', 'checked', 'selected', 'controls', 'autoplay', 'loop', 'muted', 'download']);
const CSS_PROPERTIES = [
  ['display', 'Tipo de caja'], ['position', 'Posicionamiento'], ['top', 'Arriba'], ['right', 'Derecha'],
  ['bottom', 'Abajo'], ['left', 'Izquierda'], ['inset', 'Todos los lados'], ['z-index', 'Capa'],
  ['width', 'Ancho'], ['height', 'Alto'], ['min-width', 'Ancho mínimo'], ['max-width', 'Ancho máximo'],
  ['min-height', 'Alto mínimo'], ['max-height', 'Alto máximo'], ['margin', 'Margen'],
  ['margin-top', 'Margen superior'], ['margin-right', 'Margen derecho'], ['margin-bottom', 'Margen inferior'],
  ['margin-left', 'Margen izquierdo'], ['padding', 'Relleno'], ['padding-top', 'Relleno superior'],
  ['padding-right', 'Relleno derecho'], ['padding-bottom', 'Relleno inferior'],
  ['padding-left', 'Relleno izquierdo'], ['border', 'Borde'], ['border-width', 'Grosor del borde'],
  ['border-style', 'Estilo del borde'], ['border-color', 'Color del borde'],
  ['border-radius', 'Esquinas redondeadas'], ['background', 'Fondo'], ['background-color', 'Color de fondo'],
  ['background-image', 'Imagen de fondo'], ['color', 'Color del texto'], ['font', 'Tipografía'],
  ['font-family', 'Familia tipográfica'], ['font-size', 'Tamaño de letra'], ['font-weight', 'Grosor de letra'],
  ['font-style', 'Estilo de letra'], ['line-height', 'Altura de línea'], ['letter-spacing', 'Espaciado entre letras'],
  ['text-align', 'Alineación del texto'], ['text-decoration', 'Decoración del texto'],
  ['text-transform', 'Mayúsculas y minúsculas'], ['white-space', 'Espacios en blanco'],
  ['overflow', 'Desbordamiento'], ['overflow-x', 'Desbordamiento horizontal'],
  ['overflow-y', 'Desbordamiento vertical'], ['opacity', 'Opacidad'], ['box-shadow', 'Sombra'],
  ['box-sizing', 'Modelo de caja'], ['flex', 'Flexible'], ['flex-direction', 'Dirección flexible'],
  ['flex-wrap', 'Salto flexible'], ['justify-content', 'Alineación principal'],
  ['align-items', 'Alineación transversal'], ['align-content', 'Alineación de líneas'],
  ['gap', 'Separación'], ['grid-template-columns', 'Columnas de cuadrícula'],
  ['grid-template-rows', 'Filas de cuadrícula'], ['grid-column', 'Columna de cuadrícula'],
  ['grid-row', 'Fila de cuadrícula'], ['cursor', 'Cursor'], ['transition', 'Transición'],
  ['transform', 'Transformación'], ['animation', 'Animación'], ['content', 'Contenido generado'],
  ['object-fit', 'Ajuste de objeto'], ['aspect-ratio', 'Proporción'], ['visibility', 'Visibilidad'],
  ['list-style', 'Estilo de lista'], ['outline', 'Contorno'], ['filter', 'Filtro'],
  ['backdrop-filter', 'Filtro de fondo'], ['user-select', 'Selección de texto'],
  ['pointer-events', 'Eventos de puntero'], ['text-overflow', 'Recorte del texto'],
  ['vertical-align', 'Alineación vertical'], ['float', 'Flotación'], ['clear', 'Limpieza'],
  ['columns', 'Columnas'], ['column-gap', 'Separación de columnas'], ['row-gap', 'Separación de filas'],
  ['place-items', 'Alineación de cuadrícula'], ['place-content', 'Distribución de cuadrícula'],
  ['align-self', 'Alineación propia'], ['justify-self', 'Alineación propia'],
  ['order', 'Orden flexible'], ['flex-grow', 'Crecimiento flexible'],
  ['flex-shrink', 'Encogimiento flexible'], ['flex-basis', 'Base flexible'],
  ['background-size', 'Tamaño del fondo'], ['background-position', 'Posición del fondo'],
  ['background-repeat', 'Repetición del fondo'], ['background-attachment', 'Fijación del fondo'],
  ['border-top', 'Borde superior'], ['border-right', 'Borde derecho'],
  ['border-bottom', 'Borde inferior'], ['border-left', 'Borde izquierdo'],
  ['text-shadow', 'Sombra del texto'], ['word-break', 'Corte de palabras'],
  ['overflow-wrap', 'Corte de línea'], ['scroll-behavior', 'Desplazamiento suave'],
  ['scroll-margin', 'Margen de desplazamiento'], ['scroll-padding', 'Relleno de desplazamiento'],
  ['accent-color', 'Color de acento'], ['caret-color', 'Color del cursor'],
  ['color-scheme', 'Esquema de color']
];
const CSS_VALUES = {
  display: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'none', 'contents'],
  position: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  top: ['0', 'auto', '50%', '1rem'], right: ['0', 'auto', '50%', '1rem'],
  bottom: ['0', 'auto', '50%', '1rem'], left: ['0', 'auto', '50%', '1rem'],
  inset: ['0', 'auto', '1rem'],
  width: ['auto', '100%', '100vw', 'fit-content', 'min-content', 'max-content'],
  height: ['auto', '100%', '100vh', 'fit-content', 'min-content', 'max-content'],
  'min-width': ['0', '100%', '320px'], 'max-width': ['none', '100%', '74ch', '640px'],
  'min-height': ['0', '100%', '100vh'], 'max-height': ['none', '100%', '100vh'],
  margin: ['0', 'auto', '1rem', '1rem auto'], 'margin-top': ['0', 'auto', '1rem'],
  'margin-right': ['0', 'auto', '1rem'], 'margin-bottom': ['0', 'auto', '1rem'],
  'margin-left': ['0', 'auto', '1rem'], padding: ['0', '.5rem', '1rem', '1.5rem'],
  'padding-top': ['0', '.5rem', '1rem'], 'padding-right': ['0', '.5rem', '1rem'],
  'padding-bottom': ['0', '.5rem', '1rem'], 'padding-left': ['0', '.5rem', '1rem'],
  border: ['0', '1px solid', '1px solid transparent', '1px solid currentColor'],
  'border-width': ['0', '1px', '2px'], 'border-color': ['transparent', 'currentColor', '#dedbd3'],
  'border-radius': ['0', '4px', '8px', '999px', '50%'],
  background: ['none', 'transparent', '#fff', '#f6f5f1'],
  'background-color': ['transparent', 'currentColor', '#fff', '#f6f5f1', '#242424'],
  'background-image': ['none', 'linear-gradient(180deg, #fff, #f6f5f1)'],
  'background-size': ['auto', 'cover', 'contain', '100% 100%'],
  'background-position': ['center', 'top', 'bottom', 'left', 'right'],
  'background-repeat': ['repeat', 'no-repeat', 'repeat-x', 'repeat-y'],
  color: ['inherit', 'currentColor', 'transparent', '#242424', '#666', '#fff'],
  font: ['inherit', '16px/1.65 system-ui, sans-serif'],
  'font-family': ['inherit', 'system-ui, sans-serif', 'Georgia, serif', 'ui-monospace, monospace'],
  'font-size': ['inherit', '12px', '14px', '16px', '1rem', '1.25rem', '2rem'],
  'font-weight': ['400', '500', '600', '700', '800', 'bold', 'normal'],
  'font-style': ['normal', 'italic', 'oblique'],
  'line-height': ['normal', '1', '1.25', '1.5', '1.65'],
  'letter-spacing': ['normal', '.02em', '.05em', '.1em'],
  'text-align': ['left', 'center', 'right', 'justify', 'start', 'end'],
  'text-decoration': ['none', 'underline', 'line-through', 'overline'],
  'text-transform': ['none', 'uppercase', 'lowercase', 'capitalize'],
  'text-overflow': ['clip', 'ellipsis'],
  'white-space': ['normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line'],
  'word-break': ['normal', 'break-word', 'break-all', 'keep-all'],
  'overflow-wrap': ['normal', 'anywhere', 'break-word'],
  overflow: ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  'overflow-x': ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  'overflow-y': ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  'box-sizing': ['border-box', 'content-box'],
  'box-shadow': ['none', '0 1px 3px rgba(0,0,0,.12)', '0 2px 8px rgba(0,0,0,.16)'],
  opacity: ['0', '.25', '.5', '.75', '1'],
  'z-index': ['0', '1', '10', '100', '999'],
  flex: ['1', '1 1 auto', '0 1 auto', 'none'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
  'flex-grow': ['0', '1'], 'flex-shrink': ['0', '1'], 'flex-basis': ['auto', '0', '100%'],
  order: ['0', '-1', '1'],
  'justify-content': ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly'],
  'align-items': ['stretch', 'flex-start', 'flex-end', 'center', 'baseline'],
  'align-content': ['stretch', 'flex-start', 'flex-end', 'center', 'space-between', 'space-around'],
  'align-self': ['auto', 'stretch', 'flex-start', 'flex-end', 'center', 'baseline'],
  'justify-self': ['auto', 'stretch', 'start', 'end', 'center'],
  gap: ['0', '4px', '8px', '1rem', '1.5rem'],
  'row-gap': ['0', '4px', '8px', '1rem'], 'column-gap': ['0', '4px', '8px', '1rem'],
  'grid-template-columns': ['1fr', 'repeat(2, minmax(0, 1fr))', 'repeat(3, minmax(0, 1fr))'],
  'grid-template-rows': ['auto', '1fr', 'repeat(2, minmax(0, 1fr))'],
  'grid-column': ['auto', '1', '1 / -1', 'span 2'], 'grid-row': ['auto', '1', 'span 2'],
  'place-items': ['stretch', 'center', 'start', 'end'], 'place-content': ['center', 'space-between', 'space-around'],
  cursor: ['default', 'pointer', 'text', 'move', 'grab', 'grabbing', 'not-allowed', 'wait'],
  transition: ['none', 'all .2s ease', 'color .2s ease, background-color .2s ease'],
  transform: ['none', 'translateY(-2px)', 'translateX(0)', 'rotate(0deg)', 'scale(1.02)'],
  animation: ['none', 'fade-in .3s ease'],
  content: ['none', '""', 'attr(data-label)'],
  'object-fit': ['fill', 'contain', 'cover', 'none', 'scale-down'],
  'aspect-ratio': ['auto', '1 / 1', '4 / 3', '16 / 9'],
  visibility: ['visible', 'hidden', 'collapse'],
  'border-style': ['none', 'solid', 'dashed', 'dotted', 'double'],
  'list-style': ['none', 'disc', 'circle', 'square', 'decimal', 'lower-alpha'],
  'pointer-events': ['auto', 'none'],
  filter: ['none', 'blur(4px)', 'grayscale(1)', 'brightness(.9)'],
  'backdrop-filter': ['none', 'blur(8px)'],
  'user-select': ['auto', 'none', 'text', 'all'],
  'scroll-behavior': ['auto', 'smooth'],
  'color-scheme': ['light', 'dark', 'light dark']
};
const CSS_FUNCTIONS = [
  ['var', 'Variable CSS', 'var()', 4], ['calc', 'Cálculo', 'calc()', 5],
  ['min', 'Valor mínimo', 'min()', 4], ['max', 'Valor máximo', 'max()', 4],
  ['clamp', 'Valor limitado', 'clamp()', 6], ['url', 'Recurso externo', 'url("")', 5],
  ['rgb', 'Color RGB', 'rgb()', 4], ['rgba', 'Color RGBA', 'rgba()', 5],
  ['hsl', 'Color HSL', 'hsl()', 4], ['hsla', 'Color HSLA', 'hsla()', 5],
  ['linear-gradient', 'Degradado lineal', 'linear-gradient()', 18],
  ['radial-gradient', 'Degradado radial', 'radial-gradient()', 18],
  ['repeat', 'Repetición de cuadrícula', 'repeat()', 7],
  ['minmax', 'Tamaño de cuadrícula', 'minmax()', 7],
  ['translate', 'Traslación', 'translate()', 10], ['translateX', 'Traslación horizontal', 'translateX()', 11],
  ['translateY', 'Traslación vertical', 'translateY()', 11], ['scale', 'Escala', 'scale()', 7],
  ['rotate', 'Rotación', 'rotate()', 7]
];
const CSS_PSEUDO_CLASSES = [
  ['hover', 'Puntero encima'], ['focus', 'Con foco'], ['focus-visible', 'Foco visible'],
  ['active', 'Activo'], ['visited', 'Visitado'], ['disabled', 'Deshabilitado'],
  ['checked', 'Marcado'], ['required', 'Obligatorio'], ['invalid', 'No válido'],
  ['first-child', 'Primer hijo'], ['last-child', 'Último hijo'], ['nth-child', 'Hijo n'],
  ['not', 'No coincide', 'not()', 4], ['is', 'Cualquiera de', 'is()', 3],
  ['where', 'Cualquiera de', 'where()', 6], ['before', 'Antes'], ['after', 'Después'],
  ['placeholder', 'Marcador'], ['selection', 'Selección']
];
const CSS_AT_RULES = [
  ['@media', 'Consulta de medios', 'media (min-width: 640px) { }'],
  ['@supports', 'Consulta de compatibilidad', 'supports (display: grid) { }'],
  ['@keyframes', 'Fotogramas', 'keyframes nombre { }'],
  ['@font-face', 'Fuente web', 'font-face { }'],
  ['@import', 'Importar estilos', 'import url("estilos.css");']
];
const JS_WORDS = [
  ['const', 'Constante'], ['let', 'Variable de bloque'], ['var', 'Variable'], ['function', 'Función'],
  ['return', 'Devolver'], ['if', 'Condición'], ['else', 'Alternativa'], ['for', 'Bucle for'],
  ['while', 'Bucle while'], ['do', 'Bucle do'], ['switch', 'Selección'], ['case', 'Caso'],
  ['default', 'Valor por defecto'], ['break', 'Salir'], ['continue', 'Continuar'],
  ['try', 'Intentar'], ['catch', 'Capturar'], ['finally', 'Finalizar'], ['throw', 'Lanzar'],
  ['new', 'Instanciar'], ['this', 'Este objeto'], ['class', 'Clase'], ['extends', 'Hereda'],
  ['super', 'Superclase'], ['async', 'Asíncrono'], ['await', 'Esperar'], ['yield', 'Ceder'],
  ['import', 'Importar'], ['export', 'Exportar'], ['from', 'Desde'], ['as', 'Como'],
  ['typeof', 'Tipo de'], ['instanceof', 'Instancia de'], ['in', 'En'], ['of', 'De'],
  ['delete', 'Eliminar propiedad'], ['void', 'Sin valor'], ['null', 'Nulo'],
  ['undefined', 'Indefinido'], ['true', 'Verdadero'], ['false', 'Falso'],
  ['document', 'Documento DOM'], ['window', 'Ventana'], ['console', 'Consola'],
  ['navigator', 'Navegador'], ['location', 'Ubicación'], ['history', 'Historial'],
  ['screen', 'Pantalla'], ['event', 'Evento'], ['target', 'Elemento destino'],
  ['localStorage', 'Almacenamiento local'], ['sessionStorage', 'Almacenamiento de sesión'],
  ['JSON', 'JSON'], ['Math', 'Matemáticas'], ['Date', 'Fecha'], ['Promise', 'Promesa'],
  ['fetch', 'Petición HTTP'], ['setTimeout', 'Temporizador'], ['setInterval', 'Intervalo'],
  ['clearTimeout', 'Cancela temporizador'], ['clearInterval', 'Cancela intervalo'],
  ['requestAnimationFrame', 'Siguiente fotograma'], ['queueMicrotask', 'Microtarea'],
  ['structuredClone', 'Copia profunda'], ['alert', 'Aviso'], ['confirm', 'Confirmación'],
  ['prompt', 'Pregunta'], ['Array', 'Matriz'], ['Object', 'Objeto'], ['String', 'Cadena'],
  ['Number', 'Número'], ['Boolean', 'Booleano'], ['Map', 'Mapa'], ['Set', 'Conjunto'],
  ['RegExp', 'Expresión regular'], ['Error', 'Error'], ['TypeError', 'Error de tipo'],
  ['querySelector', 'Busca un elemento'], ['querySelectorAll', 'Busca elementos'],
  ['getElementById', 'Busca por id'], ['getElementsByClassName', 'Busca por clase'],
  ['createElement', 'Crea elemento'], ['appendChild', 'Añade hijo'],
  ['append', 'Añade al final'], ['prepend', 'Añade al principio'], ['remove', 'Elimina'],
  ['addEventListener', 'Escucha un evento'], ['removeEventListener', 'Deja de escuchar'],
  ['preventDefault', 'Evita la acción por defecto'], ['stopPropagation', 'Detiene la propagación'],
  ['setAttribute', 'Define atributo'], ['getAttribute', 'Lee atributo'],
  ['classList', 'Clases del elemento'], ['textContent', 'Texto del elemento'],
  ['innerHTML', 'HTML interno'], ['innerText', 'Texto visible'], ['value', 'Valor'],
  ['style', 'Estilos en línea'], ['dataset', 'Datos del elemento'],
  ['focus', 'Enfoca'], ['blur', 'Quita el foco'], ['click', 'Pulsa'],
  ['closest', 'Ancestro más cercano'], ['matches', 'Coincide con selector'],
  ['forEach', 'Recorre elementos'], ['map', 'Transforma elementos'],
  ['filter', 'Filtra elementos'], ['find', 'Busca un elemento'],
  ['includes', 'Comprueba si contiene'], ['push', 'Añade al final'],
  ['pop', 'Quita el último'], ['slice', 'Copia una parte'], ['splice', 'Modifica una parte'],
  ['join', 'Une en texto'], ['split', 'Divide en partes'], ['trim', 'Quita espacios'],
  ['toLowerCase', 'Minúsculas'], ['toUpperCase', 'Mayúsculas'],
  ['replace', 'Reemplaza texto'], ['startsWith', 'Empieza por'], ['endsWith', 'Termina en']
];
const JS_MEMBERS = {
  console: [
    ['log', 'Registrar en consola'], ['info', 'Información'], ['warn', 'Advertencia'],
    ['error', 'Error'], ['debug', 'Depuración'], ['table', 'Tabla'],
    ['time', 'Inicia temporizador'], ['timeEnd', 'Termina temporizador'],
    ['group', 'Agrupa'], ['groupEnd', 'Cierra grupo'], ['count', 'Cuenta'],
    ['assert', 'Comprueba'], ['clear', 'Limpia la consola']
  ],
  document: [
    ['querySelector', 'Busca un elemento'], ['querySelectorAll', 'Busca elementos'],
    ['getElementById', 'Busca por id'], ['getElementsByClassName', 'Busca por clase'],
    ['getElementsByTagName', 'Busca por etiqueta'], ['createElement', 'Crea elemento'],
    ['createTextNode', 'Crea nodo de texto'], ['createDocumentFragment', 'Crea fragmento'],
    ['body', 'Cuerpo del documento'], ['head', 'Cabecera del documento'],
    ['documentElement', 'Elemento raíz'], ['title', 'Título'], ['cookie', 'Cookies'],
    ['readyState', 'Estado de carga'], ['activeElement', 'Elemento con foco'],
    ['addEventListener', 'Escucha un evento'], ['removeEventListener', 'Deja de escuchar'],
    ['append', 'Añade al final'], ['prepend', 'Añade al principio']
  ],
  window: [
    ['innerWidth', 'Ancho de la ventana'], ['innerHeight', 'Alto de la ventana'],
    ['scrollX', 'Desplazamiento horizontal'], ['scrollY', 'Desplazamiento vertical'],
    ['location', 'Ubicación'], ['history', 'Historial'], ['document', 'Documento'],
    ['localStorage', 'Almacenamiento local'], ['sessionStorage', 'Almacenamiento de sesión'],
    ['addEventListener', 'Escucha un evento'], ['removeEventListener', 'Deja de escuchar'],
    ['setTimeout', 'Temporizador'], ['clearTimeout', 'Cancela temporizador'],
    ['setInterval', 'Intervalo'], ['clearInterval', 'Cancela intervalo'],
    ['requestAnimationFrame', 'Siguiente fotograma'], ['fetch', 'Petición HTTP'],
    ['alert', 'Aviso'], ['confirm', 'Confirmación'], ['prompt', 'Pregunta'],
    ['matchMedia', 'Consulta de medios'], ['scrollTo', 'Desplaza'], ['scrollBy', 'Desplaza relativamente'],
    ['open', 'Abre ventana'], ['close', 'Cierra ventana']
  ],
  Math: [
    ['round', 'Redondea'], ['floor', 'Redondea abajo'], ['ceil', 'Redondea arriba'],
    ['abs', 'Valor absoluto'], ['min', 'Mínimo'], ['max', 'Máximo'],
    ['random', 'Número aleatorio'], ['pow', 'Potencia'], ['sqrt', 'Raíz cuadrada'],
    ['sign', 'Signo'], ['trunc', 'Quita decimales'], ['PI', 'Número pi'], ['E', 'Número e']
  ],
  JSON: [['parse', 'Texto a objeto'], ['stringify', 'Objeto a texto']],
  Array: [['isArray', 'Comprueba si es matriz'], ['from', 'Crea desde iterable'], ['of', 'Crea desde valores']],
  Object: [
    ['keys', 'Lista de claves'], ['values', 'Lista de valores'], ['entries', 'Claves y valores'],
    ['assign', 'Combina objetos'], ['create', 'Crea objeto'], ['freeze', 'Congela objeto'],
    ['seal', 'Sella objeto'], ['defineProperty', 'Define propiedad'],
    ['getOwnPropertyNames', 'Nombres de propiedades']
  ],
  String: [['fromCharCode', 'Crea desde códigos'], ['fromCodePoint', 'Crea desde puntos'], ['raw', 'Texto sin procesar']],
  Number: [
    ['isFinite', 'Comprueba finito'], ['isInteger', 'Comprueba entero'],
    ['isNaN', 'Comprueba no numérico'], ['parseFloat', 'Convierte a decimal'],
    ['parseInt', 'Convierte a entero']
  ],
  Promise: [
    ['all', 'Espera todas'], ['allSettled', 'Espera todas con estado'],
    ['any', 'Primera resuelta'], ['race', 'Primera terminada'],
    ['resolve', 'Resuelve'], ['reject', 'Rechaza']
  ],
  localStorage: [
    ['getItem', 'Lee un valor'], ['setItem', 'Guarda un valor'],
    ['removeItem', 'Borra un valor'], ['clear', 'Borra todo'], ['key', 'Nombre por índice'], ['length', 'Número de valores']
  ],
  sessionStorage: [
    ['getItem', 'Lee un valor'], ['setItem', 'Guarda un valor'],
    ['removeItem', 'Borra un valor'], ['clear', 'Borra todo'], ['key', 'Nombre por índice'], ['length', 'Número de valores']
  ],
  classList: [
    ['add', 'Añade clases'], ['remove', 'Quita clases'], ['toggle', 'Alterna clase'],
    ['contains', 'Comprueba clase'], ['replace', 'Reemplaza clase'], ['item', 'Clase por índice'],
    ['length', 'Número de clases'], ['value', 'Lista de clases']
  ],
  event: [
    ['target', 'Elemento destino'], ['currentTarget', 'Elemento del listener'],
    ['type', 'Tipo de evento'], ['key', 'Tecla'], ['code', 'Código de tecla'],
    ['clientX', 'Coordenada X'], ['clientY', 'Coordenada Y'],
    ['preventDefault', 'Evita la acción por defecto'], ['stopPropagation', 'Detiene la propagación']
  ]
};
const JS_MEMBER_WORDS = [
  ['querySelector', 'Busca un elemento'], ['querySelectorAll', 'Busca elementos'],
  ['getElementById', 'Busca por id'], ['createElement', 'Crea elemento'],
  ['appendChild', 'Añade hijo'], ['append', 'Añade al final'], ['prepend', 'Añade al principio'],
  ['remove', 'Elimina'], ['addEventListener', 'Escucha un evento'],
  ['removeEventListener', 'Deja de escuchar'], ['setAttribute', 'Define atributo'],
  ['getAttribute', 'Lee atributo'], ['classList', 'Clases del elemento'],
  ['textContent', 'Texto'], ['innerHTML', 'HTML interno'], ['value', 'Valor'],
  ['style', 'Estilos'], ['dataset', 'Datos'], ['focus', 'Enfoca'], ['blur', 'Quita el foco'],
  ['click', 'Pulsa'], ['closest', 'Ancestro más cercano'], ['matches', 'Coincide con selector'],
  ['forEach', 'Recorre'], ['map', 'Transforma'], ['filter', 'Filtra'], ['find', 'Busca'],
  ['includes', 'Comprueba si contiene'], ['push', 'Añade al final'], ['pop', 'Quita el último'],
  ['slice', 'Copia una parte'], ['splice', 'Modifica una parte'], ['join', 'Une en texto'],
  ['split', 'Divide en partes'], ['trim', 'Quita espacios'], ['length', 'Longitud'],
  ['preventDefault', 'Evita la acción por defecto'], ['stopPropagation', 'Detiene la propagación']
];

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

function uid() {
  if (window.crypto && typeof crypto.randomUUID === 'function') return `e${crypto.randomUUID().slice(0, 12)}`;
  return `e${Date.now().toString(36)}${Math.floor(Math.random() * 1e5).toString(36)}`;
}

function makeElement(type) {
  const defaults = {
    h1: 'Título principal', h2: 'Subtítulo', h3: 'Apartado',
    lead: 'Una introducción breve.',
    p: 'Escribe aquí un párrafo. Puedes editarlo directamente en el lienzo.',
    quote: 'Una cita breve.', list: 'Primer elemento\nSegundo elemento\nTercer elemento',
    ordered: 'Primer paso\nSegundo paso\nTercer paso',
    code: 'const saludo = "hola";\nconsole.log(saludo);',
    notice: 'Aviso: añade aquí un texto destacado.',
    table: 'Columna A | Columna B\nUno | Dos\nTres | Cuatro',
    button: 'Continuar', link: 'Más información'
  };
  const el = { id: uid(), type, text: defaults[type] || '', props: {}, children: [] };
  if (type === 'button' || type === 'link') el.props.href = '';
  if (type === 'image') { el.props.src = ''; el.props.alt = ''; el.props.caption = ''; el.props.width = ''; }
  if (type === 'video') el.props.src = '';
  if (type === 'input') {
    el.props.label = 'Etiqueta'; el.props.name = ''; el.props.placeholder = '';
    el.props.inputType = 'text'; el.props.required = false;
  }
  if (type === 'textarea') {
    el.props.label = 'Mensaje'; el.props.name = ''; el.props.placeholder = ''; el.props.required = false;
  }
  if (type === 'select') {
    el.props.label = 'Elige una opción'; el.props.name = '';
    el.props.options = 'Opción 1\nOpción 2'; el.props.required = false;
  }
  if (type === 'checkbox') { el.props.label = 'Aceptar'; el.props.name = ''; el.props.required = false; }
  if (type === 'spacer') el.props.height = '24px';
  if (type === 'html') el.props.code = '<!-- Tu HTML aquí -->';
  return el;
}

function freshState() {
  return {
    mode: 'visual',
    config: {
      id: 'mi-capsula', type: 'capsule', version: '1.0.0', name: 'Mi cápsula',
      cloves: DEFAULT_CLOVES.slice(), permissions: [], entry: 'index.html', hooks: {}
    },
    css: '', js: '', peelCss: '', elements: [], selectedId: null,
    code: { html: '', css: '', js: '' }
  };
}

let state = freshState();
let previewTimer = null;
let saveTimer = null;
const undoStack = [];
const redoStack = [];
let codeDoc = 'html';

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const canvas = () => $('canvas');

function setStatus(text, isError = false) {
  const node = $('status');
  node.textContent = text;
  node.classList.toggle('error', Boolean(isError));
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeHref(value) {
  const href = String(value || '');
  return /^\s*javascript:/i.test(href) ? '#' : href;
}

function safeSrc(value) {
  const src = String(value || '');
  return /^\s*javascript:/i.test(src) ? '' : src;
}

function styleAttr(p, extra) {
  const rules = [];
  if (p.align) rules.push(`text-align:${p.align}`);
  if (p.color) rules.push(`color:${p.color}`);
  if (p.bg) rules.push(`background:${p.bg}`);
  if (p.pad) rules.push(`padding:${p.pad}`);
  if (p.width) rules.push(`width:${p.width}`);
  if (p.style) rules.push(String(p.style).replace(/;+\s*$/, ''));
  for (const rule of extra || []) if (rule) rules.push(rule);
  return rules.length ? ` style="${esc(rules.join(';'))}"` : '';
}

function extraAttrs(p, extraStyle) {
  return `${p.id ? ` id="${esc(p.id)}"` : ''}${styleAttr(p, extraStyle)}`;
}

function classAttr(base, p) {
  const value = [base, p && p.class].filter(Boolean).join(' ');
  return value ? ` class="${esc(value)}"` : '';
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    if (!$('preview-wrap').classList.contains('hidden')) $('preview').srcdoc = buildPreviewDocument();
  }, 120);
}

function scheduleSave() {
  $('save-state').textContent = 'Guardando…';
  $('save-state').className = 'save-state';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()));
      $('save-state').textContent = 'Guardado local';
      $('save-state').className = 'save-state saved';
    } catch {
      $('save-state').textContent = 'Sin guardar';
      $('save-state').className = 'save-state';
    }
  }, 450);
}

// ---------------------------------------------------------------------------
// Historial (instantáneas completas del proyecto)
// ---------------------------------------------------------------------------

function snapshot() {
  return JSON.stringify({
    mode: state.mode, config: state.config, css: state.css, js: state.js,
    peelCss: state.peelCss, elements: state.elements,
    selectedId: state.selectedId, code: state.code
  });
}

function pushHistory() {
  undoStack.push(snapshot());
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0;
  updateHistoryButtons();
}

function restoreSnapshot(json) {
  const data = JSON.parse(json);
  state.mode = data.mode || 'visual';
  state.config = data.config;
  state.css = data.css || '';
  state.js = data.js || '';
  state.peelCss = data.peelCss || '';
  state.elements = data.elements || [];
  state.selectedId = data.selectedId || null;
  state.code = data.code || { html: '', css: '', js: '' };
  clearSelectionIfGone();
  renderAll();
  setStatus('Acción deshecha.');
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  restoreSnapshot(undoStack.pop());
  updateHistoryButtons();
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  restoreSnapshot(redoStack.pop());
  updateHistoryButtons();
}

function updateHistoryButtons() {
  $('btn-undo').disabled = !undoStack.length;
  $('btn-redo').disabled = !redoStack.length;
}

// ---------------------------------------------------------------------------
// Generación de HTML
// ---------------------------------------------------------------------------

function lines(text) {
  return String(text || '').split('\n').filter((line) => line.trim());
}

function listHtml(el, tag) {
  const items = lines(el.text).map((line) => `<li>${esc(line)}</li>`).join('');
  return `<${tag}${extraAttrs(el.props)}${classAttr('', el.props)}>${items}</${tag}>`;
}

function tableHtml(el) {
  const rows = lines(el.text).map((line) => line.split('|').map((cell) => cell.trim()));
  const head = rows.length ? `<thead><tr>${rows[0].map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>` : '';
  const body = rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
  return `<table${extraAttrs(el.props)}${classAttr('', el.props)}>${head}<tbody>${body}</tbody></table>`;
}

function childrenHtml(el, canvasMode) {
  return (el.children || []).map((child) => toHtml(child, canvasMode)).join('\n');
}

function toHtml(el, canvasMode) {
  const p = el.props || {};
  const text = esc(el.text);
  const ca = (base) => classAttr(base, p);
  const a = (extra) => extraAttrs(p, extra);
  const zone = canvasMode
    ? `<div class="dropzone" data-container="${esc(el.id)}"></div>`
    : childrenHtml(el, canvasMode);

  switch (el.type) {
    case 'h1': case 'h2': case 'h3':
      return `<${el.type}${ca('')}${a()}>${text}</${el.type}>`;
    case 'lead':
      return `<p${ca('lead')}${a()}>${text}</p>`;
    case 'p':
      return `<p${ca('')}${a()}>${text}</p>`;
    case 'quote':
      return `<blockquote${ca('')}${a()}>${text}</blockquote>`;
    case 'list':
      return listHtml(el, 'ul');
    case 'ordered':
      return listHtml(el, 'ol');
    case 'code':
      return `<pre${ca('')}${a()}><code>${text}</code></pre>`;
    case 'notice':
      return `<aside${ca('notice')}${a()}>${text}</aside>`;
    case 'table':
      return tableHtml(el);
    case 'button': {
      const href = safeHref(p.href);
      if (href) {
        const target = /^https?:/i.test(href) && p.target === '_blank'
          ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a${ca('btn')}${a()} href="${esc(href)}"${target}>${text}</a>`;
      }
      return `<button${ca('')}${a()} type="button">${text}</button>`;
    }
    case 'link': {
      const target = p.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a${ca('')}${a()} href="${esc(safeHref(p.href || '#'))}"${target}>${text}</a>`;
    }
    case 'image': {
      const src = safeSrc(p.src);
      if (!src) return '<p class="placeholder">[ imagen sin fuente: edita la propiedad «Fuente» ]</p>';
      const width = p.width ? ` width="${esc(p.width)}"` : '';
      if (p.caption) {
        return `<figure${ca('')}${a()}><img src="${esc(src)}" alt="${esc(p.alt || '')}"${width} loading="lazy"><figcaption>${esc(p.caption)}</figcaption></figure>`;
      }
      return `<img${ca('')}${a()} src="${esc(src)}" alt="${esc(p.alt || '')}"${width} loading="lazy">`;
    }
    case 'video': {
      const src = safeSrc(p.src);
      if (!src) return '<p class="placeholder">[ vídeo sin fuente: edita la propiedad «Fuente» ]</p>';
      return `<video${ca('')}${a()} src="${esc(src)}" controls preload="metadata"></video>`;
    }
    case 'input': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      const req = p.required ? ' required' : '';
      return `<div class="field"><label>${label}<input${ca('')}${a()} type="${esc(p.inputType || 'text')}" name="${esc(p.name || '')}" placeholder="${esc(p.placeholder || '')}"${req}></label></div>`;
    }
    case 'textarea': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      const req = p.required ? ' required' : '';
      return `<div class="field"><label>${label}<textarea${ca('')}${a()} name="${esc(p.name || '')}" placeholder="${esc(p.placeholder || '')}"${req}></textarea></label></div>`;
    }
    case 'select': {
      const label = p.label ? `<span>${esc(p.label)}</span>` : '';
      const req = p.required ? ' required' : '';
      const options = lines(p.options).map((line) => `<option value="${esc(line)}">${esc(line)}</option>`).join('');
      return `<div class="field"><label>${label}<select${ca('')}${a()} name="${esc(p.name || '')}"${req}>${options}</select></label></div>`;
    }
    case 'checkbox': {
      const req = p.required ? ' required' : '';
      return `<label${ca('check')}${a()}><input type="checkbox" name="${esc(p.name || '')}"${req}> ${esc(p.label || '')}</label>`;
    }
    case 'form':
      return `<form${ca('')}${a()}>${zone}</form>`;
    case 'section':
      return `<section${ca('section')}${a()}>${zone}</section>`;
    case 'columns2':
      return `<div${ca('grid grid-2')}${a()}>${zone}</div>`;
    case 'columns3':
      return `<div${ca('grid grid-3')}${a()}>${zone}</div>`;
    case 'card':
      return `<article${ca('card')}${a()}>${zone}</article>`;
    case 'divider':
      return `<hr${ca('')}${a()}>`;
    case 'spacer':
      return `<div${ca('spacer')}${a([`height:${p.height || '24px'}`])}></div>`;
    case 'html':
      return canvasMode
        ? `<div class="raw-html" title="HTML libre">${esc(String(p.code || ''))}</div>`
        : String(p.code || '');
    default:
      return '';
  }
}

function modelToHtml(elements) {
  return elements.map((el) => toHtml(el, false)).join('\n');
}

function bodyMarkup() {
  return state.mode === 'code' ? String(state.code.html || '') : modelToHtml(state.elements);
}

function buildDocument() {
  const c = state.config;
  const css = String(state.css || '').replace(/<\/style/gi, '<\\/style');
  const js = String(state.js || '').replace(/<\/script/gi, '<\\/script');
  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${esc(c.name || 'Página .clove')}</title>`,
    '  <style>',
    BASE_CSS,
    '',
    '  /* --- CSS del autor --- */',
    css,
    '  </style>',
    '</head>',
    '<body>',
    '  <main class="clove-page">',
    bodyMarkup(),
    '  </main>',
    '  <script>',
    js,
    '  </script>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

function buildPreviewDocument() {
  const c = state.config;
  const css = String(state.css || '').replace(/<\/style/gi, '<\\/style');
  const js = String(state.js || '').replace(/<\/script/gi, '<\\/script');
  const body = bodyMarkup();

  // En modo código la vista previa debe reflejar el HTML/CSS/JS del usuario tal cual,
  // sin inyectar el CSS base ni el contenedor del creador.
  if (state.mode === 'code') {
    return [
      '<!doctype html>',
      '<html lang="es">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1">',
      `  <title>${esc(c.name || 'Página .clove')}</title>`,
      '  <style>',
      css,
      '  </style>',
      '</head>',
      '<body>',
      body,
      '  <script>',
      js,
      '  </script>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  return buildDocument();
}

// ---------------------------------------------------------------------------
// HTML → modelo (para convertir el modo código en bloques)
// ---------------------------------------------------------------------------

function readCommon(el, node, ignoreClasses) {
  const p = el.props;
  if (node.id) p.id = node.id;
  const classes = String(node.className || '').split(/\s+/)
    .filter((name) => name && !(ignoreClasses || []).includes(name));
  if (classes.length) p.class = classes.join(' ');
  const style = node.getAttribute('style');
  if (style) p.style = style;
  return el;
}

function textOrRaw(node, type, ignoreClasses) {
  if (!node.children.length) {
    const el = makeElement(type);
    el.text = node.textContent.trim();
    return readCommon(el, node, ignoreClasses);
  }
  const el = makeElement('html');
  el.props.code = node.outerHTML;
  return el;
}

function fieldElement(node) {
  const control = Array.from(node.children).find((child) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(child.tagName));
  if (!control) return null;
  const tag = control.tagName.toLowerCase();
  const label = Array.from(node.children).find((child) => child.tagName === 'SPAN');
  let el;
  if (tag === 'textarea') el = makeElement('textarea');
  else if (tag === 'select') el = makeElement('select');
  else if (String(control.type).toLowerCase() === 'checkbox') el = makeElement('checkbox');
  else el = makeElement('input');
  const fallback = String(node.textContent || '').replace(/\s+/g, ' ').trim();
  el.props.label = label ? label.textContent.trim() : (control.getAttribute('aria-label') || fallback);
  el.props.name = control.getAttribute('name') || '';
  el.props.placeholder = control.getAttribute('placeholder') || '';
  el.props.required = control.hasAttribute('required');
  if (tag === 'input') el.props.inputType = control.getAttribute('type') || 'text';
  if (tag === 'select') el.props.options = Array.from(control.querySelectorAll('option')).map((o) => o.textContent.trim()).join('\n');
  const wrap = node.classList && node.classList.contains('field') ? node : null;
  readCommon(el, wrap || control, ['field', 'check']);
  return el;
}

function nodeToElement(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent.trim();
    if (!text) return null;
    const el = makeElement('p');
    el.text = text;
    return el;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const tag = node.tagName.toLowerCase();
  const classes = String(node.className || '').split(/\s+/);
  const has = (name) => classes.includes(name);

  if (['script', 'style', 'head'].includes(tag)) return null;
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') return textOrRaw(node, tag);
  if (tag === 'p') return textOrRaw(node, has('lead') ? 'lead' : 'p', has('lead') ? ['lead'] : []);
  if (tag === 'blockquote') return textOrRaw(node, 'quote');
  if (tag === 'aside') return has('notice') ? textOrRaw(node, 'notice', ['notice']) : rawElement(node);
  if (tag === 'pre') {
    const el = makeElement('code');
    el.text = node.textContent.trim();
    return readCommon(el, node);
  }
  if (tag === 'ul' || tag === 'ol') {
    const items = Array.from(node.querySelectorAll(':scope > li'));
    if (items.some((li) => li.children.length)) return rawElement(node);
    const el = makeElement(tag === 'ul' ? 'list' : 'ordered');
    el.text = items.map((li) => li.textContent.trim()).join('\n');
    return readCommon(el, node);
  }
  if (tag === 'hr') return readCommon(makeElement('divider'), node);
  if (tag === 'table') {
    const el = makeElement('table');
    el.text = Array.from(node.querySelectorAll('tr'))
      .map((tr) => Array.from(tr.querySelectorAll('th, td')).map((cell) => cell.textContent.trim()).join(' | '))
      .filter((line) => line.trim()).join('\n');
    return readCommon(el, node);
  }
  if (tag === 'a') {
    if (has('btn')) {
      const el = textOrRaw(node, 'button', ['btn']);
      el.props.href = node.getAttribute('href') || '';
      el.props.target = node.getAttribute('target') || '';
      return el;
    }
    const el = textOrRaw(node, 'link');
    el.props.href = node.getAttribute('href') || '';
    el.props.target = node.getAttribute('target') || '';
    return el;
  }
  if (tag === 'button') return textOrRaw(node, 'button');
  if (tag === 'img') {
    const el = makeElement('image');
    el.props.src = node.getAttribute('src') || '';
    el.props.alt = node.getAttribute('alt') || '';
    el.props.width = node.getAttribute('width') || '';
    return readCommon(el, node);
  }
  if (tag === 'figure') {
    const img = node.querySelector('img');
    const caption = node.querySelector('figcaption');
    if (!img) return rawElement(node);
    const el = makeElement('image');
    el.props.src = img.getAttribute('src') || '';
    el.props.alt = img.getAttribute('alt') || '';
    el.props.width = img.getAttribute('width') || '';
    el.props.caption = caption ? caption.textContent.trim() : '';
    return readCommon(el, node);
  }
  if (tag === 'video') {
    const el = makeElement('video');
    el.props.src = node.getAttribute('src') || (node.querySelector('source')?.getAttribute('src') || '');
    return readCommon(el, node);
  }
  if (tag === 'form' || tag === 'section') {
    const el = makeElement(tag);
    el.children = nodesToElements(node);
    return readCommon(el, node, tag === 'section' ? ['section'] : []);
  }
  if (tag === 'article' || tag === 'div') {
    if (has('field')) {
      const control = fieldElement(node);
      if (control) return control;
    }
    if (tag === 'article' && has('card')) {
      const el = makeElement('card');
      el.children = nodesToElements(node);
      return readCommon(el, node, ['card']);
    }
    if (has('card')) {
      const el = makeElement('card');
      el.children = nodesToElements(node);
      return readCommon(el, node, ['card']);
    }
    if (has('grid') || has('grid-2') || has('grid-3')) {
      const el = makeElement(has('grid-3') ? 'columns3' : 'columns2');
      el.children = nodesToElements(node);
      return readCommon(el, node, ['grid', 'grid-2', 'grid-3']);
    }
    if (node.children.length) {
      const el = makeElement('section');
      el.children = nodesToElements(node);
      return readCommon(el, node);
    }
    return rawElement(node);
  }
  if (tag === 'label' && has('check') && node.querySelector('input[type="checkbox"]')) {
    return fieldElement(node) || rawElement(node);
  }
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const wrapper = document.createElement('div');
    wrapper.className = 'field';
    wrapper.appendChild(node.cloneNode(true));
    return fieldElement(wrapper) || rawElement(node);
  }
  return rawElement(node);
}

function rawElement(node) {
  const el = makeElement('html');
  el.props.code = node.outerHTML;
  return el;
}

function nodesToElements(parent) {
  const result = [];
  for (const child of Array.from(parent.childNodes)) {
    const el = nodeToElement(child);
    if (el) result.push(el);
  }
  return result;
}

function reId(el) {
  el.id = uid();
  for (const child of el.children || []) reId(child);
  return el;
}

function parseCodeIntoModel() {
  const source = String(state.code.html || '');
  try {
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const isDocument = /<!doctype[\s>]/i.test(source) || /<html[\s>]/i.test(source);
    if (isDocument) {
      const styles = $$('style', doc).map((node) => node.textContent).join('\n').trim();
      const scripts = $$('script', doc).map((node) => node.textContent).join('\n').trim();
      if (styles) { state.css = styles; state.code.css = styles; }
      if (scripts) { state.js = scripts; state.code.js = scripts; }
      state.code.html = doc.body ? doc.body.innerHTML : source;
    }
    const elements = nodesToElements(doc.body).map((el) => reId(el));
    if (!elements.length && source.trim() && /<[a-z][\s>]/i.test(source)) {
      setStatus('No se pudo convertir el HTML a bloques; revisa la sintaxis.', true);
      return false;
    }
    state.elements = elements;
    state.selectedId = null;
    return true;
  } catch (error) {
    setStatus(`No se pudo convertir el HTML: ${error.message}`, true);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Árbol de elementos y selección
// ---------------------------------------------------------------------------

function findEl(id, arr = state.elements, parent = null) {
  if (!id) return null;
  for (let i = 0; i < arr.length; i += 1) {
    const el = arr[i];
    if (el.id === id) return { el, arr, index: i, parent };
    if (el.children) {
      const found = findEl(id, el.children, el);
      if (found) return found;
    }
  }
  return null;
}

function containsId(root, id) {
  if (root.id === id) return true;
  return (root.children || []).some((child) => containsId(child, id));
}

function clearSelectionIfGone() {
  if (state.selectedId && !findEl(state.selectedId)) state.selectedId = null;
}

function selectEl(id) {
  state.selectedId = id;
  for (const node of $$('.el-wrap.selected', canvas())) node.classList.remove('selected');
  const node = canvas().querySelector(`.el-wrap[data-id="${id}"]`);
  if (node) node.classList.add('selected');
  renderProps();
}

function openProps() {
  if (!findEl(state.selectedId)) {
    setStatus('Selecciona una pieza del lienzo para editar sus propiedades.', true);
    return;
  }
  hideAutocomplete();
  renderProps();
  $('props').classList.remove('hidden');
}

function closeProps() {
  $('props').classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Lienzo visual
// ---------------------------------------------------------------------------

function toolButton(icon, title, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = icon;
  button.title = title;
  button.dataset.act = action;
  return button;
}

function buildElDom(el) {
  const holder = document.createElement('div');
  holder.innerHTML = toHtml(el, true);
  const node = holder.firstElementChild;
  if (!node) return holder;

  if (EDITABLE_INLINE.has(el.type)) {
    node.contentEditable = 'true';
    node.spellcheck = false;
    node.addEventListener('input', () => {
      el.text = node.innerText.replace(/\n$/, '');
      schedulePreview();
      scheduleSave();
    });
  }

  if (CONTAINERS.has(el.type)) {
    const zone = node.querySelector('.dropzone');
    if (zone) for (const child of el.children || []) zone.appendChild(buildWrap(child));
  }
  return node;
}

function buildWrap(el) {
  const wrap = document.createElement('div');
  wrap.className = `el-wrap${state.selectedId === el.id ? ' selected' : ''}`;
  wrap.dataset.id = el.id;

  const tools = document.createElement('div');
  tools.className = 'el-tools';
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'handle';
  handle.textContent = '⠿';
  handle.title = 'Arrastrar para reordenar';
  handle.draggable = true;
  tools.append(
    handle,
    toolButton('⚙', 'Propiedades de la pieza', 'props'),
    toolButton('↑', 'Subir (Alt+↑)', 'up'),
    toolButton('↓', 'Bajar (Alt+↓)', 'down'),
    toolButton('⧉', 'Duplicar (Ctrl+D)', 'dup'),
    toolButton('×', 'Eliminar (Supr)', 'del')
  );

  const body = document.createElement('div');
  body.className = 'el-body';
  body.appendChild(buildElDom(el));

  wrap.append(tools, body);
  wrap.addEventListener('click', (event) => {
    if (event.target.closest('.el-tools')) return;
    selectEl(el.id);
  });
  wrap.addEventListener('dblclick', (event) => {
    if (event.target.closest('.el-tools') || event.target.isContentEditable) return;
    selectEl(el.id);
    openProps();
  });
  return wrap;
}

function renderCanvas() {
  const root = canvas();
  root.replaceChildren();
  for (const el of state.elements) root.appendChild(buildWrap(el));
  root.classList.toggle('empty', state.elements.length === 0);
  updateCounts();
  schedulePreview();
}

function updateCounts() {
  let count = 0;
  const walk = (arr) => arr.forEach((el) => { count += 1; walk(el.children || []); });
  walk(state.elements);
  $('counts').textContent = `${count} pieza${count === 1 ? '' : 's'}`;
}

function addElement(type, arr = state.elements, index = arr.length) {
  const el = makeElement(type);
  if (!el.type) return null;
  pushHistory();
  arr.splice(index, 0, el);
  state.selectedId = el.id;
  renderCanvas();
  renderProps();
  scheduleSave();
  setStatus(`${LABELS[type] || type} añadida.`);
  return el;
}

function moveSelected(direction) {
  const found = findEl(state.selectedId);
  if (!found) return;
  const target = found.index + direction;
  if (target < 0 || target >= found.arr.length) return;
  pushHistory();
  found.arr.splice(found.index, 1);
  found.arr.splice(target, 0, found.el);
  renderCanvas();
  scheduleSave();
  setStatus('Pieza reordenada.');
}

function duplicateSelected() {
  const found = findEl(state.selectedId);
  if (!found) return;
  pushHistory();
  const copy = reId(JSON.parse(JSON.stringify(found.el)));
  found.arr.splice(found.index + 1, 0, copy);
  state.selectedId = copy.id;
  renderCanvas();
  renderProps();
  scheduleSave();
  setStatus('Pieza duplicada.');
}

function deleteSelected() {
  const found = findEl(state.selectedId);
  if (!found) return;
  pushHistory();
  found.arr.splice(found.index, 1);
  clearSelectionIfGone();
  renderCanvas();
  renderProps();
  scheduleSave();
  setStatus('Pieza eliminada.');
}

// ---------------------------------------------------------------------------
// Arrastrar y soltar
// ---------------------------------------------------------------------------

function dropTarget(event) {
  const zone = event.target.closest ? event.target.closest('.dropzone') : null;
  if (zone && canvas().contains(zone)) {
    const found = findEl(zone.dataset.container);
    if (found) return { arr: found.el.children, zone, container: found.el };
  }

  let wrap = event.target.closest ? event.target.closest('.el-wrap') : null;
  while (wrap) {
    const found = findEl(wrap.dataset.id);
    if (found && CONTAINERS.has(found.el.type)) {
      const inner = wrap.querySelector('.dropzone');
      if (inner) return { arr: found.el.children, zone: inner, container: found.el };
    }
    wrap = wrap.parentElement ? wrap.parentElement.closest('.el-wrap') : null;
  }
  return { arr: state.elements, zone: canvas(), container: null };
}

function indexAt(zone, x, y) {
  const wraps = Array.from(zone.children).filter((node) => node.classList && node.classList.contains('el-wrap'));
  const horizontal = zone.classList && zone.classList.contains('grid');
  for (let i = 0; i < wraps.length; i += 1) {
    const rect = wraps[i].getBoundingClientRect();
    const before = horizontal ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
    if (before) return i;
  }
  return wraps.length;
}

function clearDropMarks() {
  for (const node of $$('.drop-marker')) node.remove();
  for (const node of $$('.drag-over')) node.classList.remove('drag-over');
}

function showDropMarker(zone, index) {
  clearDropMarks();
  const marker = document.createElement('div');
  marker.className = 'drop-marker';
  const wraps = Array.from(zone.children).filter((node) => node.classList.contains('el-wrap'));
  if (index < wraps.length) zone.insertBefore(marker, wraps[index]);
  else zone.appendChild(marker);
  zone.classList.add('drag-over');
}

function insertFile(file, arr, index) {
  if (!/^(image|video)\//.test(file.type)) {
    setStatus('Solo se pueden soltar imágenes o vídeos.', true);
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    setStatus('El archivo supera 10 MB; usa uno más pequeño.', true);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pushHistory();
    const el = makeElement(file.type.startsWith('image/') ? 'image' : 'video');
    el.props.src = String(reader.result);
    el.props.alt = file.name;
    arr.splice(index, 0, el);
    state.selectedId = el.id;
    renderCanvas();
    renderProps();
    scheduleSave();
    setStatus(`${file.name} incrustado.`);
  };
  reader.readAsDataURL(file);
}

function bindDragAndDrop() {
  canvas().addEventListener('dragstart', (event) => {
    const handle = event.target.closest('.handle');
    if (!handle) return;
    const wrap = handle.closest('.el-wrap');
    event.dataTransfer.setData('text/plain', `move:${wrap.dataset.id}`);
    event.dataTransfer.effectAllowed = 'move';
  });

  canvas().addEventListener('dragover', (event) => {
    if (!event.dataTransfer) return;
    const types = Array.from(event.dataTransfer.types || []);
    if (!types.includes('text/plain') && !types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = types.includes('Files') ? 'copy' : (types.includes('text/plain') ? 'move' : 'copy');
    const target = dropTarget(event);
    showDropMarker(target.zone, indexAt(target.zone, event.clientX, event.clientY));
  });

  canvas().addEventListener('dragleave', (event) => {
    if (!canvas().contains(event.relatedTarget)) clearDropMarks();
  });

  canvas().addEventListener('drop', (event) => {
    event.preventDefault();
    clearDropMarks();
    const target = dropTarget(event);
    const index = indexAt(target.zone, event.clientX, event.clientY);
    const files = event.dataTransfer.files;

    if (files && files.length) {
      insertFile(files[0], target.arr, index);
      return;
    }

    const data = event.dataTransfer.getData('text/plain');
    const separator = data.indexOf(':');
    const kind = data.slice(0, separator);
    const value = data.slice(separator + 1);

    if (kind === 'new') {
      const el = makeElement(value);
      if (!el.type) return;
      pushHistory();
      target.arr.splice(index, 0, el);
      state.selectedId = el.id;
    } else if (kind === 'move') {
      const found = findEl(value);
      if (!found) return;
      if (target.container && containsId(found.el, target.container.id)) {
        setStatus('Un contenedor no puede entrar en sí mismo.', true);
        renderCanvas();
        return;
      }
      pushHistory();
      found.arr.splice(found.index, 1);
      let destination = index;
      if (found.arr === target.arr && found.index < index) destination -= 1;
      target.arr.splice(Math.max(0, destination), 0, found.el);
      state.selectedId = value;
    } else {
      return;
    }
    renderCanvas();
    renderProps();
    scheduleSave();
    setStatus('Pieza colocada.');
  });

  canvas().addEventListener('click', (event) => {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    event.stopPropagation();
    const found = findEl(button.closest('.el-wrap').dataset.id);
    if (!found) return;
    state.selectedId = found.el.id;
    if (button.dataset.act === 'props') openProps();
    else if (button.dataset.act === 'up') moveSelected(-1);
    else if (button.dataset.act === 'down') moveSelected(1);
    else if (button.dataset.act === 'dup') duplicateSelected();
    else if (button.dataset.act === 'del') deleteSelected();
  });
}

// ---------------------------------------------------------------------------
// Panel de propiedades
// ---------------------------------------------------------------------------

function addField(box, label, kind, value, onChange, hint, options) {
  const wrap = document.createElement('label');
  const caption = document.createElement('span');
  caption.textContent = label;
  wrap.appendChild(caption);

  let input;
  if (kind === 'textarea') {
    input = document.createElement('textarea');
    input.rows = 3;
  } else if (kind === 'select') {
    input = document.createElement('select');
    for (const [key, text] of options || []) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = text;
      input.appendChild(option);
    }
  } else if (kind === 'checkbox') {
    input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(value);
    wrap.className = 'checkbox-row';
    wrap.insertBefore(input, caption);
    input.addEventListener('change', () => { pushHistory(); onChange(input.checked); scheduleSave(); });
    box.appendChild(wrap);
    if (hint) {
      const small = document.createElement('small');
      small.textContent = hint;
      box.appendChild(small);
    }
    return input;
  } else {
    input = document.createElement('input');
    input.type = kind;
  }

  input.value = value == null ? '' : value;
  input.spellcheck = false;
  input.addEventListener('focus', () => {
    if (!input.dataset.dirty) { input.dataset.dirty = '1'; pushHistory(); }
  }, { once: true });
  input.addEventListener('input', () => { onChange(input.value); scheduleSave(); });
  wrap.appendChild(input);

  if (hint) {
    const small = document.createElement('small');
    small.textContent = hint;
    wrap.appendChild(small);
  }
  box.appendChild(wrap);
  return input;
}

function addUploadField(box, el) {
  const wrap = document.createElement('div');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Subir archivo…';
  const file = document.createElement('input');
  file.type = 'file';
  file.className = 'hidden';
  file.accept = el.type === 'video' ? 'video/*,image/*' : 'image/*';
  const note = document.createElement('small');
  note.textContent = el.props.src
    ? (String(el.props.src).startsWith('data:') ? 'Archivo incrustado en el paquete.' : el.props.src)
    : 'Sin fuente. El archivo se incrusta como datos (no necesita permiso network).';

  button.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const chosen = file.files && file.files[0];
    if (!chosen) return;
    if (chosen.size > 10 * 1024 * 1024) {
      setStatus('El archivo supera 10 MB; usa uno más pequeño.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pushHistory();
      el.props.src = String(reader.result);
      renderCanvas();
      renderProps();
      scheduleSave();
      setStatus('Archivo incrustado.');
    };
    reader.readAsDataURL(chosen);
  });

  wrap.append(button, file, note);
  box.appendChild(wrap);
}

function renderProps() {
  const box = $('props-content');
  box.replaceChildren();
  const found = findEl(state.selectedId);
  if (!found) {
    const note = document.createElement('div');
    note.className = 'empty-note';
    note.textContent = state.mode === 'code'
      ? 'Estás en modo código. Cambia a «Bloques» para editar piezas individuales.'
      : 'Selecciona una pieza del lienzo para editar sus propiedades.';
    box.appendChild(note);
    return;
  }

  const el = found.el;
  const p = el.props || {};
  const heading = document.createElement('div');
  heading.className = 'prop-head';
  heading.append(document.createTextNode(LABELS[el.type] || el.type));
  const idNote = document.createElement('small');
  idNote.textContent = `#${found.index + 1}`;
  heading.appendChild(idNote);
  box.appendChild(heading);

  const changed = (key, value) => {
    p[key] = value;
    renderCanvas();
  };
  const textChanged = (value) => { el.text = value; renderCanvas(); };

  if (TEXT_TYPES.has(el.type)) addField(box, 'Texto', 'textarea', el.text, textChanged);

  switch (el.type) {
    case 'button':
      addField(box, 'Enlace (vacío = botón normal)', 'text', p.href, (v) => changed('href', v),
        'Puedes usar clove://id/ para enlaces internos.');
      addField(box, 'Abrir en pestaña nueva', 'checkbox', p.target === '_blank',
        (v) => changed('target', v ? '_blank' : ''));
      break;
    case 'link':
      addField(box, 'Destino', 'text', p.href, (v) => changed('href', v), 'Ej.: clove://manifiesto/ o https://…');
      addField(box, 'Abrir en pestaña nueva', 'checkbox', p.target === '_blank',
        (v) => changed('target', v ? '_blank' : ''));
      break;
    case 'image':
      addField(box, 'Fuente (URL o datos)', 'text', p.src, (v) => changed('src', v));
      addUploadField(box, el);
      addField(box, 'Texto alternativo', 'text', p.alt, (v) => changed('alt', v));
      addField(box, 'Pie de imagen', 'text', p.caption, (v) => changed('caption', v));
      addField(box, 'Ancho (px o %)', 'text', p.width, (v) => changed('width', v));
      break;
    case 'video':
      addField(box, 'Fuente (URL o datos)', 'text', p.src, (v) => changed('src', v));
      addUploadField(box, el);
      break;
    case 'input':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Marcador', 'text', p.placeholder, (v) => changed('placeholder', v));
      addField(box, 'Tipo', 'select', p.inputType || 'text', (v) => changed('inputType', v), null,
        [['text', 'text'], ['email', 'email'], ['password', 'password'], ['number', 'number'],
          ['search', 'search'], ['url', 'url'], ['date', 'date']]);
      addField(box, 'Obligatorio', 'checkbox', p.required, (v) => changed('required', v));
      break;
    case 'textarea':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Marcador', 'text', p.placeholder, (v) => changed('placeholder', v));
      addField(box, 'Obligatorio', 'checkbox', p.required, (v) => changed('required', v));
      break;
    case 'select':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Opciones (una por línea)', 'textarea', p.options, (v) => changed('options', v));
      addField(box, 'Obligatorio', 'checkbox', p.required, (v) => changed('required', v));
      break;
    case 'checkbox':
      addField(box, 'Etiqueta', 'text', p.label, (v) => changed('label', v));
      addField(box, 'Nombre', 'text', p.name, (v) => changed('name', v));
      addField(box, 'Obligatorio', 'checkbox', p.required, (v) => changed('required', v));
      break;
    case 'spacer':
      addField(box, 'Altura', 'text', p.height, (v) => changed('height', v), 'Ej.: 40px');
      break;
    case 'html':
      addField(box, 'HTML (se inserta tal cual)', 'textarea', p.code, (v) => changed('code', v));
      break;
    default:
      break;
  }

  const details = document.createElement('details');
  details.className = 'props-details';
  const summary = document.createElement('summary');
  summary.textContent = 'Ajustes avanzados (clase, id, estilo)';
  details.appendChild(summary);
  addField(details, 'Clase CSS', 'text', p.class, (v) => changed('class', v));
  addField(details, 'Id HTML', 'text', p.id, (v) => changed('id', v));
  addField(details, 'Estilo inline', 'text', p.style, (v) => changed('style', v), 'Ej.: border-radius:8px; margin:0');
  addField(details, 'Alineación', 'select', p.align || '', (v) => changed('align', v), null,
    [['', 'Por defecto'], ['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']]);
  addField(details, 'Color de texto', 'text', p.color, (v) => changed('color', v), 'Ej.: #245');
  addField(details, 'Color de fondo', 'text', p.bg, (v) => changed('bg', v), 'Ej.: #f6f5f1');
  box.appendChild(details);
}

// ---------------------------------------------------------------------------
// Configuración del paquete
// ---------------------------------------------------------------------------

function renderConfigChecks() {
  const perms = $('cfg-permissions');
  perms.replaceChildren();
  for (const permission of KNOWN_PERMISSIONS.filter((p) => p !== 'read:dom')) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = permission;
    input.checked = state.config.permissions.includes(permission);
    input.addEventListener('change', () => {
      pushHistory();
      state.config.permissions = Array.from(new Set([
        ...$$('input:checked', perms).map((node) => node.value),
        ...(state.config.permissions.includes('read:dom') ? ['read:dom'] : [])
      ]));
      syncConfig();
      updateConfigWarning();
      scheduleSave();
    });
    label.append(input, document.createTextNode(permission));
    perms.appendChild(label);
  }
}

function updateJsPermission() {
  const enabled = $('cfg-js').checked;
  const has = state.config.permissions.includes('read:dom');
  if (enabled && !has) {
    state.config.permissions.push('read:dom');
  } else if (!enabled && has) {
    state.config.permissions = state.config.permissions.filter((p) => p !== 'read:dom');
  }
  renderConfigChecks();
  updateConfigWarning();
  scheduleSave();
  setStatus(enabled ? 'JavaScript habilitado en Garlic (read:dom).' : 'JavaScript desactivado dentro de Garlic.');
}

function syncConfig() {
  $('project-name').value = state.config.name;
  $('cfg-id').value = state.config.id;
  $('cfg-version').value = state.config.version;
  $('cfg-type').value = state.config.type;
  $('cfg-js').checked = state.config.permissions.includes('read:dom');
  $('cfg-peelcss').value = state.peelCss || '';
  renderConfigChecks();
  updateConfigWarning();
}

function updateConfigWarning() {
  const warnings = [];
  if (state.js.trim() && !state.config.permissions.includes('read:dom')) {
    warnings.push('Hay código JS, pero Garlic no lo ejecutará sin el permiso read:dom.');
  }
  const markup = bodyMarkup();
  if (/<(?:img|video|source)\b[^>]*(?:src)=["']https?:/i.test(markup) && !state.config.permissions.includes('network')) {
    warnings.push('Hay fuentes externas: añade el permiso network si quieres cargarlas en la cápsula.');
  }
  const node = $('config-warning');
  node.textContent = warnings.join(' ');
  node.classList.toggle('hidden', !warnings.length);
}

// ---------------------------------------------------------------------------
// Modo código
// ---------------------------------------------------------------------------

function setCodeDoc(name) {
  codeDoc = name;
  for (const tab of $$('.code-tab')) tab.classList.toggle('active', tab.dataset.doc === name);
  for (const doc of $$('.code-doc')) doc.classList.toggle('hidden', doc.dataset.doc !== name);
  updateGutters();
  updateCodeInfo();
}

function updateGutter(textarea) {
  const gutter = textarea.parentElement.querySelector('.gutter');
  if (!gutter) return;
  const count = textarea.value.split('\n').length;
  gutter.textContent = Array.from({ length: count }, (_, i) => String(i + 1)).join('\n');
}

function updateGutters() {
  for (const textarea of $$('textarea.code-editor')) updateGutter(textarea);
}

function updateCodeInfo() {
  const names = { html: 'HTML', css: 'CSS', js: 'JS' };
  const textarea = $(`code-${codeDoc}`);
  const linesCount = textarea ? textarea.value.split('\n').length : 0;
  $('code-info').textContent = `${names[codeDoc]} · ${linesCount} línea${linesCount === 1 ? '' : 's'}`;
}

// ---------------------------------------------------------------------------
// Autocompletado (palabras del documento + etiquetas, CSS y JS)
// ---------------------------------------------------------------------------

const ac = { editor: null, items: [], index: 0, start: 0 };
let acCanvas = null;

function acCandidate(label, insert, detail, kind, caretOffset) {
  return {
    label, insert, detail, kind,
    caretOffset: caretOffset == null ? insert.length : caretOffset
  };
}

function wordRangeBefore(value, caret) {
  const before = value.slice(0, caret);
  const match = before.match(/[A-Za-z0-9_$áéíóúüñÁÉÍÓÚÜÑ-]*$/);
  const token = match ? match[0] : '';
  return { token, start: caret - token.length, before };
}

function documentNames() {
  const html = String(state.code.html || '');
  const css = String(state.code.css || state.css || '');
  const classes = new Set();
  const ids = new Set();
  for (const match of html.matchAll(/\bclass\s*=\s*["']([^"']*)["']/gi)) {
    for (const name of match[1].split(/\s+/)) if (name) classes.add(name);
  }
  for (const match of html.matchAll(/\bid\s*=\s*["']([^"']*)["']/gi)) {
    if (match[1]) ids.add(match[1]);
  }
  for (const match of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.add(match[1]);
  for (const match of css.matchAll(/#(-?[_a-zA-Z][\w-]*)/g)) ids.add(match[1]);
  return { classes: Array.from(classes), ids: Array.from(ids) };
}

function documentCustomProperties() {
  const css = String(state.code.css || state.css || '');
  const names = new Set();
  for (const match of css.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) names.add(match[1]);
  return Array.from(names);
}

function documentWords(lang) {
  const sources = [];
  if (lang === 'html') {
    sources.push(state.code.html || '', state.code.css || '', state.code.js || '');
  } else if (lang === 'css') {
    sources.push(state.code.css || state.css || '', state.code.html || '');
  } else {
    sources.push(state.code.js || state.js || '', state.code.html || '');
  }
  const words = new Set();
  for (const source of sources) {
    const found = String(source).match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ_$][\wÁÉÍÓÚÜÑáéíóúüñ$-]{2,}/g) || [];
    for (const word of found) if (word.length <= 48) words.add(word);
  }
  return words;
}

function wordCandidates(token, lang, limit) {
  if (!token) return [];
  const lower = token.toLowerCase();
  return Array.from(documentWords(lang))
    .filter((word) => word.toLowerCase().startsWith(lower) && word !== token)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, limit || 6)
    .map((word) => acCandidate(word, word, 'palabra del documento', 'texto'));
}

function mergeCandidates(groups, token, limit) {
  const lower = token.toLowerCase();
  const seen = new Set();
  const out = [];
  for (const group of groups) {
    for (const candidate of group || []) {
      if (!candidate) continue;
      if (token && !candidate.label.toLowerCase().startsWith(lower)) continue;
      const key = candidate.insert.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(candidate);
      if (out.length >= (limit || 12)) return out;
    }
  }
  return out;
}

function htmlCompletions(editor, force) {
  const value = editor.value;
  const caret = editor.selectionStart;
  const { token, start, before } = wordRangeBefore(value, caret);
  const lastLt = before.lastIndexOf('<');
  const lastGt = before.lastIndexOf('>');
  const inTag = lastLt > lastGt;
  let candidates = [];

  if (inTag) {
    const fragment = before.slice(lastLt + 1);
    const quoted = before.match(/([A-Za-z_:][-A-Za-z0-9_:]*)\s*=\s*(["'])([^"']*)$/);
    if (quoted) {
      const attribute = quoted[1].toLowerCase();
      const names = documentNames();
      if (attribute === 'class') {
        candidates = names.classes.map((name) => acCandidate(name, name, 'clase del documento', 'clase'));
      } else if (attribute === 'id') {
        candidates = names.ids.map((name) => acCandidate(name, name, 'id del documento', 'id'));
      } else if (attribute === 'target') {
        candidates = ['_blank', '_self', '_parent', '_top']
          .map((name) => acCandidate(name, name, 'destino de apertura', 'valor'));
      } else if (attribute === 'rel') {
        candidates = ['noopener', 'noreferrer', 'nofollow', 'external']
          .map((name) => acCandidate(name, name, 'relación del enlace', 'valor'));
      } else if (attribute === 'type') {
        candidates = ['text', 'email', 'password', 'number', 'search', 'url', 'date', 'checkbox', 'radio', 'file', 'button', 'submit', 'hidden']
          .map((name) => acCandidate(name, name, 'tipo de campo', 'valor'));
      } else if (attribute === 'loading') {
        candidates = ['lazy', 'eager'].map((name) => acCandidate(name, name, 'modo de carga', 'valor'));
      } else if (attribute === 'method') {
        candidates = ['get', 'post'].map((name) => acCandidate(name, name, 'método del formulario', 'valor'));
      }
      candidates = candidates.concat(wordCandidates(token, 'html', 5));
    } else if (fragment.startsWith('/')) {
      candidates = HTML_TAGS.map(([tag, detail]) => acCandidate(tag, `${tag}>`, detail, 'etiqueta'));
    } else if (!/\s/.test(fragment)) {
      candidates = HTML_TAGS.map(([tag, detail]) => {
        const close = HTML_VOID_TAGS.has(tag) ? '' : `</${tag}>`;
        return acCandidate(tag, `${tag}>${close}`, detail, 'etiqueta', tag.length);
      });
    } else {
      candidates = HTML_ATTRIBUTES.map(([name, detail]) => {
        if (HTML_BOOLEAN_ATTRIBUTES.has(name)) return acCandidate(name, name, detail, 'atributo');
        return acCandidate(name, `${name}=""`, detail, 'atributo', name.length + 2);
      });
      candidates = candidates.concat(wordCandidates(token, 'html', 4));
    }
  } else {
    if (!force && token.length < 2) return { items: [], start };
    candidates = wordCandidates(token, 'html', 10);
  }

  return { items: mergeCandidates([candidates, wordCandidates(token, 'html', 5)], token, 12), start };
}

function cssCompletions(editor, force) {
  const value = editor.value;
  const caret = editor.selectionStart;
  const { token, start, before } = wordRangeBefore(value, caret);
  const after = value.slice(caret);
  const lastOpen = before.lastIndexOf('{');
  const lastClose = before.lastIndexOf('}');
  const inBlock = lastOpen > lastClose;
  const customProperties = documentCustomProperties();
  const functions = CSS_FUNCTIONS.map(([name, detail, insert, caretOffset]) => acCandidate(
    name, insert, detail, 'función', caretOffset
  ));
  let candidates = [];

  if (inBlock) {
    const declaration = before.slice(lastOpen + 1);
    const colon = declaration.lastIndexOf(':');
    const semicolon = declaration.lastIndexOf(';');
    const inValue = colon > semicolon;
    if (inValue) {
      const propertyMatch = declaration.slice(0, colon).match(/([-\w]+)\s*$/);
      const property = propertyMatch ? propertyMatch[1].toLowerCase() : '';
      const hasSemicolon = /^\s*;/.test(after);
      candidates = (CSS_VALUES[property] || []).map((valueText) => acCandidate(
        valueText,
        valueText + (hasSemicolon ? '' : ';'),
        `valor de ${property || 'propiedad'}`,
        'valor'
      ));
      candidates = candidates.concat(functions);
      candidates = candidates.concat(customProperties.map((name) => acCandidate(
        name, name, 'variable CSS del documento', 'variable'
      )));
      candidates = candidates.concat(['inherit', 'initial', 'unset', 'revert']
        .map((name) => acCandidate(name, name, 'valor global', 'valor')));
    } else {
      if (!force && !token) return { items: [], start };
      const hasColon = /^\s*:/.test(after);
      candidates = CSS_PROPERTIES.map(([name, detail]) => acCandidate(
        name,
        hasColon ? name : `${name}: `,
        detail,
        'propiedad'
      ));
      candidates = candidates.concat(customProperties.map((name) => acCandidate(
        name, hasColon ? name : `${name}: `, 'variable CSS del documento', 'variable'
      )));
    }
  } else {
    const names = documentNames();
    const beforeToken = before.slice(0, caret - token.length);
    const previous = beforeToken.slice(-1);
    if (!force && !token && previous !== '.' && previous !== '#' && previous !== '@' && previous !== ':') {
      return { items: [], start };
    }
    const atRules = CSS_AT_RULES.map(([name, detail, insert]) => acCandidate(
      name.replace(/^@/, ''),
      insert,
      detail,
      'at-rule'
    ));
    const pseudos = CSS_PSEUDO_CLASSES.map(([name, detail, insert, caretOffset]) => acCandidate(
      name, insert || name, detail, 'pseudo', caretOffset
    ));
    if (previous === '.') {
      candidates = names.classes.map((name) => acCandidate(name, name, 'clase del documento', 'clase'));
    } else if (previous === '#') {
      candidates = names.ids.map((name) => acCandidate(name, name, 'id del documento', 'id'));
    } else if (previous === '@') {
      candidates = atRules;
    } else if (previous === ':') {
      candidates = pseudos;
    } else {
      candidates = atRules
        .concat(names.classes.map((name) => acCandidate(name, name, 'clase del documento', 'clase')))
        .concat(names.ids.map((name) => acCandidate(name, name, 'id del documento', 'id')));
    }
  }

  return { items: mergeCandidates([candidates, wordCandidates(token, 'css', 5)], token, 16), start };
}

function jsCompletions(editor, force) {
  const value = editor.value;
  const caret = editor.selectionStart;
  const { token, start, before } = wordRangeBefore(value, caret);
  const access = before.match(/([A-Za-z_$][\w$]*)\s*\.\s*([A-Za-z_$][\w$]*)?$/);
  if (!force && !token && !access) return { items: [], start };
  const owner = access ? access[1] : '';
  const source = access ? (JS_MEMBERS[owner] || JS_MEMBER_WORDS) : JS_WORDS;
  const candidates = source.map(([name, detail]) => acCandidate(
    name,
    name,
    detail,
    access ? (JS_MEMBERS[owner] ? `API de ${owner}` : 'propiedad') : 'JS'
  ));
  return { items: mergeCandidates([candidates, wordCandidates(token, 'js', 5)], token, 16), start };
}

function getCompletions(editor, lang, force) {
  if (editor.selectionStart !== editor.selectionEnd) return null;
  const result = lang === 'html'
    ? htmlCompletions(editor, force)
    : (lang === 'css' ? cssCompletions(editor, force) : jsCompletions(editor, force));
  if (!result || !result.items.length) return null;
  return result;
}

function hideAutocomplete() {
  ac.editor = null;
  ac.items = [];
  ac.index = 0;
  $('autocomplete').classList.add('hidden');
}

function charWidthFor(style) {
  if (!acCanvas) acCanvas = document.createElement('canvas');
  const context = acCanvas.getContext('2d');
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const width = context.measureText('MMMMMMMMMM').width / 10;
  return width || 7;
}

function placeAutocomplete() {
  const editor = ac.editor;
  if (!editor) return;
  const popup = $('autocomplete');
  const rect = editor.getBoundingClientRect();
  const style = getComputedStyle(editor);
  const lineHeight = parseFloat(style.lineHeight) || 20;
  const charWidth = charWidthFor(style);
  const before = editor.value.slice(0, editor.selectionStart);
  const rows = before.split('\n');
  const line = rows.length - 1;
  const column = rows[line].replace(/\t/g, '  ').length;
  const left = rect.left + (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0)
    + column * charWidth - editor.scrollLeft;
  let top = rect.top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0)
    + (line + 1) * lineHeight - editor.scrollTop;
  const maxLeft = Math.max(8, window.innerWidth - popup.offsetWidth - 8);
  popup.style.left = `${Math.min(Math.max(8, left), maxLeft)}px`;
  if (top + popup.offsetHeight > window.innerHeight - 8) {
    top = rect.top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0)
      + line * lineHeight - editor.scrollTop - popup.offsetHeight - 4;
  }
  popup.style.top = `${Math.max(8, top)}px`;
}

function renderAutocomplete() {
  const list = $('autocomplete-list');
  list.replaceChildren();
  ac.items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = `autocomplete-item${index === ac.index ? ' active' : ''}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(index === ac.index));
    const kind = document.createElement('span');
    kind.className = 'autocomplete-kind';
    kind.textContent = item.kind || 'texto';
    const label = document.createElement('span');
    label.className = 'autocomplete-label';
    label.textContent = item.label;
    const detail = document.createElement('span');
    detail.className = 'autocomplete-detail';
    detail.textContent = item.detail || '';
    row.append(kind, label, detail);
    row.addEventListener('mouseenter', () => {
      ac.index = index;
      for (const node of $$('.autocomplete-item', list)) node.classList.remove('active');
      row.classList.add('active');
    });
    row.addEventListener('mousedown', (event) => {
      event.preventDefault();
      acceptAutocomplete(index);
    });
    list.appendChild(row);
  });
  const active = list.querySelector('.autocomplete-item.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

function showAutocomplete(editor, result) {
  ac.editor = editor;
  ac.items = result.items;
  ac.index = 0;
  ac.start = result.start;
  renderAutocomplete();
  $('autocomplete').classList.remove('hidden');
  placeAutocomplete();
}

function updateAutocomplete(editor, lang, force) {
  if (state.mode !== 'code') { hideAutocomplete(); return; }
  const result = getCompletions(editor, lang, Boolean(force));
  if (!result) { hideAutocomplete(); return; }
  showAutocomplete(editor, result);
}

function moveAutocomplete(delta) {
  if (!ac.items.length) return;
  ac.index = (ac.index + delta + ac.items.length) % ac.items.length;
  renderAutocomplete();
  placeAutocomplete();
}

function acceptAutocomplete(index) {
  const editor = ac.editor;
  if (!editor) return false;
  const item = ac.items[typeof index === 'number' ? index : ac.index];
  if (!item) return false;
  const caret = editor.selectionStart;
  const start = ac.start;
  editor.value = editor.value.slice(0, start) + item.insert + editor.value.slice(caret);
  const nextCaret = start + item.caretOffset;
  editor.selectionStart = editor.selectionEnd = nextCaret;
  const lang = editor.dataset.lang || 'html';
  hideAutocomplete();
  onCodeInput(lang, editor.value);
  editor.focus();
  return true;
}

function handleAutocompleteKey(event, editor, lang) {
  const wantsSuggestions = (event.ctrlKey || event.metaKey) && event.code === 'Space';
  if (wantsSuggestions) {
    event.preventDefault();
    event.stopPropagation();
    updateAutocomplete(editor, lang, true);
    return;
  }
  if ($('autocomplete').classList.contains('hidden') || ac.editor !== editor) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    event.stopPropagation();
    moveAutocomplete(event.key === 'ArrowDown' ? 1 : -1);
    return;
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === 'Enter' || event.key === 'Tab')) {
    event.preventDefault();
    event.stopPropagation();
    acceptAutocomplete();
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    hideAutocomplete();
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) hideAutocomplete();
}

function bindAutocomplete(editor, lang) {
  editor.dataset.lang = lang;
  editor.addEventListener('input', () => updateAutocomplete(editor, lang));
  editor.addEventListener('keydown', (event) => handleAutocompleteKey(event, editor, lang), true);
  editor.addEventListener('click', hideAutocomplete);
  editor.addEventListener('scroll', hideAutocomplete);
  editor.addEventListener('blur', () => {
    setTimeout(() => { if (document.activeElement !== editor) hideAutocomplete(); }, 0);
  });
}

window.addEventListener('resize', hideAutocomplete);

function onCodeInput(name, value) {
  state.code[name] = value;
  if (name === 'css') state.css = value;
  else if (name === 'js') state.js = value;
  updateGutter($(`code-${name}`));
  updateCodeInfo();
  updateConfigWarning();
  schedulePreview();
  scheduleSave();
}

function formatHtml(source) {
  const spaced = String(source || '').replace(/>\s*</g, '>\n<');
  let depth = 0;
  const voidTags = /^(img|br|hr|input|meta|link|source|wbr)\b/i;
  return spaced.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (/^<\//.test(trimmed)) depth = Math.max(0, depth - 1);
    const output = '  '.repeat(depth) + trimmed;
    if (/^<[^/!?][^>]*>$/.test(trimmed) && !voidTags.test(trimmed)) depth += 1;
    return output;
  }).join('\n');
}

function setMode(mode, options = {}) {
  const { force = false, history = true } = options;
  if (mode === state.mode) {
    if (force) renderAll();
    return true;
  }

  if (history) pushHistory();
  if (mode === 'visual' && !parseCodeIntoModel()) {
    if (history) { undoStack.pop(); updateHistoryButtons(); }
    return false;
  }
  if (mode === 'code') {
    state.code.html = modelToHtml(state.elements);
    state.code.css = state.css;
    state.code.js = state.js;
    $('code-html').value = state.code.html;
    $('code-css').value = state.code.css;
    $('code-js').value = state.code.js;
  }
  state.mode = mode;
  renderAll();
  setStatus(mode === 'code' ? 'Modo código puro activado.' : 'Modo arrastrar y soltar activado.');
  return true;
}

function updateModeUI() {
  $('btn-mode-visual').classList.toggle('active', state.mode === 'visual');
  $('btn-mode-code').classList.toggle('active', state.mode === 'code');
  $('visual-pane').classList.toggle('hidden', state.mode !== 'visual');
  $('code-pane').classList.toggle('hidden', state.mode !== 'code');
  hideAutocomplete();
  $('mode-state').textContent = state.mode === 'code' ? 'Código' : 'Bloques';
}

// ---------------------------------------------------------------------------
// Proyecto: validación, exportación e importación
// ---------------------------------------------------------------------------

function validateProject() {
  const c = state.config;
  if (!ID_PATTERN.test(c.id || '')) return 'El id debe tener 2–64 caracteres: minúsculas, números y guiones.';
  if (!String(c.name || '').trim()) return 'El nombre del paquete no puede estar vacío.';
  if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(String(c.version || ''))) return 'La versión debe parecerse a 1.0.0.';
  if (!Array.isArray(c.cloves) || !c.cloves.length) c.cloves = DEFAULT_CLOVES.slice();
  for (const clove of c.cloves) {
    if (!CLOVE_ID_PATTERN.test(clove)) return `Diente inválido: ${clove} (usa minúsculas, números y guiones, 2–64 chars).`;
  }
  const unknown = (c.permissions || []).filter((p) => !KNOWN_PERMISSIONS.includes(p));
  if (unknown.length) return `Permiso desconocido: ${unknown.join(', ')}.`;
  return null;
}

function manifestObject() {
  const hooks = {};
  if (String(state.peelCss || '').trim()) hooks.peelCss = String(state.peelCss).trim();
  const c = state.config;
  return {
    id: c.id,
    type: c.type,
    version: String(c.version || '1.0.0'),
    name: String(c.name).trim(),
    cloves: c.cloves.slice(),
    permissions: Array.from(new Set(c.permissions || [])),
    entry: 'index.html',
    hooks,
    files: { 'index.html': buildDocument() }
  };
}

function serializeState() {
  return {
    format: 'garlic-creador', version: 1,
    config: state.config,
    files: { 'index.html': buildDocument() },
    css: state.css, js: state.js, peelCss: state.peelCss,
    elements: state.elements, code: state.code, mode: state.mode
  };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportProject() {
  const error = validateProject();
  if (error) { setStatus(error, true); return; }
  const project = serializeState();
  downloadBlob(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    `${project.config.id}.proyecto.json`);
  setStatus(`Proyecto descargado: ${project.config.id}.proyecto.json`);
}

function applyProject(data) {
  if (!data || data.format !== 'garlic-creador' || data.version !== 1) throw new Error('formato no reconocido');
  if (!data.config || !data.files || !data.files['index.html']) throw new Error('proyecto incompleto');
  const saved = data.config;
  state = freshState();
  state.config = {
    id: saved.id || 'mi-capsula',
    type: saved.type || 'capsule',
    version: saved.version || '1.0.0',
    name: saved.name || 'Mi cápsula',
    cloves: Array.isArray(saved.cloves)
      ? (saved.cloves.filter((c) => typeof c === 'string' && CLOVE_ID_PATTERN.test(c))
        .concat(DEFAULT_CLOVES).filter((c, i, arr) => arr.indexOf(c) === i))
      : DEFAULT_CLOVES.slice(),
    permissions: Array.isArray(saved.permissions) ? saved.permissions.filter((p) => KNOWN_PERMISSIONS.includes(p)) : [],
    entry: 'index.html',
    hooks: saved.hooks || {}
  };
  state.peelCss = (saved.hooks && saved.hooks.peelCss) || '';
  state.elements = Array.isArray(data.elements) ? data.elements : [];
  state.css = typeof data.css === 'string' ? data.css : '';
  state.js = typeof data.js === 'string' ? data.js : '';
  state.code = data.code && typeof data.code === 'object'
    ? { html: String(data.code.html || ''), css: String(data.code.css || ''), js: String(data.code.js || '') }
    : { html: modelToHtml(state.elements), css: state.css, js: state.js };
  state.mode = data.mode === 'code' ? 'code' : 'visual';
  state.selectedId = null;
  undoStack.length = 0;
  redoStack.length = 0;
  renderAll();
}

function loadProject(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const hadModel = Array.isArray(data.elements);
      applyProject(data);
      setStatus(hadModel ? 'Proyecto abierto.'
        : 'Proyecto abierto, pero sin modelo editable: se regeneró desde el HTML.', !hadModel);
    } catch (error) {
      setStatus(`No se pudo abrir el proyecto: ${error.message}`, true);
    }
  };
  reader.readAsText(file);
}

// ---------------------------------------------------------------------------
// Firma del .clove en el navegador
// ---------------------------------------------------------------------------

function pemToDer(pem) {
  const base64 = String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!base64) throw new Error('La clave PEM está vacía.');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function importEd25519(pem) {
  if (!window.crypto || !crypto.subtle) {
    throw new Error('Este navegador no ofrece WebCrypto; usa build-clove.js con Node.');
  }
  const der = pemToDer(pem);
  const attempts = [
    { name: 'Ed25519' },
    { name: 'EdDSA', namedCurve: 'Ed25519' }
  ];
  let lastError = null;
  for (const algorithm of attempts) {
    try {
      const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
      return { key, algorithm };
    } catch (error) { lastError = error; }
  }
  throw new Error(`No se pudo importar la clave Ed25519: ${lastError ? lastError.message : 'formato no válido'}`);
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(bytes) {
  return toHex(await crypto.subtle.digest('SHA-256', bytes));
}

async function buildClove(pem, remember) {
  const error = validateProject();
  if (error) { setStatus(error, true); return false; }

  const encoder = new TextEncoder();
  const manifest = manifestObject();
  const htmlBytes = encoder.encode(manifest.files['index.html']);
  manifest.files = { 'index.html': await sha256Hex(htmlBytes) };

  const { key, algorithm } = await importEd25519(pem);
  const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2));
  const signature = new Uint8Array(await crypto.subtle.sign(algorithm, key, manifestBytes));

  const zip = window.GarlicZip.writeZip([
    { name: 'manifest.json', data: manifestBytes },
    { name: 'signature.sig', data: signature },
    { name: 'index.html', data: htmlBytes }
  ]);

  downloadBlob(new Blob([zip], { type: 'application/zip' }), `${manifest.id}.clove`);
  if (remember) {
    try { localStorage.setItem(KEY_KEY, pem); } catch { /* almacenamiento no disponible */ }
  }
  setStatus(`Paquete ${manifest.id}.clove firmado y descargado.`);
  return true;
}

function showSignDialog() {
  const saved = (() => { try { return localStorage.getItem(KEY_KEY) || ''; } catch { return ''; } })();
  $('sign-use-saved').classList.toggle('hidden', !saved);
  $('sign-error').classList.add('hidden');
  $('sign').classList.remove('hidden');
  $('sign-key-file').value = '';
  delete $('sign-key-file').dataset.saved;
  $('sign-key-name').textContent = 'Ninguna clave seleccionada';
}

function readKeyFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la clave.'));
    reader.readAsText(file);
  });
}

// ---------------------------------------------------------------------------
// Enlaces de eventos
// ---------------------------------------------------------------------------

function toggleAddMenu(open) {
  const menu = $('add-menu');
  const button = $('btn-add');
  const show = typeof open === 'boolean' ? open : menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !show);
  button.setAttribute('aria-expanded', String(show));
  if (show) {
    $('add-menu-search').value = '';
    filterAddMenu('');
    setTimeout(() => $('add-menu-search').focus(), 0);
  }
}

function filterAddMenu(query) {
  const needle = String(query || '').trim().toLowerCase();
  for (const item of $$('#add-menu-list .add-menu-item')) {
    item.classList.toggle('hidden', Boolean(needle) && !item.textContent.toLowerCase().includes(needle));
  }
  for (const group of $$('#add-menu-list .add-menu-group')) {
    let sibling = group.nextElementSibling;
    let visible = false;
    while (sibling && !sibling.classList.contains('add-menu-group')) {
      if (!sibling.classList.contains('hidden')) { visible = true; break; }
      sibling = sibling.nextElementSibling;
    }
    group.classList.toggle('hidden', !visible);
  }
  const empty = $('add-menu-list').querySelector('.add-menu-empty');
  const hasVisible = $$('#add-menu-list .add-menu-item').some((item) => !item.classList.contains('hidden'));
  if (empty) empty.classList.toggle('hidden', hasVisible);
}

function buildAddMenu() {
  const list = $('add-menu-list');
  list.replaceChildren();
  for (const group of PALETTE) {
    const heading = document.createElement('div');
    heading.className = 'add-menu-group';
    heading.textContent = group.group;
    list.appendChild(heading);
    for (const [type, label] of group.items) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'add-menu-item';
      item.dataset.type = type;
      item.setAttribute('role', 'menuitem');
      item.textContent = label;
      list.appendChild(item);
    }
  }
  const empty = document.createElement('div');
  empty.className = 'add-menu-empty hidden';
  empty.textContent = 'No hay piezas que coincidan.';
  list.appendChild(empty);
}

function bindAddMenu() {
  buildAddMenu();
  $('btn-add').addEventListener('click', (event) => {
    event.stopPropagation();
    toggleAddMenu();
  });
  $('add-menu-list').addEventListener('click', (event) => {
    const item = event.target.closest('.add-menu-item');
    if (!item) return;
    addElement(item.dataset.type);
    toggleAddMenu(false);
  });
  $('add-menu-search').addEventListener('input', (event) => filterAddMenu(event.target.value));
  $('add-menu-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = $$('#add-menu-list .add-menu-item').find((item) => !item.classList.contains('hidden'));
      if (first) {
        addElement(first.dataset.type);
        toggleAddMenu(false);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      toggleAddMenu(false);
      $('btn-add').focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.add-wrap')) toggleAddMenu(false);
  });
}

function bindConfig() {
  const simple = [
    ['project-name', (v) => { state.config.name = v; schedulePreview(); }],
    ['cfg-id', (v) => { state.config.id = v; }],
    ['cfg-version', (v) => { state.config.version = v; }],
    ['cfg-type', (v) => { state.config.type = v; }],
    ['cfg-peelcss', (v) => { state.peelCss = v; }]
  ];
  for (const [id, handler] of simple) {
    const input = $(id);
    input.addEventListener('focus', () => pushHistory(), { once: true });
    input.addEventListener('input', (event) => {
      handler(event.target.value);
      updateConfigWarning();
      scheduleSave();
      if (id === 'project-name') schedulePreview();
    });
    if (input.tagName === 'SELECT') {
      input.addEventListener('change', (event) => { handler(event.target.value); scheduleSave(); });
    }
  }
  $('cfg-js').addEventListener('change', () => { pushHistory(); updateJsPermission(); });

  for (const name of ['html', 'css', 'js']) {
    const editor = $(`code-${name}`);
    editor.addEventListener('focus', () => pushHistory(), { once: true });
    editor.addEventListener('input', (event) => onCodeInput(name, event.target.value));
    editor.addEventListener('scroll', () => {
      const gutter = editor.parentElement.querySelector('.gutter');
      if (gutter) gutter.scrollTop = editor.scrollTop;
    });
    editor.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const insert = '  ';
      editor.value = editor.value.slice(0, start) + insert + editor.value.slice(end);
      editor.selectionStart = editor.selectionEnd = start + insert.length;
      onCodeInput(name, editor.value);
    });
    bindAutocomplete(editor, name);
  }
}

function bindTabs() {
  for (const tab of $$('.code-tab')) {
    tab.addEventListener('click', () => {
      hideAutocomplete();
      setCodeDoc(tab.dataset.doc);
    });
  }
}

function bindToolbar() {
  $('btn-preview').addEventListener('click', () => {
    const wrap = $('preview-wrap');
    wrap.classList.toggle('hidden');
    if (!wrap.classList.contains('hidden')) {
      $('preview').srcdoc = buildPreviewDocument();
      setStatus('Vista previa activada.');
    }
  });
  $('preview-reload').addEventListener('click', () => { $('preview').srcdoc = buildPreviewDocument(); });
  $('preview-width').addEventListener('click', () => {
    const stage = document.querySelector('.preview-stage');
    const phone = stage.classList.toggle('phone');
    $('preview-width').textContent = phone ? '▯ Móvil' : '▭ Escritorio';
  });
  $('preview-open').addEventListener('click', () => {
    const blob = new Blob([buildPreviewDocument()], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });

  $('btn-clear').addEventListener('click', () => {
    if (!state.elements.length || window.confirm('¿Vaciar el lienzo?')) {
      pushHistory();
      state.elements = [];
      state.selectedId = null;
      renderCanvas();
      renderProps();
      scheduleSave();
      setStatus('Lienzo vaciado.');
    }
  });

  $('btn-undo').addEventListener('click', undo);
  $('btn-redo').addEventListener('click', redo);

  $('btn-format').addEventListener('click', () => {
    pushHistory();
    const value = formatHtml($('code-html').value);
    $('code-html').value = value;
    onCodeInput('html', value);
    setStatus('HTML formateado.');
  });
  $('btn-download-html').addEventListener('click', () => {
    downloadBlob(new Blob([bodyMarkup()], { type: 'text/html' }), `${state.config.id}.html`);
    setStatus('HTML descargado.');
  });

  $('btn-export').addEventListener('click', exportProject);
  $('btn-new').addEventListener('click', () => {
    if (!window.confirm('¿Descartar el proyecto actual y empezar uno nuevo?')) return;
    pushHistory();
    state = freshState();
    renderAll();
    scheduleSave();
    setStatus('Proyecto nuevo.');
  });

  const pickProject = () => $('load-file').click();
  $('btn-open').addEventListener('click', pickProject);
  $('welcome-open').addEventListener('click', () => { $('welcome').classList.add('hidden'); pickProject(); });
  $('load-file').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) loadProject(file);
    event.target.value = '';
  });

  const helpCommand = () => `node tools\\creador\\build-clove.js "${state.config.id}.proyecto.json" "${state.config.id}.clove"`;
  $('btn-help').addEventListener('click', () => {
    $('help-command').textContent = helpCommand();
    $('help').classList.remove('hidden');
  });
  $('help-close').addEventListener('click', () => $('help').classList.add('hidden'));
  $('help').addEventListener('click', (event) => { if (event.target === $('help')) $('help').classList.add('hidden'); });
  $('help-copy').addEventListener('click', async () => {
    const text = helpCommand();
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Comando copiado.');
    } catch {
      const helper = document.createElement('textarea');
      helper.value = text;
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
      setStatus('Comando copiado.');
    }
  });

  $('btn-clove').addEventListener('click', showSignDialog);
  $('sign-cancel').addEventListener('click', () => $('sign').classList.add('hidden'));
  $('sign').addEventListener('click', (event) => { if (event.target === $('sign')) $('sign').classList.add('hidden'); });
  $('sign-key-file').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    $('sign-key-name').textContent = file ? file.name : 'Ninguna clave seleccionada';
  });
  $('sign-use-saved').addEventListener('click', () => {
    const saved = localStorage.getItem(KEY_KEY) || '';
    $('sign-key-name').textContent = saved ? 'Clave guardada en este navegador' : 'Ninguna clave seleccionada';
    $('sign-key-file').dataset.saved = saved ? '1' : '';
  });
  $('sign-build').addEventListener('click', async () => {
    const errorNode = $('sign-error');
    errorNode.classList.add('hidden');
    try {
      let pem = '';
      const chosen = $('sign-key-file').files[0];
      if (chosen) pem = await readKeyFile(chosen);
      else if ($('sign-key-file').dataset.saved) pem = localStorage.getItem(KEY_KEY) || '';
      if (!pem) { throw new Error('Selecciona una clave privada PEM.'); }
      $('sign-build').disabled = true;
      setStatus('Firmando el paquete…');
      const ok = await buildClove(pem, $('sign-remember').checked);
      if (ok) $('sign').classList.add('hidden');
    } catch (error) {
      errorNode.textContent = error.message;
      errorNode.classList.remove('hidden');
      setStatus(`No se pudo firmar: ${error.message}`, true);
    } finally {
      $('sign-build').disabled = false;
    }
  });

  $('btn-mode-visual').addEventListener('click', () => setMode('visual'));
  $('btn-mode-code').addEventListener('click', () => setMode('code'));
  $('btn-choose-mode').addEventListener('click', () => {
    $('remember-mode').checked = Boolean(localStorage.getItem(MODE_KEY));
    $('welcome').classList.remove('hidden');
  });

  $('btn-settings').addEventListener('click', () => {
    const panel = $('settings-panel');
    panel.classList.toggle('collapsed');
    if (!panel.classList.contains('collapsed')) $('settings-details').open = true;
  });

  $('props-close').addEventListener('click', closeProps);
  $('props').addEventListener('click', (event) => { if (event.target === $('props')) closeProps(); });

  for (const card of $$('.mode-card')) {
    card.addEventListener('click', () => {
      const mode = card.dataset.mode;
      if ($('remember-mode').checked) {
        try { localStorage.setItem(MODE_KEY, mode); } catch { /* sin almacenamiento */ }
      } else {
        try { localStorage.removeItem(MODE_KEY); } catch { /* sin almacenamiento */ }
      }
      $('welcome').classList.add('hidden');
      setMode(mode, { force: true, history: false });
      setStatus(mode === 'code' ? 'Modo código puro activado.' : 'Modo arrastrar y soltar activado.');
    });
  }
}

function bindKeyboard() {
  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    const node = event.target;
    const typing = node && (['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName) || node.isContentEditable);

    if (key === 'escape') {
      if (!$('add-menu').classList.contains('hidden')) { toggleAddMenu(false); return; }
      if (!$('props').classList.contains('hidden')) { closeProps(); return; }
      if (!$('sign').classList.contains('hidden')) { $('sign').classList.add('hidden'); return; }
      if (!$('help').classList.contains('hidden')) { $('help').classList.add('hidden'); return; }
      if (state.mode === 'visual' && !typing) selectEl(null);
      if (typing) node.blur();
      return;
    }
    if (mod && key === 'enter') {
      event.preventDefault();
      $('preview').srcdoc = buildPreviewDocument();
      if ($('preview-wrap').classList.contains('hidden')) $('btn-preview').click();
      setStatus('Vista previa actualizada.');
      return;
    }
    if (mod && key === 's') { event.preventDefault(); exportProject(); return; }
    if (typing) return;
    if (mod && key === 'z') { event.preventDefault(); undo(); return; }
    if (mod && key === 'y') { event.preventDefault(); redo(); return; }
    if (state.mode !== 'visual') return;
    if (mod && key === 'd') { event.preventDefault(); duplicateSelected(); return; }
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); deleteSelected(); return; }
    if (event.altKey && (key === 'arrowup' || key === 'arrowdown')) {
      event.preventDefault();
      moveSelected(key === 'arrowup' ? -1 : 1);
    }
  });
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

function renderAll() {
  syncConfig();
  $('code-html').value = state.code.html || '';
  $('code-css').value = state.code.css || state.css;
  $('code-js').value = state.code.js || state.js;
  state.code.css = state.css;
  state.code.js = state.js;
  updateModeUI();
  updateGutters();
  updateCodeInfo();
  renderCanvas();
  renderProps();
  updateHistoryButtons();
  updateConfigWarning();
  schedulePreview();
  scheduleSave();
}

function restoreAutosave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    applyProject(JSON.parse(raw));
    return true;
  } catch {
    return false;
  }
}

function init() {
  bindAddMenu();
  bindConfig();
  bindTabs();
  bindToolbar();
  bindDragAndDrop();
  bindKeyboard();

  if (window.innerWidth < 900) $('settings-panel').classList.add('collapsed');

  const recovered = restoreAutosave();
  setCodeDoc('html');
  renderAll();

  let chosen = null;
  try { chosen = localStorage.getItem(MODE_KEY); } catch { /* sin almacenamiento */ }
  if (chosen === 'visual' || chosen === 'code') {
    $('welcome').classList.add('hidden');
    setMode(chosen, { force: true, history: false });
    setStatus(recovered ? 'Borrador local recuperado.' : 'Listo. Ctrl+Enter actualiza la vista previa.');
  } else {
    setStatus('Elige un modo para empezar.');
  }
}

init();
