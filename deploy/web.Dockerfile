# Both sites, built and served by Caddy. Build from the repository root (compose.yml does).
FROM node:22 AS build
WORKDIR /src
COPY packages packages
RUN cd packages/ui && npm ci && npm run build
COPY apps/public-web apps/public-web
RUN cd apps/public-web && npm ci && npm run build
COPY apps/admin-web apps/admin-web
RUN cd apps/admin-web && npm ci && npm run build

FROM caddy:2.11-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/public-web/dist /srv/public
COPY --from=build /src/apps/admin-web/dist /srv/admin
