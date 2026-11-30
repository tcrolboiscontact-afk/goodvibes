# Alternative au build natif Render : image unique (API + front compilé).
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --prod=false && pnpm build

FROM node:22-alpine
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production WEB_DIST_DIR=../web/dist
COPY --from=build /app /app
EXPOSE 3000
CMD ["pnpm", "start"]
