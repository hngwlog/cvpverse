# syntax=docker/dockerfile:1

FROM node:22.15.0-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.10.0 --activate

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile --filter @cvpverse/server...

COPY packages/shared ./packages/shared
COPY apps/server ./apps/server

RUN pnpm --filter @cvpverse/shared build && pnpm --filter @cvpverse/server build

FROM node:22.15.0-alpine AS runtime
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    TRUST_PROXY=true \
    COOKIE_SECURE=true

RUN corepack enable && corepack prepare pnpm@10.10.0 --activate

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile --prod --filter @cvpverse/server... \
    && mkdir -p /data \
    && chown -R node:node /app /data

COPY --from=build --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=node:node /app/apps/server/dist ./apps/server/dist
COPY --chown=node:node apps/web/src/game/maps/campus-cvp.json apps/web/src/game/maps/room-c*.json apps/web/src/game/maps/room-l*.json apps/web/src/game/maps/room-pool.json apps/web/src/game/maps/room-s*.json ./apps/web/src/game/maps/

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" >/dev/null || exit 1

CMD ["node", "apps/server/dist/index.js"]
