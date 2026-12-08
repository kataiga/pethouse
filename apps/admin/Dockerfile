# syntax=docker/dockerfile:1
#
# Build from the repository root, because the workspace lockfile and the API client live there:
#   docker build -f apps/admin/Dockerfile -t pethouse-admin .
#
# Static files served by nginx. The reverse proxy in front routes `/api` to the API on the same
# host, so the bundle calls relative URLs and is the same image in every environment.

ARG NODE_IMAGE=node:22-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine

# --- 1. Build, on the builder's own platform: the output is plain files, the same for every target --
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
# Every workspace manifest is required for `npm ci` to accept the lockfile; only the admin's
# dependencies get installed.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/admin/package.json apps/admin/
COPY packages/api-client/package.json packages/api-client/
RUN npm ci --workspace @pethouse/admin
COPY packages/api-client packages/api-client
COPY apps/admin apps/admin
RUN npm run build --workspace @pethouse/admin

# --- 2. Serve, as nginx's unprivileged user on port 8080 ---------------------------------------------
FROM ${NGINX_IMAGE} AS runtime
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
