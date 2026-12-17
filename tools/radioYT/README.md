# radioYT

TUI en Python para buscar videos de YouTube y escuchar **solo su audio**, sin abrir navegador ni reproductor de video.

```
┌ Buscar en YouTube: [________________________________]
├─────────────────────────────────────────────────────
│ ▶ 1. Título del video            Canal        3:45
│   2. Otro video                  Canal       12:08
├─────────────────────────────────────────────────────
│ ▶ Título actual
│ 01:23 ━━━━━━━●────────────── 04:10
│ 🔊 vol  80% █████████░░░   cola 1/20   repetir off
└ [Enter] Reproducir  [Space] Pausa  [←/→] ±10s  [n/p]  [q] Salir
```

## Características

- Búsqueda en YouTube con `yt-dlp` (sin API key).
- Reproducción **solo audio** con VLC/libVLC.
- Pausa, reanudar, avanzar/retroceder 10 segundos y control de volumen.
- Lista de resultados como cola: siguiente/anterior y repetición (off / una / todas).
- Fallback automático: si el stream directo falla, descarga el audio a caché y lo reproduce.
- Ajustes persistentes (volumen, repetición, última búsqueda) y logs a archivo.
- Funciona en Windows y Linux (y debería funcionar en macOS si VLC está instalado).

## Requisitos

- **Python 3.11 o superior**.
- **VLC** instalado, con `libvlc` accesible:
  - **Windows:** VLC de **64 bits** (debe coincidir con la arquitectura de Python), desde <https://www.videolan.org/vlc/>.
  - **Linux (Debian/Ubuntu):** `sudo apt install vlc`
  - **Linux (Fedora):** `sudo dnf install vlc`
  - **Arch:** `sudo pacman -S vlc`
- `ffmpeg` no es obligatorio: VLC decodifica el audio directamente.

## Instalación

### Windows (PowerShell)

```powershell
cd "C:\Users\PC-2\3D Objects\radioYT"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e .
python -m radioyt
```

Si PowerShell bloquea la activación:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### Linux

```bash
cd radioYT
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
python -m radioyt
```

### Comando instalado

Con el entorno virtual activo también puedes ejecutar:

```bash
radioyt
```

O usar los lanzadores incluidos, que reutilizan `.venv` sin activarlo:

- **Windows:** `.\run.ps1`
- **Linux:** `./run.sh`

## Uso

1. Escribe un término en la barra superior y pulsa **Enter**.
2. Usa **↑/↓** para elegir un resultado y **Enter** para reproducirlo.
3. La lista de resultados actúa como cola.
4. Pulsa **/** en cualquier momento para volver a buscar.

### Atajos

| Tecla | Acción |
| --- | --- |
| `/` | Enfocar la búsqueda |
| `Esc` | Volver a la lista de resultados |
| `Enter` | Reproducir el resultado seleccionado |
| `Espacio` | Pausa / reanudar |
| `←` / `→` | Retroceder / avanzar 10 s |
| `+` / `-` | Subir / bajar volumen (5 %) |
| `n` / `p` | Siguiente / anterior |
| `r` | Cambiar modo de repetición: off → una → todas |
| `q` | Salir |

> Nota: mientras escribes en la búsqueda, las teclas se usan para escribir. Pulsa `Esc` para volver a la lista de resultados y `Enter` para buscar.

## Cómo funciona

1. `yt-dlp` ejecuta `ytsearchN:<consulta>` y devuelve metadatos (título, canal, duración) sin descargar nada.
2. Al reproducir, `yt-dlp` extrae la URL del mejor stream de audio (`bestaudio/best`).
3. Se crea un `Media` de VLC con esa URL y los headers HTTP necesarios (`User-Agent`, `Referer`).
4. La UI consulta el estado de VLC cada 500 ms para actualizar progreso y detectar el final.
5. Si VLC no puede abrir el stream, se descarga el audio a la caché y se reproduce el archivo local. Las descargas de más de 7 días se eliminan al arrancar.

## Configuración y datos

Se guardan en las carpetas estándar de tu sistema (vía `platformdirs`):

- **Windows:** `%LOCALAPPDATA%\radioYT\`
- **Linux:** `~/.config/radioYT/`, `~/.cache/radioYT/` y `~/.local/state/radioYT/`

Archivos relevantes:

- `settings.json`: volumen, repetición, última búsqueda.
- `audio/`: descargas de respaldo.
- `radioyt.log`: log rotativo para depurar.

## Pruebas

```bash
python -m pip install -e ".[dev]"
python -m pytest
```

## Problemas frecuentes

**«VLC no detectado»**

- Comprueba que VLC está instalado y que Python es de la misma arquitectura (64 bits con VLC de 64 bits).
- En Windows, si VLC está en una ruta no estándar, define `VLC_HOME`:

  ```powershell
  $env:VLC_HOME = "D:\Programas\VLC"
  ```

- En Linux, verifica que `libvlc` exista: `ldconfig -p | grep libvlc`.

**La búsqueda falla o YouTube bloquea la petición**

- Actualiza `yt-dlp`: `python -m pip install --upgrade yt-dlp`
- Los videos con restricción de edad o privados pueden requerir cookies del navegador; no está incluido en esta versión.

**El audio no suena**

- Sube el volumen con `+`.
- Revisa el dispositivo de salida por defecto del sistema.
- Mira `radioyt.log` para ver el error de VLC.

**La interfaz se ve mal en Windows**

- Usa **Windows Terminal** (no la consola antigua) y una fuente con soporte Unicode.

## Estructura

```
radioYT/
├─ pyproject.toml
├─ README.md
├─ radioyt/
│  ├─ __main__.py
│  ├─ app.py
│  ├─ config.py
│  ├─ models.py
│  ├─ utils.py
│  ├─ services/
│  │  ├─ errors.py
│  │  ├─ search.py
│  │  ├─ resolve.py
│  │  └─ player.py
│  └─ ui/
│     ├─ app.tcss
│     └─ player_bar.py
└─ tests/
```

## Roadmap

- Historial y favoritos (SQLite).
- Cola explícita separada de los resultados.
- Importar playlists por URL.
- Descarga permanente de audio a una carpeta elegida.
- Autoplay de videos relacionados.
- Soporte opcional de cookies del navegador para videos restringidos.

## Licencia

MIT.
