#!/usr/bin/env bash
# Stop the server started by ./start.sh (only that one).
set -uo pipefail
cd "$(dirname "$0")"

PID_FILE=.run/app.pid
if [ ! -f "$PID_FILE" ]; then
  echo "Nothing to stop (no server started by ./start.sh)."
  exit 0
fi
pid=$(cat "$PID_FILE")

# Make sure the PID still belongs to our vite process before touching it.
if ! kill -0 "$pid" 2>/dev/null || ! ps -p "$pid" -o command= | grep -q "vite"; then
  echo "Server already stopped."
  rm -f "$PID_FILE" .run/app.url
  exit 0
fi

kill "$pid"
for _ in $(seq 1 20); do
  kill -0 "$pid" 2>/dev/null || break
  sleep 0.25
done
if kill -0 "$pid" 2>/dev/null; then
  echo "Server didn't exit; forcing it."
  kill -9 "$pid" 2>/dev/null || true
fi
rm -f "$PID_FILE" .run/app.url
echo "✓ Stopped (PID $pid)."
