#!/usr/bin/env bash
# Publish a friendly mDNS alias (default jeopardy.local) for this machine's
# LAN address, so party guests get a readable URL instead of a raw IP.
# Runs until Ctrl-C. Usage: scripts/lan-name.sh [name]
set -euo pipefail

NAME="${1:-jeopardy}"

# Same preference order as server/index.js shareUrl(): home-LAN ranges first.
IP=$(hostname -I | tr ' ' '\n' | grep -E '^(192\.168\.|10\.)' | head -1)
IP=${IP:-$(hostname -I | awk '{print $1}')}

if [ -z "$IP" ]; then
  echo "No LAN address found — are you connected to a network?" >&2
  exit 1
fi

echo "Publishing http://${NAME}.local${PORT:+:$PORT}  ->  ${IP}"
echo "(leave this running; Ctrl-C to stop)"
exec avahi-publish -a -R "${NAME}.local" "$IP"
