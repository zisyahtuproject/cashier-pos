# Image produksi. Dibangun oleh docker-compose.prod.yml di repo api.
FROM node:22-alpine
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# NEXT_PUBLIC_* tertanam di bundle: ganti nilainya berarti build ulang.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_AUTH_URL
ARG NEXT_PUBLIC_DASHBOARD_URL
RUN npm run build

ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
