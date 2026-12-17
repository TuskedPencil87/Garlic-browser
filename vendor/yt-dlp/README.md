# yt-dlp incluido

RadioYT dentro de Garlic no depende de Python ni de proyectos externos: usa
estos ejecutables oficiales de yt-dlp.

- Versión: **2026.12.12**
- Windows x64: `yt-dlp.exe`
  - SHA-256: `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`
  - https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe
- Linux x64: `yt-dlp_linux`
  - SHA-256: `57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a`
  - https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp_linux

Licencia y componentes de terceros: `LICENSE.txt` y las notas de la release
oficial. Para usar otro yt-dlp, define la variable de entorno `YTDLP_PATH`.

Los binarios se empaquetan fuera del `app.asar` (`asar.unpack`), porque un
proceso hijo no puede ejecutar un archivo que esté dentro del asar.
