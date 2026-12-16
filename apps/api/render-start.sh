#!/bin/sh
# Starts Omniva on Render's free plan (render.yaml): the free plan has no pre-deploy step, so the
# migrations run first; then the worker runs beside the API in the one instance. Each gets a heap
# limit, because they share 512 MB. Render passes its start command without a shell's quoting,
# so the steps live here rather than in render.yaml.
set -e

./node_modules/.bin/prisma migrate deploy

node --max-old-space-size=160 dist/worker.js &
exec node --max-old-space-size=200 dist/main.js
