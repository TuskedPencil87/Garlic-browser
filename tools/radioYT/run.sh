#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -x ".venv/bin/python" ]; then
    echo "No se encontró .venv. Ejecuta primero:"
    echo "  python3 -m venv .venv"
    echo "  .venv/bin/python -m pip install -e ."
    exit 1
fi

exec .venv/bin/python -m radioyt "$@"
