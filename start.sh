#!/usr/bin/env bash
# Start the app on localhost in the background.
#   ./start.sh              dev server with hot reload, live database   (port 5173)
#   ./start.sh --prod       production build served locally            (port 4173)
#   ./start.sh --mock       dev server on a local snapshot, mock/seed.json
#   ./start.sh --port 5200  pick a port
# Stop it with ./stop.sh. Logs: .run/app.log
set -euo pipefail
cd "$(dirname "$0")"

mode=dev
port=""
while [ $# -gt 0 ]; do
  case "$1" in
    --prod) mode=prod ;;
    --mock) mode=mock ;;
    --port) port="${2:?--port needs a number}"; shift ;;
    -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 1 ;;
  esac
  shift
done
[ -n "$port" ] || { [ "$mode" = prod ] && port=4173 || port=5173; }

RUN=.run
PID_FILE="$RUN/app.pid"
LOG="$RUN/app.log"
mkdir -p "$RUN"

if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Already running (PID $(cat "$PID_FILE")) at $(cat "$RUN/app.url" 2>/dev/null || echo 'unknown URL'). Run ./stop.sh first." >&2
  exit 1
fi
rm -f "$PID_FILE" "$RUN/app.url"

if [ ! -x node_modules/.bin/vite ]; then
  echo "Dependencies missing. Run ./install.sh first." >&2
  exit 1
fi
if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $port is already in use. Stop whatever is using it, or pick another: ./start.sh --port 5200" >&2
  exit 1
fi

vite=node_modules/.bin/vite
case "$mode" in
  prod)
    echo "→ Building…"
    npm run build --silent
    cmd=("$vite" preview --port "$port" --strictPort)
    ;;
  mock)
    if [ ! -f mock/seed.json ]; then
      echo 'mock/seed.json not found. Create it as { "golfpool": { "state": …, "scores": … } } with TEST codes only.' >&2
      exit 1
    fi
    export VITE_MOCK_URL=/mock/seed.json
    cmd=("$vite" --port "$port" --strictPort)
    ;;
  *)
    cmd=("$vite" --port "$port" --strictPort)
    ;;
esac

echo "→ Starting ($mode) on port ${port}…"
nohup "${cmd[@]}" >"$LOG" 2>&1 &
pid=$!
echo "$pid" >"$PID_FILE"

url="http://localhost:$port/"
for _ in $(seq 1 60); do
  if ! kill -0 "$pid" 2>/dev/null; then
    rm -f "$PID_FILE"
    other=$(grep -o 'Found another Vite dev process for this project at [^ ]* (PID [0-9]*)' "$LOG" || true)
    if [ -n "$other" ]; then
      echo "✗ A Vite dev server for this project is already running: ${other#*project at }." >&2
      echo "  Vite allows one dev server per project: open that one, stop it, or use ./start.sh --prod." >&2
    else
      echo "✗ The server exited during startup. Last log lines:" >&2
      tail -n 15 "$LOG" >&2
    fi
    exit 1
  fi
  if curl -fsS -o /dev/null "$url" 2>/dev/null; then
    echo "$url" >"$RUN/app.url"
    echo "✓ Running at $url  (PID $pid, mode: $mode)"
    echo "  Logs: $LOG    Stop: ./stop.sh"
    exit 0
  fi
  sleep 0.5
done

echo "✗ Server didn't respond within 30s. Check $LOG, then run ./stop.sh." >&2
exit 1
