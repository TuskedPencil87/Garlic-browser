# Bundled yt-dlp

RadioYT inside Garlic depends on neither Python nor external projects: it uses
these official yt-dlp executables.

- Version: **2026.12.12**
- Windows x64: `yt-dlp.exe`
  - SHA-256: `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`
  - https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe
- Linux x64: `yt-dlp_linux`
  - SHA-256: `57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a`
  - https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp_linux

License and third-party components: `LICENSE.txt` and the notes from the
official release. To use a different yt-dlp, set the `YTDLP_PATH` environment
variable.

The binaries are packaged outside `app.asar` (`asar.unpack`), because a
child process cannot execute a file located inside the asar.
