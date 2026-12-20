#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-$SCRIPT_DIR/app/.env}"
LOG_DIR="${LOTTRACKER_DAILY_LOG_DIR:-$SCRIPT_DIR/backups/daily-logs}"
SMART_OUT="$LOG_DIR/smart_health.json"
LOG_FILE="$LOG_DIR/health_check.log"

mkdir -p "$LOG_DIR"

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

MODE="alert_if_issues"
if [ "${1:-}" = "--force" ] || [ "${1:-}" = "always" ]; then
  MODE="always"
elif [ "${1:-}" = "--critical-only" ] || [ "${1:-}" = "alert_if_critical" ]; then
  MODE="alert_if_critical"
fi

PORT_VAL="${PORT:-3001}"
BASE_URL="${LOTTRACKER_URL:-http://127.0.0.1:${PORT_VAL}}"

# 1) Collect SMART SSD health JSON snapshot for the root disk (used by both UI & Docker).
detect_root_device() {
  if [ -n "${SMART_DEVICE:-}" ]; then
    echo "$SMART_DEVICE"
    return
  fi
  local src parent
  src="$(findmnt -no SOURCE / 2>/dev/null || true)"
  if [[ "$src" == /dev/* ]]; then
    parent="$(lsblk -no PKNAME "$src" 2>/dev/null | head -n 1 | tr -d '[:space:]')"
    if [ -n "$parent" ]; then
      echo "/dev/${parent}"
      return
    fi
    echo "$src" | sed -E 's/p?[0-9]+$//'
  fi
}

send_telegram_direct() {
  local msg="$1"
  if [ -z "${TELEGRAM_BOT_TOKEN:-}" ] || [ -z "${TELEGRAM_CHAT_ID:-}" ]; then
    return 0
  fi
  curl -sf -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=${msg}" \
    -d "disable_web_page_preview=true" >/dev/null 2>&1 || true
}

DISK_DEV="$(detect_root_device || true)"
if [ -n "$DISK_DEV" ] && command -v smartctl >/dev/null 2>&1; then
  TMP_SMART="${SMART_OUT}.tmp.$$"
  # smartctl returns bitmask exit codes even on valid JSON output, so accept non-zero if JSON is valid
  if sudo -n smartctl -j -a "$DISK_DEV" > "$TMP_SMART" 2>/dev/null || smartctl -j -a "$DISK_DEV" > "$TMP_SMART" 2>/dev/null || [ -s "$TMP_SMART" ]; then
    if head -c 1 "$TMP_SMART" | grep -q '{'; then
      mv "$TMP_SMART" "$SMART_OUT"
      chmod 644 "$SMART_OUT"
    else
      rm -f "$TMP_SMART"
    fi
  else
    rm -f "$TMP_SMART"
  fi
fi

# 2) Trigger Lot Tracker's Backup + SMART + DB Integrity health endpoint.
if [ -z "${BASIC_AUTH_USER:-}" ] || [ -z "${BASIC_AUTH_PASS:-}" ]; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Missing BASIC_AUTH_USER/BASIC_AUTH_PASS in $ENV_FILE" >> "$LOG_FILE"
  exit 1
fi

HTTP_RESP="$(curl -sS -m 20 -w "\n%{http_code}" -X POST \
  -u "${BASIC_AUTH_USER}:${BASIC_AUTH_PASS}" \
  -H "Content-Type: application/json" \
  -d "{\"mode\":\"${MODE}\"}" \
  "${BASE_URL}/api/health/backups" 2>&1)" || {
    ERR_MSG="🚨 Lot Tracker Health Alert ($(hostname)): App at ${BASE_URL} is UNREACHABLE during scheduled health check!"
    echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] App unreachable at ${BASE_URL}" >> "$LOG_FILE"
    send_telegram_direct "$ERR_MSG"
    exit 1
  }

HTTP_CODE="$(echo "$HTTP_RESP" | tail -n 1)"
BODY="$(echo "$HTTP_RESP" | sed '$d')"

if [ "$HTTP_CODE" = "200" ]; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Health check OK (mode=${MODE})" >> "$LOG_FILE"
  echo "Health check completed (HTTP 200, mode=${MODE})"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Health check HTTP ${HTTP_CODE}: ${BODY}" >> "$LOG_FILE"
  echo "Health check returned HTTP ${HTTP_CODE}: ${BODY}" >&2
  # Do not fail cron if Telegram simply isn't configured on a test machine
  if echo "$BODY" | grep -qi "Telegram is not configured"; then
    exit 0
  fi
  exit 1
fi
