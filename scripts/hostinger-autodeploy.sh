#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/chandra-sekhar-azad/Geethika-photography.git"
REPO_DIR="${HOME}/repo"
LIVE_DIR="${HOME}/domains/geethikadigitalworld.com/nodejs"
LOCK_FILE="${HOME}/.hostinger-autodeploy.lock"

# Prevent overlapping cron runs
exec 9>"$LOCK_FILE"
flock -n 9 || exit 0

if [ ! -d "${REPO_DIR}/.git" ]; then
  rm -rf "$REPO_DIR"
  git clone --depth 1 --branch main "$REPO_URL" "$REPO_DIR"
  CHANGED_PACKAGES="yes"
else
  cd "$REPO_DIR"
  LOCAL_SHA=$(git rev-parse HEAD)
  git fetch --depth 1 origin main --quiet
  REMOTE_SHA=$(git rev-parse origin/main)
  if [ "$LOCAL_SHA" = "$REMOTE_SHA" ]; then
    exit 0
  fi
  if git diff --name-only "$LOCAL_SHA" "$REMOTE_SHA" | grep -qE '^backend/package(-lock)?\.json$'; then
    CHANGED_PACKAGES="yes"
  else
    CHANGED_PACKAGES="no"
  fi
  git reset --hard origin/main --quiet
fi

rsync -a --delete \
  --exclude='node_modules' \
  --exclude='uploads' \
  --exclude='.env' \
  --exclude='tmp' \
  --exclude='console.log' \
  --exclude='stderr.log' \
  "${REPO_DIR}/backend/" "${LIVE_DIR}/"

if [ "$CHANGED_PACKAGES" = "yes" ]; then
  cd "$LIVE_DIR"
  npm install --omit=dev --quiet
fi

mkdir -p "${LIVE_DIR}/tmp"
touch "${LIVE_DIR}/tmp/restart.txt"
echo "[$(date -Iseconds)] Deployed $(git -C "$REPO_DIR" rev-parse --short HEAD)"
