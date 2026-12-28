FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci
COPY . .
RUN npm run upstream:build && npm run build && node scripts/build-server-release.mjs

FROM node:24-bookworm-slim AS runtime
ARG VERSION=0.0.0
LABEL org.opencontainers.image.title="OnlineBGClient 服务器版"
LABEL org.opencontainers.image.version="${VERSION}"
LABEL org.opencontainers.image.source="https://github.com/XYXBlAcG/OnlineBGClient"
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_ROOT=/data \
    STATIC_ROOT=/srv/web
WORKDIR /srv
COPY --from=build /app/artifacts/server/server ./server
COPY --from=build /app/artifacts/server/web ./web
COPY --from=build /app/LICENSE /app/THIRD-PARTY-NOTICES.md ./
RUN mkdir -p /data && chown -R node:node /data /srv
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["node", "server/main.mjs"]
