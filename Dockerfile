# Image unique de Goodvibes : API, temps réel et site compilé (voir docs/DEPLOIEMENT_VPS.md).
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
# Les dépendances d'abord : une mise à jour du code ne les réinstalle pas.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --prod=false
COPY . .
RUN pnpm build
# Ne garde que ce que le serveur utilise pour tourner.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules \
  && pnpm install --frozen-lockfile --prod --filter @musicover/server

FROM node:22-alpine
WORKDIR /app/apps/server
ENV NODE_ENV=production WEB_DIST_DIR=../web/dist PORT=3000
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/apps/server/package.json ./
COPY --from=build /app/apps/server/node_modules ./node_modules
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/drizzle ./drizzle
COPY --from=build /app/apps/web/dist /app/apps/web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/index.js"]
