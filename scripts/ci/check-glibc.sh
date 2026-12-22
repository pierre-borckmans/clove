#!/usr/bin/env bash
# Fails when this Linux runner's glibc is newer than Ubuntu 22.04's: what we
# build here would refuse to run on older distributions.
set -euo pipefail
max=2.35
have=$(ldd --version | head -1 | grep -oE '[0-9]+\.[0-9]+$')
if [ "$(printf '%s\n%s\n' "$have" "$max" | sort -V | tail -1)" != "$max" ]; then
  echo "::error::glibc $have on this runner, newer than $max (Ubuntu 22.04): use a 22.04 base image"
  exit 1
fi
echo "glibc $have"
