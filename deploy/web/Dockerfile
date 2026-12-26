# The composed stack's web front (0032): the studio and the host page, built
# from this checkout, behind nginx with the data server's /v1/ and /health on
# the same origin. compose.yaml builds it from the repository root:
#
#   docker compose --profile stack up -d --build
#
# Built locally and never published: the studio is private (0024) and the host
# page is an example (0029). It carries LICENSE.md and NOTICE because what it
# serves is this repository's source-available code, and each app's build
# writes THIRD-PARTY-NOTICES.txt beside its index.html for the packages it
# bundles (0046), served with the page.

# ------------------------------------------------------------ manifests stage
# What pnpm reads to install, cut from the whole checkout (less what
# .dockerignore drops). The install below is cached on these files alone, so
# editing a source file, a script or compose.yaml neither reinstalls nor
# leaves another copy of the dependency tree in Docker's build cache. Before
# this stage each such edit left one of 760 MB (`docker buildx du`,
# 2026-10-09, Docker Sandbox VM on Windows 11, where four of them helped fill
# a 9.8 GB Docker disk). Taken by name from the checkout rather than listed by
# package, so a new workspace package cannot be forgotten here.
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS manifests
WORKDIR /repo
COPY . .
RUN find . -type f ! -name package.json ! -name pnpm-lock.yaml ! -name pnpm-workspace.yaml ! -name .npmrc -delete \
 && find . -type d -empty -delete

# ---------------------------------------------------------------- build stage
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /repo

# The server image's line, for its reason: Node 26 ships no corepack, so npm
# installs the pnpm the root package.json pins.
RUN npm install --global pnpm@12.4.2

# --ignore-scripts as in the server image: nothing the two builds need runs an
# install script, and their native bundlers arrive as prebuilt optional
# packages. The two apps' workspace dependencies come from the graph, not from
# a list here.
COPY --from=manifests /repo/ ./
RUN pnpm install --frozen-lockfile --ignore-scripts \
      --filter @formancy/data-studio... --filter @formancy/data-host...

# Their workspace dependencies, then each app at the path nginx serves it
# from. The base is a flag here, not a change to either vite config, so the
# apps' own browser gates keep building them at /.
COPY . .
RUN pnpm --filter "@formancy/data-studio^..." --filter "@formancy/data-host^..." build
RUN pnpm --filter @formancy/data-studio exec vite build --base=/studio/
RUN pnpm --filter @formancy/data-host exec vite build --base=/host/

# -------------------------------------------------------------- runtime stage
# Unprivileged: uid 101, listening on 8080, and on 8081 for the runtime door
# behind Cloudflare (0037), which nothing publishes. An exact release, so a
# rebuild next month serves with the nginx this one was checked against. The
# publisher moved the image to nginx/; nginxinc/ gets no release after 1.30.6.
FROM nginx/nginx-unprivileged:1.31.11-alpine AS runtime

COPY LICENSE.md NOTICE /usr/share/formancy-data/
COPY --from=build /repo/apps/studio/dist/ /usr/share/formancy-data/studio/
COPY --from=build /repo/apps/host/dist/ /usr/share/formancy-data/host/
COPY deploy/web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080 8081
