# Creador de páginas `.clove`

Herramienta visual, sin dependencias, para crear páginas web y convertirlas en cápsulas firmadas de Garlic.

## Abrir

Doble clic en `index.html` (o abrirlo en el navegador). No necesita servidor ni `npm install`.

Al iniciar se ofrecen **dos modos**:

| Modo | Para qué sirve |
| --- | --- |
| **Código puro** | Editor de HTML del cuerpo, CSS y JS con numeración de líneas, autocompletado y vista previa en vivo. |
| **Arrastrar y soltar** | Lienzo de piezas con menú **+ Añadir pieza**, propiedades, reordenación y edición de texto directa. |

Puedes cambiar de modo cuando quieras con el selector de la barra superior:
el HTML se convierte en bloques y el lienzo se convierte en HTML. La elección
se puede recordar para la próxima sesión.

## Modo arrastrar y soltar

1. Pulsa **+ Añadir pieza** y elige una pieza del menú. Se añade al final del
   lienzo; después puedes arrastrarla para colocarla en la posición exacta.
2. Haz clic en una pieza para seleccionarla. Con el botón `⚙` de su barra
   (o con doble clic) se abren sus **Propiedades**. Los títulos, párrafos,
   listas, citas y botones también se editan escribiendo en el lienzo.
3. Reordena con el tirador `⠿` o con las flechas. Puedes duplicar (`⧉`) y
   borrar (`×`). Los contenedores (sección, tarjeta, columnas, formulario)
   aceptan piezas anidadas.
4. También puedes soltar imágenes o vídeos del sistema: se incrustan como datos.
5. Para escribir **CSS** y **JS** cambia al modo **Código**: allí están las
   pestañas HTML, CSS y JS. El panel lateral derecho ya solo contiene los
   ajustes del paquete.
6. **Ajustes .clove** es un panel desplegable con id, versión, tipo, permisos y
   CSS del hook `peel:structure`. Puedes plegarlo desde su cabecera o con el
   botón **⚙ Ajustes** de la barra superior.
7. **Vista previa** muestra el resultado; puedes alternar ancho móvil y abrirlo
   en otra pestaña.

Piezas disponibles: H1–H3, introducción, párrafo, cita, lista, lista numerada,
bloque de código, aviso, tabla, botón, enlace, imagen, vídeo, formulario, campos,
selector, casilla, sección, columnas (2 y 3), tarjeta, separador, espacio y
HTML libre.

Cada pieza tiene ajustes avanzados: clase CSS, id HTML, estilo inline,
alineación y colores.

## Modo código puro

- Pestañas **HTML**, **CSS** y **JS** con numeración de líneas y sangrado con `Tab`.
- El editor HTML contiene el cuerpo de la página. La vista previa muestra solo
  tu HTML, CSS y JS: no aplica el CSS base del creador, así que un `<h1>` u otro
  elemento se ve como en un navegador sin estilos añadidos. El documento final
  que se exporta sí incluye el CSS base para conservar el aspecto de las piezas.
- **Autocompletado tipo VS Code** en HTML, CSS y JS:
  - **HTML**: etiquetas, atributos, clases e ids del documento.
  - **CSS**: propiedades, valores, variables `--…`, funciones (`calc`, `var`,
    `rgb`…), pseudoclases (`:hover`, `:focus`…) y reglas `@media`, `@supports`…
  - **JS**: palabras clave, objetos globales y métodos según el objeto:
    `console.` propone `log`, `warn`…; `document.` propone `querySelector`…;
    también `Math.`, `JSON.`, `localStorage.` y la API del DOM.
  - También sugiere palabras del propio documento y se navega con `↑`/`↓`.
    Se acepta con `Tab` o `Enter`; `Ctrl`+`Espacio` lo abre manualmente y `Esc`
    lo cierra.
- **Formatear** sanea el sangrado del HTML; **Descargar HTML** guarda solo el
  cuerpo.
- Si pegas un documento completo (`<!doctype html>`), sus `<style>` y
  `<script>` se importan a las pestañas CSS y JS al volver a bloques.

## Atajos

| Atajo | Acción |
| --- | --- |
| `Ctrl`+`Z` / `Ctrl`+`Y` | Deshacer / rehacer |
| `Ctrl`+`D` | Duplicar pieza |
| `Supr` | Borrar pieza |
| `Alt`+`↑` / `Alt`+`↓` | Reordenar pieza |
| `Esc` | Deseleccionar o cerrar diálogo/autocompletado |
| `Ctrl`+`Espacio` | Abrir el autocompletado del editor |
| `Ctrl`+`S` | Descargar proyecto |
| `Ctrl`+`Enter` | Actualizar vista previa |

Hay deshacer/rehacer, borrador automático en `localStorage` y botón **Nuevo**
para empezar de cero.

### JavaScript dentro de Garlic

Una cápsula se abre con JavaScript desactivado *salvo* que su manifiesto
declare `read:dom` en el diente donde se abre. Marca **Habilitar JavaScript en
Garlic** en los ajustes para añadir ese permiso (y declara al menos un diente).

Las imágenes y vídeos subidos se incrustan como datos, así que no necesitan
`network`. Si usas URLs externas, añade el permiso `network` (el editor avisa).

### Dientes del paquete

El creador declara siempre el diente `sin-clasificar`, suficiente para probar la
cápsula. Los proyectos antiguos que ya incluyan otros dientes los conservan al
abrirse y al exportarse, pero esa lista ya no se edita desde la interfaz.

## Generar el `.clove`

### Desde el navegador (recomendado)

Pulsa **Generar .clove**, elige tu clave privada Ed25519 en formato PEM
(`keys/dev-private.pem`) y confirma. La herramienta calcula los hashes, firma el
manifiesto con WebCrypto, crea el ZIP con `zip.js` y descarga
`<id>.clove`. Opcionalmente la clave se guarda en este navegador.

Si el navegador no soporta Ed25519, aparece un error y puedes usar Node.

### Desde Node

```powershell
npm run creador -- "C:\Users\PC-2\Downloads\mi-capsula.proyecto.json"
```

O directamente:

```powershell
node tools\creador\build-clove.js "<proyecto.json>" "<salida.clove>" "<clave-privada.pem>"
node tools\creador\build-clove.js --help
```

- Salida por defecto: `<id>.clove` junto al proyecto.
- Clave por defecto: `keys/dev-private.pem` (generada con `npm run keygen`).
- El resultado es un ZIP con `manifest.json`, `signature.sig` (Ed25519) y los
  archivos con sus hashes SHA-256, igual que `npm run pack`.

Para usarlo en Garlic:

1. Botón **Clave** → selecciona `keys/dev-public.pem`.
2. Botón **Instalar** → selecciona el `.clove` generado.
3. Escribe `clove://<id>/` en la barra de dirección.

Si la clave pública ya está añadida, no hace falta repetir el paso 1. Un
paquete instalado con el mismo id se sustituye al reinstalarlo.

## Archivos

- `index.html` — interfaz, selector de modo y diálogos.
- `styles.css` — interfaz del editor.
- `app.js` — modelos, conversión HTML ↔ bloques, vista previa e historial.
- `zip.js` — escritor ZIP sin dependencias para la firma en el navegador.
- `build-clove.js` — empaquetador y firmador alternativo en Node.
- `README.md` — esta guía.

## Formato del proyecto exportado

```json
{
  "format": "garlic-creador",
  "version": 1,
  "config": {
    "id": "mi-capsula", "type": "capsule", "version": "1.0.0",
    "name": "Mi cápsula", "cloves": ["sin-clasificar"],
    "permissions": [], "entry": "index.html", "hooks": {}
  },
  "files": { "index.html": "<!doctype html>…" },
  "css": "", "js": "", "peelCss": "", "elements": [],
  "code": { "html": "", "css": "", "js": "" }, "mode": "visual"
}
```

`build-clove.js` solo lee `config` y `files`; el resto sirve para reabrir y
seguir editando el proyecto (y para convertir entre los dos modos).
