# Carrier DB Tool - Node server + public UI
FROM node:20-alpine

WORKDIR /app

# Install production dependencies only
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# App code and config (example env used if environments.json not mounted)
COPY server ./server
COPY public ./public
COPY config ./config

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

# Listen on all interfaces (required in containers)
CMD ["node", "server/index.js"]
