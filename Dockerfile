# Панель: сборка на node, отдача через caddy. Внутри образа только готовые файлы.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 8080
ENV XDG_DATA_HOME=/tmp XDG_CONFIG_HOME=/tmp
USER 65534:65534
