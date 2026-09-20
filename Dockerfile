# syntax=docker/dockerfile:1
# Satu image untuk klien dan server. Basis Debian slim, bukan Alpine, karena
# better-sqlite3 adalah modul native: prebuild resmi disediakan untuk glibc,
# sedangkan musl selalu memaksa kompilasi ulang dari source.

FROM node:20-bookworm-slim AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY scripts/ /app/scripts/
COPY shared/ /app/shared/
COPY client/ ./
RUN npm run build

FROM node:20-bookworm-slim AS server-build
WORKDIR /app/server
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY server/package*.json ./
RUN npm ci
COPY scripts/ /app/scripts/
COPY shared/ /app/shared/
COPY server/ ./
RUN npm run build && npm prune --omit=dev

FROM node:20-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/app/data/kuisioner.sqlite
COPY --from=server-build /app/server/dist ./dist
COPY --from=server-build /app/server/node_modules ./node_modules
COPY --from=server-build /app/server/package.json ./package.json
COPY --from=client-build /app/client/dist ./public
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
