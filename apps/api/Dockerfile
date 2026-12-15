# syntax=docker/dockerfile:1
#
# Omniva's API and worker (ADR 0023). One build, two images:
#
#   docker build -f apps/api/Dockerfile --target api    -t omniva-api .
#   docker build -f apps/api/Dockerfile --target worker -t omniva-worker .
#
# Build from the repository root: the API needs the workspace packages beside it. ClamAV runs in
# its own container (deploy/compose.production.yml), so neither image starts or holds clamd.
# The api image also carries the Prisma CLI, which the compose `migrate` service runs
# (`prisma migrate deploy`) before a release goes live.

FROM node:24-bookworm-slim AS build
WORKDIR /omniva
# openssl first: Prisma picks the engine it downloads at install by the OpenSSL it finds.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable
# No terminal in a build: let pnpm replace node_modules when it prunes.
ENV CI=true
COPY . .
# Only the API and the workspace packages it needs: nothing of the web app is installed.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@omniva/api..." \
  && pnpm --filter @omniva/api db:generate \
  && pnpm build:packages \
  && pnpm --filter @omniva/api build \
  # Leave the production dependencies alone: the test runner and compilers stay out of the image.
  && pnpm install --frozen-lockfile --prod --filter "@omniva/api..."

FROM node:24-bookworm-slim AS runtime
# openssl: the Prisma schema engine that applies the migrations needs it.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  # Where the disk file store keeps uploaded files: a named volume in the compose file.
  && mkdir -p /var/lib/omniva/files \
  && chown node:node /var/lib/omniva/files
WORKDIR /omniva
COPY --from=build /omniva/package.json /omniva/pnpm-workspace.yaml /omniva/pnpm-lock.yaml ./
COPY --from=build /omniva/node_modules ./node_modules
COPY --from=build /omniva/packages ./packages
COPY --from=build /omniva/apps/api ./apps/api
ENV NODE_ENV=production
WORKDIR /omniva/apps/api
USER node

FROM runtime AS api
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM runtime AS worker
CMD ["node", "dist/worker.js"]
