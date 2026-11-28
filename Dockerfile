# Haazri — one container, one port, no keys required.
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HAAZRI_DB=/app/data/haazri.db \
    TZ=Asia/Kolkata

# One optional dependency (the Anthropic SDK); SQLite is built into Node.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server ./server
COPY shared ./shared
COPY public ./public
RUN mkdir -p /app/data && chown -R node:node /app/data

USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
