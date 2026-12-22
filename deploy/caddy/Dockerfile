# syntax=docker/dockerfile:1

# ---------- Frontend build (React 18 + Vite) ----------
FROM node:22-alpine AS web-build
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Caddy: static SPA + /api reverse proxy ----------
FROM caddy:2-alpine
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /web/dist /srv
