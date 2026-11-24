FROM node:24.22.3-alpine AS dependencies
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps apps
COPY libs libs
COPY eslint.config.mjs nx.json tsconfig.base.json tsconfig.json ./
RUN npm ci

FROM dependencies AS source
RUN npx nx run @inventory/inventory-api:typecheck

FROM node:24.22.3-alpine AS runtime
ENV INVENTORY_API_MODE=production
ENV NODE_ENV=production
WORKDIR /workspace
COPY --from=dependencies /workspace/node_modules ./node_modules
COPY --from=source /workspace/apps/inventory-api ./apps/inventory-api
COPY --from=source /workspace/libs/backend-data-access ./libs/backend-data-access
COPY --from=source /workspace/libs/domain ./libs/domain
COPY --from=source /workspace/libs/sync-contracts ./libs/sync-contracts
COPY --from=source /workspace/package.json ./package.json
COPY --from=source /workspace/tsconfig.base.json ./tsconfig.base.json
EXPOSE 3333
CMD ["npx", "vite-node", "apps/inventory-api/src/server.ts"]
