# Next.js API server (app/api/*) for Cloud Run.
# The mobile app is not built here; it calls this server over HTTPS.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# ponytail: production deps are installed from the lockfile, no dev tools in the image
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/.next ./.next
USER node
EXPOSE 8080
# Cloud Run sets PORT; bind to all interfaces so the container is reachable.
CMD ["sh", "-c", "exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${PORT:-8080}"]
