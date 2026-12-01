#!/usr/bin/env bash
# Rasta AI — ma'lumotlarni zaxiralash (deployment hostida, Docker bilan).
#
# Zaxiralaydi:
#   - rasta-catalog (Qdrant, lokal rejim) va rasta-accounts (SQLite) — backend qisqa
#     to'xtatilgan holda, aks holda yozilayotgan baza chala nusxalanishi mumkin
#   - rasta-images (katalog rasmlari), rasta-archive (tahlil qilingan mijoz rasmlari),
#     caddy-data (TLS sertifikatlari) — faqat qo'shiladigan fayllar, ishlab turganda olinadi
#   - PostgreSQL (compose'dagi `postgres` servisi ishlayotgan bo'lsa) — pg_dump
#
# Foydalanish (loyiha papkasidan, docker-compose.yml yonida):
#   bash scripts/backup.sh                    # ./backups/<sana> ichiga
#   BACKUP_DIR=/mnt/disk bash scripts/backup.sh
#   KEEP_DAYS=14 bash scripts/backup.sh       # 14 kundan eski zaxiralarni o'chiradi
#   RASTA_BACKUP_STOP=0 bash scripts/backup.sh  # backend'ni to'xtatmaslik (tavsiya etilmaydi)
#
# Zaxirani serverdan tashqariga (boshqa disk / bulut) ham nusxalang: bitta diskdagi
# zaxira disk buzilganda yordam bermaydi. Tiklash bo'yicha ko'rsatmalar oxirida chiqadi.
set -euo pipefail

ALPINE="alpine:3.20"
TS="$(date +%Y-%m-%d_%H%M%S)"
ROOT="${BACKUP_DIR:-./backups}"
mkdir -p "$ROOT/$TS"
OUT="$(cd "$ROOT/$TS" && pwd)"
PROJECT="${COMPOSE_PROJECT_NAME:-$(basename "$(pwd)" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')}"
echo "[+] Zaxira papkasi: $OUT (compose loyihasi: $PROJECT)"

backup_volume() {
  local name="$1" vol="${PROJECT}_$1"
  if ! docker volume inspect "$vol" >/dev/null 2>&1; then
    echo "[!] Volume topilmadi ($vol) — o'tkazib yuborildi"
    return 0
  fi
  echo "[+] Volume zaxiralanmoqda: $vol"
  docker run --rm -v "${vol}:/data:ro" -v "${OUT}:/backup" \
    "$ALPINE" tar czf "/backup/${name}.tgz" -C /data .
}

# --- Bazalar: backend to'xtatilgan holda (odatda bir necha soniya) ---
STOPPED=0
restart_backend() {
  if [ "$STOPPED" = 1 ]; then
    echo "[+] Backend qayta ishga tushirilmoqda"
    docker compose start backend >/dev/null
    STOPPED=0
  fi
}
trap restart_backend EXIT
if [ "${RASTA_BACKUP_STOP:-1}" = 1 ] && [ -n "$(docker compose ps -q backend 2>/dev/null)" ]; then
  echo "[+] Backend vaqtincha to'xtatilmoqda (izchil nusxa uchun)"
  docker compose stop backend >/dev/null
  STOPPED=1
fi
backup_volume "rasta-catalog"
backup_volume "rasta-accounts"
restart_backend

# --- Fayllar: ishlab turganda ---
backup_volume "rasta-images"
backup_volume "rasta-archive"
backup_volume "caddy-data"

# --- PostgreSQL (ixtiyoriy — compose.postgres.yml bilan ishlayotgan bo'lsa) ---
PG="$(docker compose ps -q postgres 2>/dev/null || true)"
if [ -n "$PG" ]; then
  echo "[+] PostgreSQL dump"
  # -t (TTY) ishlatilmaydi: u qator oxirlarini o'zgartirib, dumpni buzadi.
  docker exec "$PG" pg_dump -U "${POSTGRES_USER:-rasta}" -d "${POSTGRES_DB:-rasta}" \
    --format=custom --no-owner > "$OUT/postgres.dump"
  docker exec -i "$PG" pg_restore --list < "$OUT/postgres.dump" >/dev/null \
    || { echo "[x] PostgreSQL dumpi o'qilmadi: $OUT/postgres.dump"; exit 1; }
else
  echo "[i] PostgreSQL servisi topilmadi — SQLite rejimi (rasta-accounts volume'da)"
fi

if [ -n "${KEEP_DAYS:-}" ]; then
  echo "[+] ${KEEP_DAYS} kundan eski zaxiralar o'chirilmoqda: $ROOT"
  find "$ROOT" -mindepth 1 -maxdepth 1 -type d -mtime "+${KEEP_DAYS}" -exec rm -rf {} +
fi

echo "[✓] Zaxira tayyor: $OUT"
ls -lh "$OUT"

cat <<EOF

--- TIKLASH (restore) ---
Avval servislarni to'xtating:  docker compose stop backend
Volume (masalan katalog; boshqalari ham xuddi shunday):
  docker run --rm -v ${PROJECT}_rasta-catalog:/data -v "${OUT}":/backup $ALPINE \\
    sh -c "find /data -mindepth 1 -delete && tar xzf /backup/rasta-catalog.tgz -C /data"
PostgreSQL:
  docker exec -i \$(docker compose ps -q postgres) \\
    pg_restore -U rasta -d rasta --clean --if-exists --no-owner < "${OUT}/postgres.dump"
Keyin:  docker compose start backend
Tiklashni vaqti-vaqti bilan sinov serverida tekshirib turing.
EOF
