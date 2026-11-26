# Creador de páginas `.clove`

Herramienta visual, sin dependencias, para crear páginas web y convertirlas en cápsulas firmadas de Garlic.

## Abrir

Doble clic en `index.html` (o abrirlo en el navegador). No necesita servidor ni `npm install`.

## Uso

1. Arrastra piezas desde la izquierda al lienzo: títulos, párrafos, citas, listas, botones, enlaces, imágenes, vídeos, formularios, secciones, columnas, tarjetas y separadores.
2. Haz clic en una pieza para editarla en **Propiedades**. Los títulos, párrafos, citas y listas también se editan escribiendo directamente en el lienzo.
3. Reordena con el tirador `⠿`, o usa las flechas del menú de cada pieza. Puedes duplicarla (`⧉`) o borrarla (`×`). Los contenedores aceptan piezas anidadas.
4. **CSS**: la página ya trae un CSS base neutro (tipografía, botones, tarjetas, columnas, formularios). Escribe en la pestaña CSS solo lo que quieras sobrescribir; se añade después del base.
5. **JS**: escribe el código en la pestaña JS. Se inserta al final del documento.
6. **Ajustes .clove**: id, nombre, versión, tipo, dientes, permisos y CSS adicional del hook `peel:structure`.
7. **Vista previa** muestra el resultado.
8. **Descargar proyecto** guarda un `.json` editable con el modelo, el CSS y el JS. **Abrir** lo recupera después.

### JavaScript dentro de Garlic

Una cápsula se abre con JavaScript desactivado *salvo* que su manifiesto declare `read:dom` en el diente donde se abre. Marca **Habilitar JavaScript en Garlic** en los ajustes para añadir ese permiso (y declara al menos un diente). Sin él, la página funciona, pero el código JS no se ejecutará al abrirla como `clove://…`.

Las imágenes y vídeos subidos se incrustan como datos, así que no necesitan el permiso `network`. Si usas URLs externas, añade el permiso `network`.

## Generar el `.clove`

El creador descarga el proyecto; la firma se hace en Node reutilizando `src/shared/zip.js` y una clave Ed25519:

```powershell
npm run creador -- "C:\Users\PC-2\Downloads\mi-capsula.proyecto.json"
```

O directamente:

```powershell
node tools\creador\build-clove.js "<proyecto.json>" "<salida.clove>" "<clave-privada.pem>"
```

- Salida por defecto: `<id>.clove` junto al proyecto.
- Clave por defecto: `keys/dev-private.pem` (generada con `npm run keygen`).
- El resultado es un ZIP con `manifest.json`, `signature.sig` (Ed25519) y los archivos con sus hashes SHA-256, igual que `npm run pack`.

Para usarlo en Garlic:

1. Botón **Clave** → selecciona `keys/dev-public.pem`.
2. Botón **Instalar** → selecciona el `.clove` generado.
3. Escribe `clove://<id>/` en la barra de dirección.

Si la clave pública ya está añadida, no hace falta repetir el paso 1. Un paquete instalado con el mismo id se sustituye al reinstalarlo.

## Archivos

- `index.html`, `styles.css`, `app.js` — editor visual.
- `build-clove.js` — empaquetador y firmador.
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
  "css": "", "js": "", "peelCss": "", "elements": []
}
```

`build-clove.js` solo lee `config` y `files`; el resto sirve para reabrir y seguir editando el proyecto.
