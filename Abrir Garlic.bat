@echo off
setlocal
cd /d "%~dp0"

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

echo Arrancando Garlic...
call npm.cmd start

if errorlevel 1 (
  echo.
  echo Garlic terminó con errores. Revisa esta ventana.
  pause
)

endlocal
