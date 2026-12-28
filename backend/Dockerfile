# Development image: src/ is mounted by docker-compose.yml, so edits reload.
FROM node:24-slim
# `nest start --watch` needs `ps` to stop the old process before each restart.
RUN apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
# Created here so that the photos volume belongs to `node`.
RUN mkdir -p uploads
EXPOSE 3001
# Applies any new migration, then starts in watch mode.
CMD ["sh", "-c", "npm run db:migrate && exec npm run start:dev"]
