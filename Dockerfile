# Production Dockerfile for Google Cloud Run (Express + Node 22 + node:sqlite + Vite SPA)
FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY index.html tsconfig.json vite.config.ts metadata.json ./
COPY src ./src
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/app/data

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY server ./server

RUN mkdir -p /app/data/uploads && chown -R node:node /app
USER node

EXPOSE 8080
CMD ["node", "server.ts"]
