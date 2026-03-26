#!/usr/bin/env bash
# Usage: run-agent.sh [--no-tmp-mounts|--home-mounts] <command...>
#   --no-tmp-mounts  Skip copying and mounting credentials entirely
#   --home-mounts    Mount credentials directly from home folder (no temp copy)
set -euo pipefail

WORKSPACE=$(pwd)
UIDGID="$(id -u):$(id -g)"
IMAGE="ai-cli"

docker run --rm -it \
  -u "$UIDGID" \
  -e HOME=/home \
  -w /workspace \
  -v "$WORKSPACE:/workspace" \
  --mount type=volume,source=ai-cli-home,target=/home \
  "$IMAGE" \
  "$@"
