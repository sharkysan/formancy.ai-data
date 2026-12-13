# The Formancy Data server.
#
# Built from the repository root, because a pnpm workspace package cannot be
# built without its lockfile and its sibling packages:
#
#   docker build -f packages/data-server/Dockerfile -t formancy/data-server .
#
# The same shape as formancy.ai's server image, for the same reasons; the
# comments here say only where it differs.

# ---------------------------------------------------------------- build stage
# Node 22.24.0, the newest 22 and a security release, on Alpine 3.25, at the
# digest of the tag's multi-platform index, read from the registry's
# Docker-Content-Digest on 2026-12-13, as formancy.ai's image (formancy.ai
# 0257). Every Node stage of every image here names this one string, which
# scripts/node-floor.test.mjs holds inside the workspace's floor and to the
# major CI runs (0188).
FROM node:22.24.0-alpine3.25@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS build
WORKDIR /repo

# Node 22.24.0 bundles corepack 0.37.0, which starts the pnpm the root
# package.json pins, where 22.12's failed on npm's signing keys; so nothing is
# installed from the network to run it.
RUN corepack enable pnpm

# Manifests and lockfile first, so a source change does not invalidate the
# dependency layer. Every workspace package the server depends on is listed
# here AND copied in full below; src/dockerfile.test.ts derives that list from
# the dependency graph and fails when this file forgets one.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/data-core/package.json packages/data-core/
COPY packages/data-identity/package.json packages/data-identity/
COPY packages/data-postgres/package.json packages/data-postgres/
COPY packages/data-sqlserver/package.json packages/data-sqlserver/
COPY packages/data-server/package.json packages/data-server/

# --ignore-scripts: nothing the server needs runs a postinstall, and a build
# that runs arbitrary install scripts from the network is supply-chain surface
# for no benefit.
RUN pnpm install --frozen-lockfile --ignore-scripts \
      --filter @formancy/data-server... --filter .

COPY LICENSE.md NOTICE tsconfig.base.json ./
COPY scripts/ scripts/
COPY packages/data-core/ packages/data-core/
COPY packages/data-identity/ packages/data-identity/
COPY packages/data-postgres/ packages/data-postgres/
COPY packages/data-sqlserver/ packages/data-sqlserver/
COPY packages/data-server/ packages/data-server/

RUN pnpm --filter @formancy/data-server... build && node scripts/sync-licenses.mjs

# A self-contained tree, so the runtime stage needs neither pnpm nor the
# repository.
RUN pnpm --filter @formancy/data-server --prod deploy /app

# -------------------------------------------------------------- runtime stage
FROM node:22.24.0-alpine3.25@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS runtime
WORKDIR /app

# Root's, readable by everybody and writable by nobody else: the server's
# user cannot change the code it runs, so a flaw that lets a request write a
# file cannot replace it (0102). The store below is the one place it writes.
COPY --from=build /app /app

# The configuration store's directory, owned by the user the server runs as.
# Docker copies an image directory's owner into a new named volume mounted on
# it; without this one, such a volume is root's and the first publish fails
# (compose.yaml mounts one here as FORMANCY_DATA_STORE_DIR, 0032). No VOLUME
# instruction: an anonymous volume nobody asked for is a surprise, not a
# default.
RUN mkdir -p /var/lib/formancy-data && chown node:node /var/lib/formancy-data

# Unprivileged. The one place the server writes is the configuration volume,
# which the operator mounts and owns.
USER node

ENV NODE_ENV=production \
    PORT=4390

EXPOSE 4390

# The issuer, audience and identity key have no defaults on purpose: a server
# that started accepting tokens from an issuer nobody named would be worse than
# one that refuses to start. See packages/data-server/src/main.ts.

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4390)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.mjs"]
