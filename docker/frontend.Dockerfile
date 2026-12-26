# Dockerfile for the React + Vite frontend (plain JS, README section 9 layout).
# ASSUMPTION: WP7 is building frontend/ in parallel with:
#   - package.json + package-lock.json (with "build" script outputting dist/)
#   - Vite build-time env vars (confirm exact names once WP7 merges)
# Build from the repository root:
#   docker build -f docker/frontend.Dockerfile -t firstgear/frontend .

FROM node:22-alpine AS build
WORKDIR /workspace/frontend

# Install dependencies (use npm ci when lockfile exists, fallback to npm install).
COPY frontend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY frontend/ ./

# Vite injects VITE_* variables at build time. Adjust names if WP7 chooses different keys.
ARG VITE_AUTH_API_BASE_URL=http://localhost:8081
ARG VITE_API_BASE_URL=http://localhost:8082
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_TINYAI_BASE_URL=http://localhost:8000
ENV VITE_AUTH_API_BASE_URL=${VITE_AUTH_API_BASE_URL} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID} \
    VITE_TINYAI_BASE_URL=${VITE_TINYAI_BASE_URL}

RUN npm run build

FROM nginx:1.27-alpine AS runtime

COPY docker/nginx-frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/frontend/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:80/healthz >/dev/null || exit 1
