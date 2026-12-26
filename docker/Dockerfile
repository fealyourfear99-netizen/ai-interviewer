FROM node:22-bookworm-slim

WORKDIR /app

# Install build tools required for native C++ modules (better-sqlite3)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy package descriptors
COPY package*.json ./

# Build both browser entry points before pruning development tools.
RUN npm ci

# Copy application source code
COPY backend/src ./backend/src
COPY frontend ./frontend
COPY index.html vite.config.ts tsconfig*.json ./
COPY prompts ./prompts
COPY scripts/build-frontend.mjs scripts/incident-maps.mjs ./scripts/
RUN npm run build && npm prune --omit=dev

RUN mkdir /data && chown node:node /data
ENV SQLITE_DATA_PATH=/data/flexhire.db
USER node
ENV PORT=3001
ENV NODE_ENV=production

EXPOSE 3001

CMD ["node", "backend/src/server.js"]
