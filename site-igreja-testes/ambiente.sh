#!/usr/bin/env bash
# Supabase, Cloudflare, Google e Holyrics simulados, só nesta máquina. Nada é criado em contas reais.
#   ./ambiente.sh subir     cria um banco vazio, aplica o banco.sql e abre o site
#   ./ambiente.sh copiar    leva mudanças do site para o ambiente aberto
#   ./ambiente.sh local     abre o site local, vazio, em http://localhost:8790
#   ./ambiente.sh parar     encerra tudo
# Site: http://localhost:8787   Supabase simulado: http://localhost:54321
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
SITE="${SITE:-$AQUI/../site-igreja}"
TRAB="${TRAB:-/tmp/site-igreja-testes}"
BIN="$TRAB/bin"
PG="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
P_PG=5544 P_AUTH=9999 P_DADOS=3001 P_SUPA=54321 P_SITE=8787 P_GOOGLE=54400 P_LOCAL=8790
SEGREDO=segredo-de-teste-com-mais-de-32-caracteres-000
AUTH_VERSAO=v2.200.0 PGRST_VERSAO=v18.0

psql_teste() { psql -h 127.0.0.1 -p $P_PG -U postgres postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
esperar() { # esperar <nome> <comando...>
  local nome=$1; shift
  for _ in $(seq 60); do "$@" >/dev/null 2>&1 && return; sleep 0.5; done
  echo "$nome não respondeu. Veja $TRAB/$nome.log"; exit 1
}
abrir() { # abrir <nome> <comando...>: roda em segundo plano, num grupo próprio
  local nome=$1; shift
  setsid nohup "$@" >"$TRAB/$nome.log" 2>&1 </dev/null &
  echo $! >"$TRAB/$nome.pid"
}

programas() {
  mkdir -p "$BIN/auth" "$BIN/postgrest"
  [ -x "$BIN/auth/auth" ] || curl -fsSL "https://github.com/supabase/auth/releases/download/$AUTH_VERSAO/auth-$AUTH_VERSAO-x86.tar.gz" | tar xz -C "$BIN/auth"
  [ -x "$BIN/postgrest/postgrest" ] || curl -fsSL "https://github.com/PostgREST/postgrest/releases/download/$PGRST_VERSAO/postgrest-$PGRST_VERSAO-linux-static-x86-64.tar.xz" | tar xJ -C "$BIN/postgrest"
  [ -d "$AQUI/node_modules" ] || (cd "$AQUI" && npm install --no-audit --no-fund)
}

copiar() {
  mkdir -p "$TRAB/site"
  for item in public src supabase wrangler.jsonc package.json; do
    rm -rf "${TRAB:?}/site/$item"; cp -r "$SITE/$item" "$TRAB/site/$item"
  done
  ln -sfn "$AQUI/node_modules" "$TRAB/site/node_modules"
  sed -i "s#\"SUPABASE_URL\": \"[^\"]*\"#\"SUPABASE_URL\": \"http://localhost:$P_SUPA\"#; s#\"SUPABASE_PUBLISHABLE_KEY\": \"[^\"]*\"#\"SUPABASE_PUBLISHABLE_KEY\": \"sb_publishable_teste\"#" "$TRAB/site/wrangler.jsonc"
  sed -i "s#https://\*.supabase.co#http://localhost:$P_SUPA#" "$TRAB/site/public/_headers"
  printf 'SUPABASE_SECRET_KEY=sb_secret_teste\nGOOGLE_SCRIPT=http://localhost:%s\n' "$P_GOOGLE" >"$TRAB/site/.dev.vars"
}

parar_um() {
  [ -f "$TRAB/$1.pid" ] || return 0
  kill -- "-$(cat "$TRAB/$1.pid")" 2>/dev/null || true
  rm -f "$TRAB/$1.pid"
}
parar() {
  for nome in local site vizinhos gateway dados login; do parar_um $nome; done
  [ -d "$TRAB/pg/d" ] && su postgres -c "$PG/pg_ctl -D $TRAB/pg/d -m immediate -w stop" >/dev/null 2>&1 || true
}

subir() {
  programas
  parar
  rm -rf "$TRAB/pg"; mkdir -p "$TRAB/pg"; chown postgres "$TRAB/pg"
  su postgres -c "$PG/initdb -D $TRAB/pg/d -A trust -E UTF8 --locale=C.UTF-8" >/dev/null
  su postgres -c "$PG/pg_ctl -D $TRAB/pg/d -l $TRAB/pg/log -o '-p $P_PG -k $TRAB/pg' -w start" >/dev/null
  psql_teste -f "$AQUI/base.sql"

  export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:$P_PG/postgres?sslmode=disable" \
    GOTRUE_JWT_SECRET=$SEGREDO GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
    GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
    GOTRUE_SITE_URL=http://localhost:$P_SITE API_EXTERNAL_URL=http://localhost:$P_SUPA \
    PORT=$P_AUTH GOTRUE_API_HOST=127.0.0.1 GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
    GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_PASSWORD_MIN_LENGTH=6
  (cd "$BIN/auth" && ./auth migrate >"$TRAB/login.log" 2>&1)
  psql_teste -f "$SITE/supabase/banco.sql" >"$TRAB/banco.log" 2>&1 || { cat "$TRAB/banco.log"; exit 1; }

  (cd "$BIN/auth" && abrir login ./auth serve)
  PGRST_DB_URI="postgres://authenticator@127.0.0.1:$P_PG/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
    PGRST_JWT_SECRET=$SEGREDO PGRST_SERVER_PORT=$P_DADOS abrir dados "$BIN/postgrest/postgrest"
  abrir gateway node "$AQUI/gateway.mjs" $P_SUPA $P_AUTH $P_DADOS $SEGREDO
  copiar
  abrir vizinhos node "$AQUI/vizinhos.mjs" $P_GOOGLE "$TRAB/site"
  (cd "$TRAB/site" && WRANGLER_SEND_METRICS=false abrir site node_modules/.bin/wrangler dev --port $P_SITE)
  esperar login curl -fs --noproxy localhost http://localhost:$P_AUTH/health
  esperar dados curl -fs --noproxy localhost http://localhost:$P_DADOS/ -H 'Accept: application/openapi+json'
  esperar vizinhos curl -fs --noproxy localhost http://localhost:$P_GOOGLE/google
  esperar site curl -fs --noproxy localhost http://localhost:$P_SITE/api/config
  echo "Site: http://localhost:$P_SITE"
}

local_vazio() {
  parar_um local
  rm -rf "$TRAB/local"; mkdir -p "$TRAB/local"
  (cd "$SITE" && tar --exclude=./node_modules --exclude=./dados --exclude=./backups -cf - .) | tar -C "$TRAB/local" -xf -
  curl -fs --noproxy localhost http://localhost:$P_GOOGLE/google >/dev/null 2>&1 || abrir vizinhos node "$AQUI/vizinhos.mjs" $P_GOOGLE "$SITE"
  PORTA=$P_LOCAL GOOGLE_SCRIPT=http://localhost:$P_GOOGLE abrir local node "$TRAB/local/local/servidor.js"
  esperar local curl -fs --noproxy localhost http://localhost:$P_LOCAL/api/config
  echo "Site local: http://localhost:$P_LOCAL"
}

case "${1:-}" in
  subir) subir ;;
  copiar) copiar ;;
  local) local_vazio ;;
  parar) parar ;;
  *) sed -n '2,8p' "$0" ;;
esac
