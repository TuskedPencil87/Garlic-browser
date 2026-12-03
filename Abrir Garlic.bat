@echo off
setlocal
cd /d "%~dp0"

if exist "dist\Garlic-win32-x64\Garlic.exe" (
  echo Arrancando Garlic - version compilada...
  start "" "dist\Garlic-win32-x64\Garlic.exe"
  exit /b 0
)

rem En esta máquina Node quedó fuera del PATH en algunas sesiones.
set "NODE_DIR=C:\Program Files\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo No se encontró Node.js en %NODE_DIR%\node.exe
  echo Instálalo con: winget install OpenJS.NodeJS.LTS --scope machine
  echo.
  pause
  exit /b 1
)

echo No se encontro la version compilada. Arrancando en modo desarrollo...
echo En el administrador de tareas aparecera como Electron; usa npm run package
echo para generar dist\Garlic-win32-x64\Garlic.exe.
call npm.cmd start

if errorlevel 1 (
  echo.
  echo Garlic terminó con errores. Revisa esta ventana.
  pause
)

endlocal
