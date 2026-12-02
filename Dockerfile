FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node prompts ./prompts
COPY --chown=node:node dist ./dist
ENV HOST=0.0.0.0 PORT=2026
EXPOSE 2026
USER node
CMD ["node", "server.mjs"]
