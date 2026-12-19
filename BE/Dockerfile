FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY gateway/package.json gateway/tsconfig.json ./gateway/
COPY services/ ./services/
RUN npm install
COPY shared/src ./shared/src
COPY gateway/src ./gateway/src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ARG SERVICE_PATH=gateway
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/${SERVICE_PATH}/dist ./${SERVICE_PATH}/dist
COPY --from=builder /app/${SERVICE_PATH}/package.json ./${SERVICE_PATH}/package.json
ENV SERVICE_ENTRY=${SERVICE_PATH}/dist/index.js
CMD ["sh", "-c", "node $SERVICE_ENTRY"]
