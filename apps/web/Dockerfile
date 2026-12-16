# syntax=docker/dockerfile:1
#
# Omniva's web app (ADR 0019, ADR 0023): the Next.js standalone server, which never touches user
# data. Build from the repository root:
#
#   docker build -f apps/web/Dockerfile -t omniva-web .
#
# NEXT_PUBLIC_API_URL is left unset on purpose: the browser calls the API at the same origin
# (`/v1`, routed by Caddy), so one image serves staging and production alike.

FROM node:26-bookworm-slim AS build
WORKDIR /omniva
RUN corepack enable
COPY . .
# --ignore-scripts: the root's postinstall generates the API's Prisma client, which this image
# does not install, and no web dependency needs a build script.
ENV NEXT_TELEMETRY_DISABLED=1 CI=true OMNIVA_STANDALONE=true
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --filter "@omniva/web..." \
  && pnpm build:packages \
  && pnpm --filter @omniva/web build

FROM node:26-bookworm-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /omniva
# The standalone server and the workspace code it traced, then the files it does not copy itself.
COPY --from=build --chown=node:node /omniva/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /omniva/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /omniva/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
