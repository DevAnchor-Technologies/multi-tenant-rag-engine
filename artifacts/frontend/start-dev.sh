#!/bin/bash
# Starts Vite dev server for the artifact workflow.
# Vite 7+ exits when it receives EOF on stdin (no TTY in workflow context).
# Fix: use a named FIFO to hold stdin open indefinitely.
# Both ends of the FIFO must be opened before either blocks; opening vite
# in the background first, then opening the write end, avoids the deadlock.

cd /home/runner/workspace/artifacts/frontend

FIFO=$(mktemp -u /tmp/vite-stdin-XXXXXX)
mkfifo "$FIFO"

cleanup() {
  exec 3>&- 2>/dev/null || true
  rm -f "$FIFO"
}
trap cleanup EXIT INT TERM

# Launch Vite reading from the FIFO (background so the shell can continue
# and open the write end without deadlocking).
node_modules/.bin/vite --config vite.config.ts --host 0.0.0.0 < "$FIFO" &
VITE_PID=$!

# Open the write end — now both ends are open, Vite unblocks.
# Keeping fd 3 open means Vite never receives EOF on stdin.
exec 3>"$FIFO"

# Block until Vite exits (forwarding the exit code).
wait "$VITE_PID"
