# Omniva's worker, with ClamAV beside it in one image (ADR 0017: "ClamAV inside the worker"),
# so an uploaded file is scanned without ever leaving the instance. Built from the repository
# root: docker build -f apps/api/worker.Dockerfile .
FROM node:24-bookworm-slim AS build
WORKDIR /omniva
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile \
  && pnpm build:packages \
  && pnpm --filter @omniva/api build

FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends clamav-daemon clamav-freshclam ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /run/clamav && chown clamav:clamav /run/clamav \
  # clamd answers on the instance only, never beyond it.
  && sed -i '/^LocalSocket/d;/^TCPSocket/d;/^TCPAddr/d' /etc/clamav/clamd.conf \
  && printf 'TCPSocket 3310\nTCPAddr 127.0.0.1\n' >> /etc/clamav/clamd.conf
WORKDIR /omniva
COPY --from=build /omniva .
ENV NODE_ENV=production CLAMAV_HOST=127.0.0.1 CLAMAV_PORT=3310
WORKDIR /omniva/apps/api
CMD ["sh", "worker-entrypoint.sh"]
