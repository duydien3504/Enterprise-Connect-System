# ==========================================
# Stage 1: Build Vite + React + TypeScript
# ==========================================
FROM node:22-alpine AS build
WORKDIR /app

# Copy package manifests first to leverage Docker layer cache
COPY package.json package-lock.json ./
RUN npm ci

# Copy source code
COPY . .

# Build-time environment variables (Vite embeds VITE_* at build time)
ARG VITE_API_BASE_URL=https://api.hugonef.id.vn
ARG VITE_SIGNALR_CHAT_HUB=https://api.hugonef.id.vn/hubs/chat
ARG VITE_SIGNALR_CALL_HUB=https://api.hugonef.id.vn/hubs/call
ARG VITE_SIGNALR_REMOTE_HUB=https://api.hugonef.id.vn/hubs/remote

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_SIGNALR_CHAT_HUB=$VITE_SIGNALR_CHAT_HUB \
    VITE_SIGNALR_CALL_HUB=$VITE_SIGNALR_CALL_HUB \
    VITE_SIGNALR_REMOTE_HUB=$VITE_SIGNALR_REMOTE_HUB

RUN npm run build

# ==========================================
# Stage 2: Production Nginx Static Server
# ==========================================
FROM nginx:1.27-alpine AS final

# Remove default nginx config and replace with SPA-optimized config
RUN rm -rf /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static assets from build stage
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]

