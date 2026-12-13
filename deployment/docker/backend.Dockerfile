FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates postgresql-client && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
COPY packages/types/package.json packages/types/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN DATABASE_URL=postgresql://build:unused@127.0.0.1:1/build pnpm --filter backend prisma:generate
RUN pnpm --filter @shared/types build && pnpm --filter backend build
RUN mkdir -p apps/backend/storage && chown -R node:node apps/backend/storage
ENV NODE_ENV=production
WORKDIR /app/apps/backend
USER node
EXPOSE 3000
CMD ["node", "../../deployment/docker/start-backend.cjs"]
