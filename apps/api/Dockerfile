# The monorepo's packages ship as TypeScript source (AGENTS.md), so the API
# runs under tsx rather than being compiled to a dist/ that would have to
# rewrite every workspace import.
FROM node:22-alpine AS base
# openssl is not optional: without it Prisma cannot detect which libssl is
# present, falls back to guessing openssl-1.1.x, and generates a query engine
# that dies at boot with "libssl.so.1.1: No such file or directory". Alpine
# ships OpenSSL 3, so with the package present it picks the musl 3.0 engine.
RUN corepack enable && apk add --no-cache libc6-compat openssl
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/db/package.json packages/db/
COPY packages/engine/package.json packages/engine/
COPY packages/data/package.json packages/data/
RUN pnpm install --frozen-lockfile --filter @nutrifree/api... --filter @nutrifree/db...

FROM base AS runner
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/db/node_modules ./packages/db/node_modules
COPY tsconfig.base.json package.json pnpm-workspace.yaml ./
COPY packages/engine packages/engine
COPY packages/data packages/data
COPY packages/db packages/db
COPY apps/api apps/api
RUN pnpm --filter @nutrifree/db exec prisma generate

USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:4000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Apply checked-in migrations before the new instance can serve traffic.
CMD ["sh", "-c", "pnpm --filter @nutrifree/db exec prisma migrate deploy && exec pnpm --filter @nutrifree/api start"]
