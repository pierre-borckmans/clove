#!/usr/bin/env bash
# apt-get install for CI runners. A runner sometimes hangs in apt for many
# minutes (a stuck mirror or dpkg trigger), so each try gets a time limit and
# the whole update + install is retried up to three times.
set -euo pipefail

echo 'Acquire::Retries "3"; Acquire::http::Timeout "30"; Acquire::https::Timeout "30";' |
  sudo tee /etc/apt/apt.conf.d/99ci >/dev/null
# man-db rebuilds its index after every install; nothing here reads man pages.
sudo rm -f /var/lib/man-db/auto-update

for try in 1 2 3; do
  if sudo timeout 90 apt-get update -q &&
    sudo env DEBIAN_FRONTEND=noninteractive timeout 180 apt-get install -y -q "$@"; then
    exit 0
  fi
  echo "::warning::apt-get try $try failed or timed out"
  sudo dpkg --configure -a || true
done
echo "::error::apt-get failed three times"
exit 1
