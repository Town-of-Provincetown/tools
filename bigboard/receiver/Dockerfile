FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node server.cjs .
USER node
EXPOSE 8080
CMD ["node", "server.cjs"]
