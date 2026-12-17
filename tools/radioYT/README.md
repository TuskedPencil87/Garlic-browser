# radioYT

A Python TUI for searching YouTube videos and listening to **audio only**, without opening a browser or video player.

```
┌ Search YouTube: [________________________________]
├─────────────────────────────────────────────────────
│ ▶ 1. Video title              Channel       3:45
│   2. Another video            Channel      12:08
├─────────────────────────────────────────────────────
│ ▶ Current title
│ 01:23 ━━━━━━━●────────────── 04:10
│ 🔊 vol  80% █████████░░░   queue 1/20   repeat off
└ [Enter] Play  [Space] Pause  [←/→] ±10s  [n/p]  [q] Quit
```

## Features

- YouTube search with `yt-dlp` (no API key).
- **Audio-only** playback with VLC/libVLC.
- Pause, resume, seek 10 seconds forward/back, and volume control.
- Results list acts as a queue: next/previous and repeat (off / one / all).
- Automatic fallback: if the direct stream fails, it downloads the audio to cache and plays it.
- Persistent settings (volume, repeat mode, last search) and logs to file.
- Works on Windows and Linux (and should work on macOS if VLC is installed).

## Requirements

- **Python 3.11 or later**.
- **VLC** installed, with `libvlc` accessible:
  - **Windows:** **64-bit** VLC (must match Python's architecture), from <https://www.videolan.org/vlc/>.
  - **Linux (Debian/Ubuntu):** `sudo apt install vlc`
  - **Linux (Fedora):** `sudo dnf install vlc`
  - **Arch:** `sudo pacman -S vlc`
- `ffmpeg` is not required: VLC decodes audio directly.

## Installation

### Windows (PowerShell)

```powershell
cd "C:\Users\PC-2\3D Objects\radioYT"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e .
python -m radioyt
```

If PowerShell blocks activation:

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

### Installed command

With the virtual environment active you can also run:

```bash
radioyt
```

Or use the included launchers, which reuse `.venv` without activating it:

- **Windows:** `.\run.ps1`
- **Linux:** `./run.sh`

## Usage

1. Type a term in the top bar and press **Enter**.
2. Use **↑/↓** to pick a result and **Enter** to play it.
3. The results list acts as the queue.
4. Press **/** at any time to search again.

### Shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the search |
| `Esc` | Return to the results list |
| `Enter` | Play the selected result |
| `Space` | Pause / resume |
| `←` / `→` | Seek back / forward 10 s |
| `+` / `-` | Raise / lower volume (5 %) |
| `n` / `p` | Next / previous |
| `r` | Change repeat mode: off → one → all |
| `q` | Quit |

> Note: while typing in the search field, keys are used for typing. Press `Esc` to return to the results list and `Enter` to search.

## How it works

1. `yt-dlp` runs `ytsearchN:<query>` and returns metadata (title, channel, duration) without downloading anything.
2. When playing, `yt-dlp` extracts the URL of the best audio stream (`bestaudio/best`).
3. A VLC `Media` is created with that URL and the needed HTTP headers (`User-Agent`, `Referer`).
4. The UI polls VLC's state every 500 ms to update progress and detect the end.
5. If VLC cannot open the stream, the audio is downloaded to cache and the local file is played. Downloads older than 7 days are removed on startup.

## Configuration and data

These are saved in your system's standard folders (via `platformdirs`):

- **Windows:** `%LOCALAPPDATA%\radioYT\`
- **Linux:** `~/.config/radioYT/`, `~/.cache/radioYT/`, and `~/.local/state/radioYT/`

Relevant files:

- `settings.json`: volume, repeat mode, last search.
- `audio/`: fallback downloads.
- `radioyt.log`: rotating log for debugging.

## Tests

```bash
python -m pip install -e ".[dev]"
python -m pytest
```

## Common problems

**"VLC not detected"**

- Check that VLC is installed and that Python is the same architecture (64-bit with 64-bit VLC).
- On Windows, if VLC is in a non-standard path, set `VLC_HOME`:

  ```powershell
  $env:VLC_HOME = "D:\Programas\VLC"
  ```

- On Linux, check that `libvlc` exists: `ldconfig -p | grep libvlc`.

**Search fails or YouTube blocks the request**

- Update `yt-dlp`: `python -m pip install --upgrade yt-dlp`
- Age-restricted or private videos may require browser cookies; this is not included in this version.

**No audio**

- Raise the volume with `+`.
- Check the system's default output device.
- Look at `radioyt.log` for the VLC error.

**The interface looks wrong on Windows**

- Use **Windows Terminal** (not the old console) and a font with Unicode support.

## Structure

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

- History and favorites (SQLite).
- An explicit queue separate from the results.
- Import playlists by URL.
- Permanent audio download to a chosen folder.
- Autoplay of related videos.
- Optional browser-cookie support for restricted videos.

## License

MIT.
