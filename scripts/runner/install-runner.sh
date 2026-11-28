#!/usr/bin/env bash
# Install Franco's GitHub Actions runner on an Ubuntu 24.04 ARM64 VM.
#
# Usage:
#   read -rsp "GitHub runner registration token: " REG_TOKEN; echo
#   export REG_TOKEN
#   sudo --preserve-env=REG_TOKEN ./scripts/runner/install-runner.sh franco-heavy,vm-juhi
#
# The registration token is read only from REG_TOKEN. It is never printed.
# Re-running the script is safe: completed stages are detected and skipped.

set -Eeuo pipefail

RUNNER_VERSION="2.338.1"
RUNNER_TARBALL="actions-runner-linux-arm64-${RUNNER_VERSION}.tar.gz"
RUNNER_URL="https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/${RUNNER_TARBALL}"
RUNNER_SHA256="475e0c149fd3b611610127b9664ba5bacf5c6928795cc448ab520bb5f324bede"
REPO_URL="${REPO_URL:-https://github.com/SnJTwoTales/franco}"
RUNNER_USER="ghrunner"
RUNNER_HOME="/home/${RUNNER_USER}"
RUNNER_DIR="/opt/actions-runner"
RUNNER_NAME="${RUNNER_NAME:-franco-$(hostname -s)}"
CLEANUP_SCRIPT="/usr/local/bin/franco-runner-cleanup"
CLEANUP_SERVICE="/etc/systemd/system/franco-runner-cleanup.service"
CLEANUP_TIMER="/etc/systemd/system/franco-runner-cleanup.timer"

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

install_disk_cleanup() {
  printf 'Installing weekly Docker/log cleanup timer...\n'

  cat > "$CLEANUP_SCRIPT" <<EOF
#!/usr/bin/env bash
set -Eeuo pipefail
/usr/bin/docker system prune -af --volumes
if [[ -d "${RUNNER_DIR}/_diag" ]]; then
  find "${RUNNER_DIR}/_diag" -type f -mmin +20160 -delete
  find "${RUNNER_DIR}/_diag" -mindepth 1 -type d -empty -delete
fi
EOF
  chmod 0755 "$CLEANUP_SCRIPT"

  cat > "$CLEANUP_SERVICE" <<'EOF'
[Unit]
Description=Clean unused Docker data and old GitHub Actions runner logs
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/franco-runner-cleanup
EOF

  cat > "$CLEANUP_TIMER" <<'EOF'
[Unit]
Description=Run Franco runner disk cleanup weekly

[Timer]
OnCalendar=Sun 03:30
Persistent=true
RandomizedDelaySec=30m
Unit=franco-runner-cleanup.service

[Install]
WantedBy=timers.target
EOF

  chmod 0644 "$CLEANUP_SERVICE" "$CLEANUP_TIMER"
  systemctl daemon-reload
  systemctl enable --now franco-runner-cleanup.timer
}

if [[ $# -eq 0 ]]; then
  fail "Pass at least one runner label, e.g. franco-heavy,vm-juhi"
fi

labels_joined="$(IFS=,; printf '%s' "$*")"
RUNNER_LABELS="$(printf '%s' "$labels_joined" | tr -d '[:space:]')"
[[ -n "$RUNNER_LABELS" ]] || fail "Runner labels are empty"

if [[ "$(uname -m)" != "aarch64" && "$(uname -m)" != "arm64" ]]; then
  fail "This installer is for Ubuntu ARM64 only; found $(uname -m)"
fi

if [[ -r /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  [[ "${ID:-}" == "ubuntu" ]] || fail "This installer is for Ubuntu only; found ${ID:-unknown}"
else
  fail "Cannot identify the operating system (/etc/os-release missing)"
fi

if [[ $EUID -ne 0 ]]; then
  fail "Run this installer with sudo from your normal login account"
fi

if [[ -z "${SUDO_USER:-}" || "${SUDO_USER}" == "root" ]]; then
  fail "Run this installer with sudo from your normal login account; do not use a root shell"
fi

id "$SUDO_USER" >/dev/null 2>&1 || fail "Login user ${SUDO_USER} does not exist"

export DEBIAN_FRONTEND=noninteractive

printf 'Installing base packages...\n'
apt-get update
apt-get install -y ca-certificates curl gnupg sudo tar

if ! id "$RUNNER_USER" >/dev/null 2>&1; then
  printf 'Creating unprivileged runner user %s...\n' "$RUNNER_USER"
  useradd --create-home --home-dir "$RUNNER_HOME" --shell /bin/bash "$RUNNER_USER"
fi

install -d -o "$RUNNER_USER" -g "$RUNNER_USER" "$RUNNER_HOME"
install -d -o "$RUNNER_USER" -g "$RUNNER_USER" "$RUNNER_DIR"

if ! command -v docker >/dev/null 2>&1; then
  printf 'Installing Docker...\n'
  curl -fsSL https://get.docker.com | sh
fi

systemctl enable docker
systemctl start docker
usermod -aG docker "$RUNNER_USER"
install_disk_cleanup

if [[ ! -x "$RUNNER_DIR/run.sh" || ! -f "$RUNNER_DIR/bin/Runner.Listener.dll" ]]; then
  tmpdir="$(mktemp -d)"
  trap 'rm -rf "$tmpdir"' EXIT
  tarball_path="${tmpdir}/${RUNNER_TARBALL}"

  printf 'Downloading GitHub Actions runner %s...\n' "$RUNNER_VERSION"
  curl -fsSL "$RUNNER_URL" -o "$tarball_path"
  printf '%s  %s\n' "$RUNNER_SHA256" "$tarball_path" | sha256sum --check --strict -

  printf 'Extracting runner...\n'
  tar -xzf "$tarball_path" -C "$RUNNER_DIR"
  chown -R "$RUNNER_USER:$RUNNER_USER" "$RUNNER_DIR"
  rm -rf "$tmpdir"
  trap - EXIT
else
  printf 'GitHub Actions runner files already present; skipping download.\n'
  chown -R "$RUNNER_USER:$RUNNER_USER" "$RUNNER_DIR"
fi

if [[ -x "$RUNNER_DIR/bin/installdependencies.sh" ]]; then
  printf 'Installing GitHub Actions runner system dependencies...\n'
  (cd "$RUNNER_DIR" && ./bin/installdependencies.sh)
fi

if [[ ! -f "$RUNNER_DIR/.runner" ]]; then
  [[ -n "${REG_TOKEN:-}" ]] || fail "REG_TOKEN is required to register a new runner"
  printf 'Registering runner %s with labels %s...\n' "$RUNNER_NAME" "$RUNNER_LABELS"
  (
    cd "$RUNNER_DIR"
    sudo --user="$RUNNER_USER" --set-home ./config.sh \
      --url "$REPO_URL" \
      --token "$REG_TOKEN" \
      --name "$RUNNER_NAME" \
      --labels "$RUNNER_LABELS" \
      --work "_work" \
      --unattended \
      --replace
  )
  unset REG_TOKEN
else
  printf 'Runner is already registered; skipping registration.\n'
fi

printf 'Installing/starting the runner systemd service...\n'
if ! (cd "$RUNNER_DIR" && ./svc.sh status >/dev/null 2>&1); then
  (cd "$RUNNER_DIR" && ./svc.sh install "$RUNNER_USER")
fi
(cd "$RUNNER_DIR" && ./svc.sh start) || true

systemctl enable docker >/dev/null
systemctl is-active --quiet franco-runner-cleanup.timer
(cd "$RUNNER_DIR" && ./svc.sh status)
docker version >/dev/null
printf 'Runner installed as %s; Docker is enabled at boot and the runner service is running.\n' "$RUNNER_NAME"
printf 'Weekly disk cleanup is active via franco-runner-cleanup.timer.\n'
printf 'GitHub adds the self-hosted, Linux, and ARM64 labels automatically; custom labels: %s\n' "$RUNNER_LABELS"
