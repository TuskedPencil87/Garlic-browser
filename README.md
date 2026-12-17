# Garlic

> Un navegador que elimina capas hasta dejar lo esencial, organiza la navegación por contexto y ejecuta contenido propio en un espacio cerrado y verificable.

Para continuar en otra sesión, consultar `ESTADO_SESION.txt`.

## Estado

Fases 0 a 5 completadas: contrato, esqueleto, pelado, clasificación, bloqueo local e instalador firmado de `.clove`. Además: Trenza (exportación cifrada), permisos `read:dom` con bridge por cápsula, restauración de pestañas, editor de reglas, explorador de archivos y gestor de descargas.

La persistencia usa JSON en `userData`. No se usa SQLite porque el navegador no tiene cuentas ni logins: no hay sesiones de usuario que gestionar.

## Ejecutar

Requiere Node.js 18+ y Electron instalado. Para abrirlo con doble clic, usa **`Abrir Garlic.bat`** en la raíz del proyecto. Si existe la versión compilada (`dist\Garlic-win32-x64\Garlic.exe`), el `.bat` la abre y Windows la muestra como **Garlic** con su icono; si no existe, arranca en modo desarrollo.

`npm start` ejecuta Electron directamente, así que en el administrador de tareas aparece como **Electron**. Para que aparezca con el nombre e icono de Garlic, usa el ejecutable compilado.

Desde PowerShell (modo desarrollo):

```powershell
npm install
npm start
```

Comprobación rápida de la clasificación:

```powershell
npm test
```

Comprobaciones que abrirán Electron unos segundos:

```powershell
node node_modules\electron\cli.js test\nav-check.js
node node_modules\electron\cli.js test\startup-check.js
node node_modules\electron\cli.js test\capsule-check.js
node node_modules\electron\cli.js test\overlay-check.js
node node_modules\electron\cli.js test\rules-check.js
node node_modules\electron\cli.js test\download-check.js
node node_modules\electron\cli.js test\radioyt-check.js
```

Versión fijada: Electron 45.5.0.

## Menú superior

Las acciones que no son navegación básica están agrupadas en el botón **Menú** de la barra superior: instalar paquetes `.clove`, añadir claves, reglas de clasificación, **añadir la página actual a un diente**, explorador de archivos, descargas, RadioYT y exportar/importar Trenzas. El menú se despliega sobre la página y mantiene la barra despejada; `Ctrl+J` sigue abriendo directamente el panel de descargas.

La barra de dirección sigue la URL de la pestaña activa y se actualiza al navegar, retroceder, avanzar o cambiar de pestaña. Mientras escribes se respeta lo que hay en la casilla; `Esc` restaura la URL real y `Enter` navega y devuelve el control a la página.

## Temas

El submenú **Tema** del menú **Menú** permite elegir entre **Claro**, **Oscuro**, **Sepia** y **Sistema**:

- **Claro** es la paleta original, con fondo papel y acento verde.
- **Oscuro** invierte la interfaz para entornos con poca luz.
- **Sepia** usa tonos cálidos para lectura prolongada.
- **Sistema** sigue la preferencia de Windows o Linux y cambia en vivo cuando el sistema cambia de modo.

La elección se guarda en `state.json` (`theme`) y se aplica a la barra, el rail, los paneles, las revisiones y la página de nueva pestaña. Las paletas viven en `src/ui/theme.css` y la lógica compartida en `src/main/themes.js`. La interfaz aplica el tema resolviendo `system` a claro u oscuro con `prefers-color-scheme`.

## RadioYT

El apartado **RadioYT…** del **Menú** abre un panel lateral con la versión web del reproductor de audio de YouTube: busca temas, muestra los resultados como cola y reproduce solo el audio. Haz clic en un resultado para seleccionarlo y pulsa **▶**, `Espacio` o doble clic para reproducirlo; los botones `⏮`/`⏭` recorren la cola. También hay pausa, salto ±10 s, volumen, repetición (desactivada / una pista / todas) y atajos de teclado (`/` buscar, `Espacio` pausar, `←`/`→` saltar, `+`/`-` volumen, `N`/`P` pista, `R` repetir, `Esc` cerrar). El volumen, la repetición y la última búsqueda se guardan en `localStorage`.

No añade dependencias npm ni necesita Python, el proyecto `radioYT` ni su `.venv`: Garlic incluye los ejecutables oficiales de `yt-dlp` para Windows y Linux en `vendor/yt-dlp/` y los empaqueta fuera del `app.asar`. `src/main/radioyt.js` inicia un servidor HTTP solo en `127.0.0.1:8751` que proxea el stream de audio —con soporte de `Range` para saltar dentro de la pista— y las miniaturas; se apaga al cerrar Garlic. La interfaz usa las variables de tema de Garlic y no tiene permisos de nodo: toda la comunicación va por el bridge `garlic.radioyt*`. Si se define `YTDLP_PATH`, se usa ese ejecutable en lugar del incluido.

Nota: Electron no reproduce HLS con el elemento `<audio>`. La resolución prueba varios clientes de yt-dlp para obtener URLs directas; las emisiones que solo ofrecen un manifiesto HLS (por ejemplo algunas radios en directo) muestran un aviso y deben abrirse con un reproductor HLS externo, como VLC.

## Compilación (Windows y Linux)

Genera **ejecutables sueltos**, sin instalador, con `@electron/packager`:

```powershell
npm install
npm run package            # Windows x64 y Linux x64
npm run package:win        # solo Windows x64
npm run package:linux      # solo Linux x64
node scripts\package.js linux arm64   # otra arquitectura
```

Salida:

- `dist/Garlic-win32-x64/Garlic.exe`
- `dist/Garlic-linux-x64/Garlic` (en Linux: `chmod +x Garlic`)

El `app.asar` incluye solo `src/`, `package.json`, `scripts/`, `LICENSE` y los ejecutables de `vendor/yt-dlp/` (estos últimos fuera del asar, en `resources/app.asar.unpacked/`, junto a su licencia). No incluye claves, paquetes `.clove`, Trenzas, tests ni el creador. La primera compilación descarga el binario de Electron de cada plataforma (~100 MB). Para distribuir, basta comprimir la carpeta correspondiente: RadioYT funciona sin instalar Python ni el proyecto `radioYT`. macOS no está configurado todavía.

## Paquetes `.clove`

Un paquete es un ZIP con `manifest.json`, `signature.sig` y los archivos del paquete. El manifiesto incluye los hashes SHA-256 de todos los archivos y se firma con Ed25519.

```powershell
npm run keygen
npm run pack -- examples/manifiesto manifiesto.clove keys/dev-private.pem
npm run pack -- examples/lectura-limpia lectura-limpia.clove keys/dev-private.pem
```

En Garlic:

1. En **Menú**, elige **Añadir clave de firma** y selecciona `keys/dev-public.pem`.
2. En **Menú**, elige **Instalar paquete .clove** y selecciona `manifiesto.clove` o `lectura-limpia.clove`.
3. Revisa los permisos y confirma.
4. Abre `clove://manifiesto/` en la barra de dirección.

La revisión bloquea la instalación si la firma no es reconocida o si algún archivo no coincide con su hash. Las cápsulas sin permiso `network` no pueden hacer peticiones externas.

Los permisos conocidos son `network`, `peel:structure`, `read:dom` y `classify`. Un permiso desconocido bloquea la instalación. `read:dom` solo se aplica en los dientes declarados por el manifiesto: una cápsula sin ese permiso se abre con JavaScript desactivado; con el permiso se inyecta el bridge `garlicCapsule`, que el proceso principal vuelve a autorizar en cada lectura del DOM.

## Trenza

Trenza exporta un diente (pestañas, política, reglas y overrides) a un archivo `.trenza` cifrado con scrypt + AES-256-GCM. No usa red ni guarda la contraseña.

1. Selecciona el diente activo.
2. En **Menú**, elige **Exportar diente** y escribe una contraseña de al menos 8 caracteres.
3. Guarda el archivo `.trenza`.
4. En otro equipo, elige **Importar Trenza** en **Menú**, selecciona el archivo y escribe la contraseña.

La importación fusiona los datos con el estado actual: no duplica pestañas por URL ni reglas por dominio. Una contraseña incorrecta o un archivo modificado se rechazan por la autenticación GCM.

## Pelado por capas

El botón **0–3** de la barra superior aplica un nivel de pelado a la pestaña
activa. Cada nivel hereda las restricciones del anterior y se puede quitar sin
recargar: el proceso principal retira solo las hojas de estilo inyectadas con
una clave propia y un script insertado antes de la página restaura los
temporizadores y los medios al bajar de nivel.

| Nivel | Qué limita |
|---|---|
| 0 | Nada: página original. |
| 1 | **CSS complejo:** animaciones, transiciones, filtros, sombras, gradientes, transformaciones, fuentes descargadas y banners publicitarios. |
| 2 | **Animación JS:** se pausan vídeos y audio, se ocultan carruseles y canvas, y se bloquean temporizadores, `requestAnimationFrame` y eventos de movimiento. |
| 3 | **Solo HTML + JS esencial:** se anula todo el CSS del autor (`all: revert`) y quedan el contenido semántico y los controles con su aspecto por defecto. |

El nivel se guarda por pestaña y se restaura al reiniciar. La barra de estado
muestra siempre el nivel activo. El CSS del hook `peel:structure` de una cápsula
se aplica como una capa adicional a partir del nivel 2 y también se retira al
volver al 0.

## Reglas y restauración

La opción **Reglas de clasificación** del menú **Menú** abre el editor de reglas y de overrides por dominio. Las reglas creadas allí se guardan como reglas de usuario y tienen prioridad sobre las predeterminadas. Cada regla, predeterminada o personalizada, se puede editar con `✎` o eliminar con `×`; **Restablecer** recupera las reglas predeterminadas y borra las de usuario junto con los overrides.

En **Dientes personalizados** se listan los dientes creados desde este panel. El botón `×` elimina uno de ellos: cierra sus pestañas y borra las reglas y overrides que apuntaban a ese diente. Los dientes del sistema no se pueden eliminar.

Al arrancar se recuperan las pestañas guardadas en cada diente y se restaura la pestaña activa. Solo la pestaña visible mantiene un proceso de página: las demás quedan dormidas y se recargan al activarlas, conservando su dirección, título y nivel de pelado. Los identificadores se regeneran para no colisionar con la sesión anterior.

## Panel de pestañas

El rail izquierdo con los dientes y las pestañas se puede retraer con el botón `⟨` de la barra superior, la flecha `⟩` del borde o `Ctrl+B`. Al retraerlo queda una tira estrecha, las vistas de página ocupan el espacio liberado y el estado se conserva al reiniciar.

## Explorador de archivos

La opción **Explorador de archivos** del menú **Menú** abre un panel lateral para recorrer el equipo y abrir archivos en pestañas:

- **Raíz:** unidades de Windows (`C:\`, `D:\`…) o `/` en Linux, más un acceso directo a la carpeta de inicio. El selector de la barra salta entre raíces.
- **Navegación:** clic en una carpeta para entrar, botón `↑` para subir, `←`/`→` para recorrer el historial del panel y `Esc` para cerrarlo.
- **Apertura:** selecciona un archivo y pulsa **Abrir** (o doble clic / `Enter`). Se abre como `file://` en una pestaña del diente **Sin clasificar**, porque un archivo local no tiene dominio.
- **Formatos:** HTML, imágenes, PDF, vídeo, SVG y texto plano. Los ejecutables y scripts se rechazan con un mensaje visible; el panel nunca ejecuta un archivo.
- **Límites:** la lista se ordena con carpetas primero y se limita a 2000 entradas para no bloquear la interfaz. Las rutas se resuelven en el proceso principal (`realpath`), por lo que la interfaz solo ve rutas absolutas reales y nunca recibe acceso directo a `fs`.

Al abrir el panel se reduce el ancho de las vistas de pestaña, porque Electron las dibuja encima del DOM; al cerrarlo se restaura el área completa.

Toda la lógica está en `src/main/files.js`; la interfaz usa los métodos `garlic.fsPanel()`, `garlic.fsRoots()`, `garlic.fsList()` y `garlic.fsOpen()` del bridge.

## Descargas

La opción **Descargas** del menú **Menú** abre un panel lateral con el historial de archivos descargados. `Ctrl+J` abre y cierra el mismo panel. Las descargas se guardan en la carpeta de descargas del sistema o en la carpeta elegida con **Carpeta**; si ya existe un archivo con el mismo nombre, Garlic añade `(1)`, `(2)`, etc., sin sobrescribirlo.

Cada entrada muestra nombre, estado, tamaño recibido y barra de progreso. Según el estado permiten **Pausar/Reanudar**, **Cancelar**, **Reintentar**, **Abrir**, **Ver** en la carpeta o **Quitar del historial**. **Limpiar** solo retira las descargas terminadas; nunca borra archivos del disco.

El historial se guarda en `state.json` (máximo 100 entradas) y se captura en todas las sesiones del navegador, incluidas las cápsulas y los dientes personalizados. La lógica vive en `src/main/downloads.js`; la interfaz usa los métodos `garlic.downloadsPanel()`, `garlic.downloadsChooseDir()`, `garlic.downloadsOpen()` y sus compañeros del bridge.

## Estructura

```
src/main/      estado, clasificación, bloqueo, pestañas, paquetes, permisos, Trenza, archivos, descargas, temas
src/shared/    lector y escritor ZIP sin dependencias
src/preload/   bridges seguro de la interfaz y de cápsulas
src/ui/        interfaz mínima (barra, rail, revisión, reglas, explorador, descargas, paletas de tema)
scripts/       generación de claves y empaquetado firmado
tools/creador/ editor visual de páginas .clove y firmador (standalone)
examples/      paquetes de ejemplo
test/          comprobaciones automáticas y comprobación de arranque
```

## Decisiones

- **Dientes:** Social, Lectura, Trabajo y Sin clasificar. Cada uno con sesión y política propias.
- **Clasificación:** reglas locales de dominio con motivo visible y override por dominio.
- **Traslado:** mover una pestaña lleva la URL; la sesión permanece en su diente.
- **Pelado:** tres capas acumulativas y reversibles. `Ctrl+Shift+P` avanza y
  `Ctrl+Shift+O` retrocede; los botones `0`–`3` saltan a un nivel concreto.
  Nivel 1 elimina el CSS complejo, nivel 2 detiene las animaciones y temporizadores
  de JS, nivel 3 deja solo HTML con estilos por defecto y JS esencial.
- **Bloqueo:** listas locales por diente; sin peticiones de red del navegador.
- **`clove://`:** páginas locales autocontenidas; sin DNS. El protocolo se
  registra también en cada sesión aislada de cápsula, no solo en la sesión
  predeterminada.
- **Nueva pestaña:** página de inicio con búsqueda en DuckDuckGo; la barra de dirección también busca cuando el texto no es una URL.

## Atajos

| Atajo | Acción |
|---|---|
| `Ctrl+1..4` | Cambiar de diente |
| `Ctrl+Shift+1..4` | Mover la pestaña activa al diente |
| `Ctrl+Shift+P` | Avanzar una capa de pelado |
| `Ctrl+Shift+O` | Retroceder una capa de pelado |
| `Ctrl+T` | Nueva pestaña |
| `Ctrl+L` | Enfocar la barra de dirección |
| `Ctrl+J` | Abrir/cerrar el panel de descargas |
| `Ctrl+B` | Retraer/mostrar el panel de pestañas |

## Fuera de alcance

Sincronización en la nube, tienda de paquetes, actualizaciones automáticas, anonimato de red, red de pares, perfiles de identidad, temas y aprendizaje automático. Trenza sustituye la sincronización por un archivo cifrado que el usuario transporta manualmente.

MIT — Copyright (c) 2026 Garlic contributors.
