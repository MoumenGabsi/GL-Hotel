# Development image: src/ and public/ are mounted by docker-compose.yml, so edits reload.
FROM node:24-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
ENV NG_CLI_ANALYTICS=false
EXPOSE 4200
# --poll: file change events do not cross from Windows into the container.
CMD ["npm", "start", "--", "--host", "0.0.0.0", "--poll", "1000", "--proxy-config", "proxy.conf.docker.json"]
