# Creador de páginas `.clove`

Herramienta visual, sin dependencias, para crear páginas web y convertirlas en cápsulas firmadas de Garlic.

## Abrir

Doble clic en `index.html` (o abrirlo en el navegador). No necesita servidor ni `npm install`.

Al iniciar se ofrecen **dos modos**:

| Modo | Para qué sirve |
| --- | --- |
| **Código puro** | Editor de HTML del cuerpo, CSS y JS con numeración de líneas, fragmentos y vista previa en vivo. |
| **Arrastrar y soltar** | Lienzo de piezas con propiedades, reordenación y edición de texto directa. |

Puedes cambiar de modo cuando quieras con el selector de la barra superior:
el HTML se convierte en bloques y el lienzo se convierte en HTML. La elección
se puede recordar para la próxima sesión.

## Modo arrastrar y soltar

1. Haz clic en una pieza de la izquierda para añadirla al final, o arrástrala
   a la posición exacta (aparece una línea de inserción).
2. Haz clic en una pieza para editarla en **Propiedades**. Los títulos,
   párrafos, listas, citas y botones también se editan escribiendo en el lienzo.
3. Reordena con el tirador `⠿` o con las flechas. Puedes duplicar (`⧉`) y
   borrar (`×`). Los contenedores (sección, tarjeta, columnas, formulario)
   aceptan piezas anidadas.
4. También puedes soltar imágenes o vídeos del sistema: se incrustan como datos.
5. **CSS** y **JS** se escriben en sus pestañas; se añaden al documento final.
6. **Ajustes .clove**: id, nombre, versión, tipo, dientes, permisos y CSS del
   hook `peel:structure`. Puedes declarar los dientes integrados o añadir IDs
   personalizados (minúsculas, números y guiones), compatibles con los dientes
   personalizados de Garlic.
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
- El editor HTML contiene el cuerpo de la página; el documento completo se
  genera con el CSS base y tus estilos.
- La columna izquierda ofrece una plantilla de página completa, un documento
  vacío y fragmentos insertables en el cursor.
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
| `Esc` | Deseleccionar o cerrar diálogo |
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

### Dientes personalizados

Garlic permite crear dientes personalizados desde Reglas. El creador acepta
esos mismos IDs en **Ajustes .clove**: marca los integrados o escribe un ID
personalizado y pulsa **Añadir diente**. El paquete puede declarar dientes que
aún no existan en el navegador; el usuario puede crearlos en Garlic antes o
después de instalarlo.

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
