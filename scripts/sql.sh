#!/usr/bin/env bash
# Ejecuta SQL en la base de producción (usado por el despachador).
# Uso: scripts/sql.sh "select ..."   o   scripts/sql.sh < consulta.sql
#
# Dónde corre:
#  · Nube de Claude: el token lo inyecta el proxy del entorno.
#  · Tu ordenador (Windows con Git Bash, macOS o Linux): necesita la variable de
#    entorno SUPABASE_ACCESS_TOKEN (Supabase → Account → Access Tokens).
#    Nunca va en el repositorio ni en el chat.
set -euo pipefail
REF="${SUPABASE_PROJECT_REF:-qrhzjfymzbqsiggfzwqq}"
q="${1:-$(cat)}"

token="${SUPABASE_ACCESS_TOKEN:-}"
if [ -z "$token" ]; then
  if [ -n "${CLAUDE_CODE_REMOTE:-}" ]; then
    token="proxy-injected"
  else
    echo "Falta SUPABASE_ACCESS_TOKEN. Créalo en Supabase → Account → Access Tokens y guárdalo como variable de entorno de tu usuario (ver docs/despachador-local.md)." >&2
    exit 2
  fi
fi

# JSON del cuerpo. Sin depender de Python: en Windows casi nunca está instalado.
json_escape() {
  local s=$1
  s=${s//\\/\\\\}
  s=${s//\"/\\\"}
  s=${s//$'\n'/\\n}
  s=${s//$'\r'/\\r}
  s=${s//$'\t'/\\t}
  s=${s//$'\f'/\\f}
  s=${s//$'\b'/\\b}
  printf '%s' "$s"
}
body="{\"query\": \"$(json_escape "$q")\"}"

printf '%s' "$body" |
  curl -sS --fail-with-body -X POST "https://api.supabase.com/v1/projects/$REF/database/query" \
    -H "Authorization: Bearer $token" \
    -H "Content-Type: application/json" --data-binary @-
echo
