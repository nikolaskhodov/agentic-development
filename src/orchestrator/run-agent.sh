#!/usr/bin/env bash
# Usage: run-agent.sh [--no-tmp-mounts|--home-mounts] <command...>
#   --no-tmp-mounts  Skip copying and mounting credentials entirely
#   --home-mounts    Mount credentials directly from home folder (no temp copy)
set -euo pipefail

NO_TMP_MOUNTS=false
HOME_MOUNTS=false
if [[ "${1:-}" == "--no-tmp-mounts" ]]; then
  NO_TMP_MOUNTS=true
  shift
elif [[ "${1:-}" == "--home-mounts" ]]; then
  HOME_MOUNTS=true
  shift
fi

WORKSPACE=$(pwd)
UIDGID="$(id -u):$(id -g)"
IMAGE="ai-cli"

VOLUME_ARGS=(-v "$WORKSPACE:/workspace")

HOME_DIR="${HOME:-/root}"

if [[ "$NO_TMP_MOUNTS" == false ]]; then
  [ -d "$HOME_DIR/.gemini" ]      && VOLUME_ARGS+=(-v "$HOME_DIR/.gemini:/tmp/.gemini")
  [ -f "$HOME_DIR/.claude.json" ] && VOLUME_ARGS+=(-v "$HOME_DIR/.claude.json:/tmp/.claude.json")
  [ -f "$HOME_DIR/.claude" ] && VOLUME_ARGS+=(-v "$HOME_DIR/.claude:/tmp/.claude")
else
  TMPDIR_PATH=$(mktemp -d)
  cleanup() { rm -rf "$TMPDIR_PATH"; }
  trap cleanup EXIT

  [ -d "$HOME_DIR/.gemini" ]      && cp -r "$HOME_DIR/.gemini"      "$TMPDIR_PATH/.gemini"
  [ -f "$HOME_DIR/.claude.json" ] && cp    "$HOME_DIR/.claude.json" "$TMPDIR_PATH/.claude.json"
  [ -f "$HOME_DIR/.claude" ]      && cp -r "$HOME_DIR/.claude.json" "$TMPDIR_PATH/.claude"

  [ -d "$TMPDIR_PATH/.gemini" ]      && VOLUME_ARGS+=(-v "$TMPDIR_PATH/.gemini:/tmp/.gemini")
  [ -f "$TMPDIR_PATH/.claude.json" ] && VOLUME_ARGS+=(-v "$TMPDIR_PATH/.claude.json:/tmp/.claude.json")
  [ -f "$TMPDIR_PATH/.claude" ] && VOLUME_ARGS+=(-v "$TMPDIR_PATH/.claude.json:/tmp/.claude")
fi


docker run --rm -it \
  -u "$UIDGID" \
  -e HOME=/tmp \
  -w /workspace \
  "${VOLUME_ARGS[@]}" \
  "$IMAGE" \
  "$@"
