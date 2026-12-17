@echo off
setlocal

cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo No se encontro .venv. Ejecuta primero:
    echo   python -m venv .venv
    echo   .venv\Scripts\python.exe -m pip install -e .
    echo.
    pause
    exit /b 1
)

".venv\Scripts\python.exe" -m radioyt %*
if errorlevel 1 (
    echo.
    echo radioYT termino con error.
    pause
)
