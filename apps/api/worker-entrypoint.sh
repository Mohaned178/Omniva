#!/bin/sh
# Starts ClamAV, keeps its signatures current, waits until it answers, then runs the worker,
# which scans every upload through it and holds files back while it is down.
set -eu

# Signatures are fetched fresh at each start, then checked for updates twelve times a day.
freshclam --stdout
freshclam --daemon --checks=12
clamd

attempt=0
until node -e "
  const socket = require('node:net').connect(3310, '127.0.0.1', () => socket.end('PING\n'));
  let answer = '';
  socket.on('data', (chunk) => (answer += chunk));
  socket.on('close', () => process.exit(answer.trim() === 'PONG' ? 0 : 1));
  socket.on('error', () => process.exit(1));
" 2>/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 120 ]; then
    echo "ClamAV did not start"
    exit 1
  fi
  sleep 2
done

exec node dist/worker.js
