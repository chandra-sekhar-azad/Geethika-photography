#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/chandra-sekhar-azad/Geethika-photography.git"
REPO_DIR="${HOME}/repo"
LIVE_DIR="${HOME}/domains/geethikadigitalworld.com/nodejs"
LOCK_FILE="${HOME}/.hostinger-autodeploy.lock"
DEPLOYED_SHA_FILE="${LIVE_DIR}/.deployed_sha"

# Prevent overlapping cron runs
exec 9>"$LOCK_FILE"
flock -n 9 || exit 0

if [ ! -d "${REPO_DIR}/.git" ]; then
  rm -rf "$REPO_DIR"
  git clone --depth 1 --branch main "$REPO_URL" "$REPO_DIR"
  CHANGED_PACKAGES="yes"
else
  cd "$REPO_DIR"
  git fetch --depth 1 origin main --quiet
  REMOTE_SHA=$(git rev-parse origin/main)
  DEPLOYED_SHA=$(cat "$DEPLOYED_SHA_FILE" 2>/dev/null || echo "")
  if [ "$DEPLOYED_SHA" = "$REMOTE_SHA" ]; then
    exit 0
  fi
  if [ -n "$DEPLOYED_SHA" ] && git cat-file -e "${DEPLOYED_SHA}^{commit}" 2>/dev/null; then
    if git diff --name-only "$DEPLOYED_SHA" "$REMOTE_SHA" | grep -qE '^backend/package(-lock)?\.json$'; then
      CHANGED_PACKAGES="yes"
    else
      CHANGED_PACKAGES="no"
    fi
  else
    CHANGED_PACKAGES="yes"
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
  --exclude='.deployed_sha' \
  "${REPO_DIR}/backend/" "${LIVE_DIR}/"

if [ "$CHANGED_PACKAGES" = "yes" ]; then
  cd "$LIVE_DIR"
  npm install --omit=dev --quiet
fi

git -C "$REPO_DIR" rev-parse HEAD > "$DEPLOYED_SHA_FILE"
mkdir -p "${LIVE_DIR}/tmp"
touch "${LIVE_DIR}/tmp/restart.txt"
echo "[$(date -Iseconds)] Deployed $(git -C "$REPO_DIR" rev-parse --short HEAD)"
