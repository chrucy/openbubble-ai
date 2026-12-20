#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $(uname -s) != Darwin || $(uname -m) != arm64 ]]; then
  echo "Local inference needs Apple Silicon. See the README for remote vision API setup."
  exit 1
fi
mkdir -p .local
if ! test -x .venv/bin/python; then
  uv venv --python 3.12 --managed-python .venv
fi
uv pip install --python .venv/bin/python -r server/requirements.txt
swiftc -O server/locate.swift -o .local/locate
.venv/bin/python scripts/setup_model.py
echo 'Local model ready'
