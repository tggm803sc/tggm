FROM node:22-alpine
WORKDIR /app
COPY tgg-coordination/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund
COPY tgg-coordination/ ./
ENV TGG_COORDINATION_HOST=0.0.0.0
EXPOSE 10070
CMD ["sh", "-c", "node migrate.mjs && node server.mjs"]
