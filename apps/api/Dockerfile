# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/api/src/config/workspace.ts apps/api/src/config/workspace.ts
RUN pnpm install --frozen-lockfile --filter @silabos/api... --filter @silabos/shared

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @silabos/api build

FROM deps AS production
RUN rm -rf node_modules apps/api/node_modules packages/shared/node_modules apps/api/src/generated \
  && pnpm install --prod --offline --frozen-lockfile --filter @silabos/api... \
  && rm -rf node_modules/.pnpm/next@* node_modules/.pnpm/@next+*

FROM node:24-bookworm-slim AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends poppler-utils \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production API_PORT=8000 PUBLIC_ASSETS_PATH=/app/assets STORAGE_PATH=/data/storage
COPY --from=production /app /app
COPY assets /app/assets
COPY tsconfig.base.json /app/
COPY packages/shared/src /app/packages/shared/src
COPY apps/api/tsconfig.json /app/apps/api/
COPY apps/api/certificados /app/apps/api/certificados
COPY apps/api/scripts /app/apps/api/scripts
COPY --from=build /app/apps/api/src /app/apps/api/src
COPY --from=build /app/apps/api/dist /app/apps/api/dist
RUN mkdir -p /data/storage && chown -R node:node /data
WORKDIR /app/apps/api
USER node
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=10 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.API_PORT||8000)+'/api/v1/session').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]
CMD ["node", "dist/apps/api/src/start.js"]
