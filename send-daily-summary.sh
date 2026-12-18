#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-$SCRIPT_DIR/app/.env}"

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

TARGET_DATE="${1:-$(date +%Y-%m-%d)}"
PORT_VAL="${PORT:-3001}"
BASE_URL="${LOTTRACKER_URL:-http://127.0.0.1:${PORT_VAL}}"

if [ -z "${TELEGRAM_BOT_TOKEN:-}" ] || [ -z "${TELEGRAM_CHAT_ID:-}" ]; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set in $ENV_FILE" >&2
  exit 0
fi

if [ -z "${BASIC_AUTH_USER:-}" ] || [ -z "${BASIC_AUTH_PASS:-}" ]; then
  echo "Error: BASIC_AUTH_USER / BASIC_AUTH_PASS missing in $ENV_FILE" >&2
  exit 1
fi

# Compute JS-compatible timezone offset (minutes behind UTC, e.g., IST +05:30 -> -330).
TZ_SIGN="$(date +%z | cut -c1)"
TZ_HH="$(date +%z | cut -c2-3)"
TZ_MM="$(date +%z | cut -c4-5)"
TZ_TOTAL=$((10#$TZ_HH * 60 + 10#$TZ_MM))
if [ "$TZ_SIGN" = "+" ]; then
  JS_TZ=$((-TZ_TOTAL))
else
  JS_TZ=$((TZ_TOTAL))
fi

LOG_DIR="$SCRIPT_DIR/backups/daily-logs"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/telegram_summary.log"

RESP="$(curl -sS -w "\n%{http_code}" -X POST \
  -u "${BASIC_AUTH_USER}:${BASIC_AUTH_PASS}" \
  -H "Content-Type: application/json" \
  -d "{\"date\":\"${TARGET_DATE}\",\"tz\":${JS_TZ}}" \
  "${BASE_URL}/api/summary/daily")"

HTTP_CODE="$(echo "$RESP" | tail -n 1)"
BODY="$(echo "$RESP" | sed '$d')"

if [ "$HTTP_CODE" = "200" ]; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Sent Telegram EOD summary for ${TARGET_DATE}" >> "$LOG_FILE"
  echo "Sent Telegram EOD summary for ${TARGET_DATE}"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Failed (${HTTP_CODE}) for ${TARGET_DATE}: ${BODY}" >> "$LOG_FILE"
  echo "Failed (${HTTP_CODE}): ${BODY}" >&2
  exit 1
fi
