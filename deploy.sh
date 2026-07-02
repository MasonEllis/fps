#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REMOTE_HOST="${REMOTE_HOST:-mellis.io}"
REMOTE_DIR="/opt/arena-fps"

# shellcheck source=deploy/ssh-auth.sh
source "${SCRIPT_DIR}/deploy/ssh-auth.sh"
deploy_parse_password_arg "$@"
if [ $# -gt 0 ] && [ -z "${DEPLOY_PASSWORD}" ]; then
  DEPLOY_PASSWORD="$1"
fi
deploy_read_password "${REMOTE_HOST}"
deploy_ssh_auth_setup "${DEPLOY_PASSWORD}"
trap deploy_ssh_auth_teardown EXIT

echo "Deploying to ${REMOTE_HOST}:${REMOTE_DIR}/"
deploy_ssh "${REMOTE_HOST}" "sudo mkdir -p ${REMOTE_DIR} && sudo chown mason:mason ${REMOTE_DIR}"
deploy_scp -r \
  "${SCRIPT_DIR}/server" \
  "${SCRIPT_DIR}/public" \
  "${SCRIPT_DIR}/shared" \
  "${SCRIPT_DIR}/package.json" \
  "${SCRIPT_DIR}/package-lock.json" \
  "${REMOTE_HOST}:${REMOTE_DIR}/"

deploy_scp "${SCRIPT_DIR}/ops/mellis.io.conf" "${REMOTE_HOST}:/tmp/mellis.io.conf"

deploy_ssh "${REMOTE_HOST}" bash -s <<EOF
set -euo pipefail
cd "${REMOTE_DIR}"
npm ci --omit=dev

NODE_BIN="\$(command -v node)"
if [ -z "\${NODE_BIN}" ] || [ ! -x "\${NODE_BIN}" ]; then
  echo "ERROR: node not found on server. Install Node.js for user mason." >&2
  exit 1
fi

sudo tee /etc/systemd/system/arena-fps.service > /dev/null <<UNIT
[Unit]
Description=Arena FPS multiplayer game server
After=network.target

[Service]
Type=simple
User=mason
Group=mason
WorkingDirectory=${REMOTE_DIR}
Environment=PORT=3002
Environment=NODE_ENV=production
ExecStart=\${NODE_BIN} ${REMOTE_DIR}/server/index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable arena-fps
sudo systemctl restart arena-fps

sleep 2
if ! systemctl is-active --quiet arena-fps; then
  echo "ERROR: arena-fps failed to start" >&2
  sudo journalctl -u arena-fps -n 30 --no-pager >&2
  exit 1
fi
if ! curl -fsS http://127.0.0.1:3002/ >/dev/null; then
  echo "ERROR: arena-fps is not responding on port 3002" >&2
  sudo journalctl -u arena-fps -n 30 --no-pager >&2
  exit 1
fi

sudo cp /tmp/mellis.io.conf /etc/nginx/sites-enabled/mellis.io
sudo nginx -t
sudo systemctl reload nginx

if ! curl -fsS "https://${REMOTE_HOST}/fps/" >/dev/null; then
  echo "ERROR: nginx proxy check failed for https://${REMOTE_HOST}/fps/" >&2
  exit 1
fi
EOF

echo "Deploy complete: https://${REMOTE_HOST}/fps/"
