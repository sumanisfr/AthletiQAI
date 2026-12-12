#!/bin/sh
set -e
PORT="${PORT:-80}"
BACKEND_URL="${BACKEND_URL:-http://backend:4000}"
RESOLVER=$(awk '/^nameserver/{print $2; exit}' /etc/resolv.conf)
case "$RESOLVER" in
  *:*) RESOLVER="[$RESOLVER]" ;;
esac
RESOLVER="${RESOLVER:-127.0.0.11}"
export PORT BACKEND_URL RESOLVER
envsubst '${PORT} ${BACKEND_URL} ${RESOLVER}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf
exec nginx -g 'daemon off;'
