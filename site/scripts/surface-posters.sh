#!/usr/bin/env bash
# Refresh the landing page's stills from the full-window map and the final CLI frame.
set -euo pipefail
cd "$(dirname "$0")/../public"
ffmpeg -v error -y -i demos/map.mp4 -vf 'crop=1236:680' -frames:v 1 shots/app-map.png
ffmpeg -v error -y -i casts/new.gif -update 1 shots/cli-new.png
