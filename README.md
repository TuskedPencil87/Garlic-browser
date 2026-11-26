# Garlic

> Un navegador que elimina capas hasta dejar lo esencial, organiza la navegación por contexto y ejecuta contenido propio en un espacio cerrado y verificable.

Para continuar en otra sesión, consultar `ESTADO_SESION.txt`.

## Estado

Fases 0 a 5 completadas: contrato, esqueleto, pelado, clasificación, bloqueo local e instalador firmado de `.clove`. Además: Trenza (exportación cifrada), permisos `read:dom` con bridge por cápsula, restauración de pestañas y editor de reglas.

La persistencia usa JSON en `userData`. No se usa SQLite porque el navegador no tiene cuentas ni logins: no hay sesiones de usuario que gestionar.

## Ejecutar

Requiere Node.js 18+ y Electron instalado. Para abrirlo con doble clic, usa **`Abrir Garlic.bat`** en la raíz del proyecto (añade `C:\Program Files\nodejs` al PATH si hace falta).

Desde PowerShell:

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
```

Versión fijada: Electron 45.5.0.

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

El `app.asar` incluye solo `src/`, `package.json`, `scripts/` y `LICENSE`. No incluye claves, paquetes `.clove`, Trenzas, tests ni el creador. La primera compilación descarga el binario de Electron de cada plataforma (~100 MB). Para distribuir, basta comprimir la carpeta correspondiente. macOS no está configurado todavía.

## Paquetes `.clove`

Un paquete es un ZIP con `manifest.json`, `signature.sig` y los archivos del paquete. El manifiesto incluye los hashes SHA-256 de todos los archivos y se firma con Ed25519.

```powershell
npm run keygen
npm run pack -- examples/manifiesto manifiesto.clove keys/dev-private.pem
npm run pack -- examples/lectura-limpia lectura-limpia.clove keys/dev-private.pem
```

En Garlic:

1. Pulsa **Clave** y selecciona `keys/dev-public.pem`.
2. Pulsa **Instalar** y selecciona `manifiesto.clove` o `lectura-limpia.clove`.
3. Revisa los permisos y confirma.
4. Abre `clove://manifiesto/` en la barra de dirección.

La revisión bloquea la instalación si la firma no es reconocida o si algún archivo no coincide con su hash. Las cápsulas sin permiso `network` no pueden hacer peticiones externas.

Los permisos conocidos son `network`, `peel:structure`, `read:dom` y `classify`. Un permiso desconocido bloquea la instalación. `read:dom` solo se aplica en los dientes declarados por el manifiesto: una cápsula sin ese permiso se abre con JavaScript desactivado; con el permiso se inyecta el bridge `garlicCapsule`, que el proceso principal vuelve a autorizar en cada lectura del DOM.

## Trenza

Trenza exporta un diente (pestañas, política, reglas y overrides) a un archivo `.trenza` cifrado con scrypt + AES-256-GCM. No usa red ni guarda la contraseña.

1. Selecciona el diente activo.
2. Pulsa **Exportar** y escribe una contraseña de al menos 8 caracteres.
3. Guarda el archivo `.trenza`.
4. En otro equipo, pulsa **Importar**, selecciona el archivo y escribe la contraseña.

La importación fusiona los datos con el estado actual: no duplica pestañas por URL ni reglas por dominio. Una contraseña incorrecta o un archivo modificado se rechazan por la autenticación GCM.

## Reglas y restauración

El botón **Reglas** abre el editor de reglas de clasificación y de overrides por dominio. Las reglas creadas allí se guardan como reglas de usuario y tienen prioridad sobre las predeterminadas; **Restablecer** las borra junto con los overrides.

Al arrancar se recrean las pestañas guardadas en cada diente y se restaura la pestaña activa. Los identificadores se regeneran para no colisionar con la sesión anterior.

## Estructura

```
src/main/      estado, clasificación, bloqueo, pestañas, paquetes, permisos, Trenza
src/shared/    lector y escritor ZIP sin dependencias
src/preload/   bridges seguro de la interfaz y de cápsulas
src/ui/        interfaz mínima (barra, rail, revisión, reglas)
scripts/       generación de claves y empaquetado firmado
tools/creador/ editor visual de páginas .clove y firmador (standalone)
examples/      paquetes de ejemplo
test/          comprobaciones automáticas y comprobación de arranque
```

## Decisiones

- **Dientes:** Social, Lectura, Trabajo y Sin clasificar. Cada uno con sesión y política propias.
- **Clasificación:** reglas locales de dominio con motivo visible y override por dominio.
- **Traslado:** mover una pestaña lleva la URL; la sesión permanece en su diente.
- **Pelado:** tres capas reversibles (`Ctrl+Shift+P` para avanzar).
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
| `Ctrl+T` | Nueva pestaña |
| `Ctrl+L` | Enfocar la barra de dirección |

## Fuera de alcance

Sincronización en nube, tienda de paquetes, actualizaciones automáticas, anonimato de red, red de pares, perfiles de identidad, temas y aprendizaje automático. Trenza sustituye la sincronización por un archivo cifrado que el usuario transporta manualmente.

## Licencia y repositorio

MIT — Copyright (c) 2026 Garlic contributors. Ver `LICENSE`.

El proyecto está preparado como repositorio Git local. Para publicarlo en GitHub:

```powershell
git remote add origin https://github.com/<TU_USUARIO>/garlic-browser.git
git branch -M main
git push -u origin main
```

No se ha subido nada. Antes de publicar, `.gitignore` ya excluye `node_modules/`, `dist/`, `keys/`, `*.pem`, `*.clove`, `*.trenza` y `*.log`.
