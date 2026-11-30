#!/usr/bin/env bash
# Ejecuta SQL en la base de producción (usado por el despachador).
# Uso: scripts/sql.sh "select ..."   o   scripts/sql.sh < consulta.sql
# El token lo inyecta el proxy del entorno de Claude: nunca va en el repo.
set -euo pipefail
REF="${SUPABASE_PROJECT_REF:-qrhzjfymzbqsiggfzwqq}"
q="${1:-$(cat)}"
python3 -c 'import json,sys; print(json.dumps({"query": sys.argv[1]}))' "$q" |
  curl -sS --fail-with-body -X POST "https://api.supabase.com/v1/projects/$REF/database/query" \
    -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN:-proxy-injected}" \
    -H "Content-Type: application/json" --data @-
echo
