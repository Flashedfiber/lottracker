#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PG_CONTAINER="${PG_CONTAINER:-lottracker-pg}"
PG_USER="${PG_USER:-lottracker}"
PG_DB="${PG_DB:-lottracker}"
BACKUP_DIR="${BACKUP_DIR:-$SCRIPT_DIR/backups/daily-logs}"

# Default to yesterday so a 12:00 AM (00:00) scheduled run exports the day that just finished.
ARG="${1:-yesterday}"
if [ "$ARG" = "yesterday" ]; then
  TARGET_DATE="$(date -d "yesterday" +%Y-%m-%d)"
elif [ "$ARG" = "today" ]; then
  TARGET_DATE="$(date +%Y-%m-%d)"
elif [[ "$ARG" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  TARGET_DATE="$ARG"
else
  echo "Usage: $0 [yesterday|today|YYYY-MM-DD]" >&2
  exit 1
fi

# Detect host timezone so midnight boundaries match local time.
if command -v timedatectl >/dev/null 2>&1; then
  TZ_NAME="$(timedatectl show -p Timezone --value 2>/dev/null || true)"
else
  TZ_NAME=""
fi
if [ -z "$TZ_NAME" ]; then
  TZ_NAME="$(date +%:z)"
fi

if command -v podman >/dev/null 2>&1; then
  CONTAINER_CMD="podman"
elif command -v docker >/dev/null 2>&1; then
  CONTAINER_CMD="docker"
else
  echo "Error: neither podman nor docker found in PATH." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/changes_${TARGET_DATE}.txt"
TMP_FILE="${OUT_FILE}.tmp.$$"
LOG_FILE="$BACKUP_DIR/export.log"

cleanup() {
  rm -f "$TMP_FILE"
}
trap cleanup EXIT

run_psql() {
  "$CONTAINER_CMD" exec -i "$PG_CONTAINER" \
    psql -U "$PG_USER" -d "$PG_DB" -q -v ON_ERROR_STOP=1 -t -A -F $'\t' \
    -c "SET TIME ZONE '${TZ_NAME}';" \
    -c "$1"
}

TOTAL_COUNT="$(run_psql "SELECT count(*) FROM change_logs WHERE created_at::date = DATE '${TARGET_DATE}';" | tail -n 1 | tr -d '[:space:]')"
EXPORTED_AT="$(date '+%Y-%m-%d %H:%M:%S %Z (%z)')"

{
  echo "========================================================================"
  echo "LOT TRACKER — DAILY CHANGE LOG"
  echo "Date     : ${TARGET_DATE} (${TZ_NAME})"
  echo "Exported : ${EXPORTED_AT}"
  echo "Changes  : ${TOTAL_COUNT}"
  echo "========================================================================"
  echo ""

  if [ "${TOTAL_COUNT:-0}" -eq 0 ]; then
    echo "No changes recorded on ${TARGET_DATE}."
    echo ""
  else
    echo "Summary by Action:"
    run_psql "
      SELECT action, count(*)
      FROM change_logs
      WHERE created_at::date = DATE '${TARGET_DATE}'
      GROUP BY action
      ORDER BY action;
    " | while IFS=$'\t' read -r action cnt; do
      [ -z "$action" ] && continue
      printf "  - %-22s : %s\n" "$action" "$cnt"
    done

    echo ""
    echo "Summary by Person:"
    run_psql "
      SELECT
        CASE
          WHEN actor_name IS NOT NULL AND actor_username IS NOT NULL THEN actor_name || ' (@' || actor_username || ')'
          WHEN actor_username IS NOT NULL THEN '@' || actor_username
          WHEN actor_name IS NOT NULL THEN actor_name
          ELSE 'System'
        END AS person,
        count(*)
      FROM change_logs
      WHERE created_at::date = DATE '${TARGET_DATE}'
      GROUP BY 1
      ORDER BY count(*) DESC, 1;
    " | while IFS=$'\t' read -r person cnt; do
      [ -z "$person" ] && continue
      printf "  - %-22s : %s\n" "$person" "$cnt"
    done

    echo ""
    echo "------------------------------------------------------------------------"
    echo "DETAILED LOG (chronological)"
    echo "------------------------------------------------------------------------"
    echo ""

    idx=0
    run_psql "
      SELECT to_char(created_at, 'HH24:MI:SS'),
             action,
             CASE
               WHEN actor_name IS NOT NULL AND actor_username IS NOT NULL THEN actor_name || ' (@' || actor_username || ')'
               WHEN actor_username IS NOT NULL THEN '@' || actor_username
               WHEN actor_name IS NOT NULL THEN actor_name
               ELSE 'System'
             END AS person,
             entity_type,
             COALESCE(entity_ref, ''),
             replace(replace(summary, E'\r', ' '), E'\n', ' ')
      FROM change_logs
      WHERE created_at::date = DATE '${TARGET_DATE}'
      ORDER BY created_at ASC, id ASC;
    " | while IFS=$'\t' read -r ts action person entity_type entity_ref summary; do
      [ -z "$ts" ] && continue
      idx=$((idx + 1))
      if [ -n "$entity_ref" ]; then
        echo "[${idx}] ${ts} | ${action} | by ${person} | ${entity_type} | ${entity_ref}"
      else
        echo "[${idx}] ${ts} | ${action} | by ${person} | ${entity_type}"
      fi
      echo "    ${summary}"
      echo ""
    done
  fi
} > "$TMP_FILE"

mv "$TMP_FILE" "$OUT_FILE"
echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] Exported ${OUT_FILE} (${TOTAL_COUNT} changes)" >> "$LOG_FILE"
echo "Exported ${OUT_FILE} (${TOTAL_COUNT} changes)"
