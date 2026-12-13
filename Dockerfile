FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json index.html ./
COPY shared ./shared
COPY public ./public
COPY web ./web
RUN npm run build

FROM node:26-bookworm-slim AS runtime-deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --omit=optional

FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HAZTAP_HOST=0.0.0.0 PORT=4173 HAZTAP_ACCOUNTS_DB=/data/accounts.sqlite
COPY --from=build /app/dist ./dist
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY server ./server
COPY shared/curriculum.json shared/terms.json ./shared/
RUN node --input-type=module -e "import './server/http.mjs'"
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4173
ENTRYPOINT ["sh","server/container-start.sh"]
CMD ["node","server/start.mjs","--built"]
