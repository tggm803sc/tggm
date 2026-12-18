FROM node:22-alpine

RUN apk add --no-cache git
ENV NODE_ENV=production \
    TGG_SOURCE_HOST=0.0.0.0 \
    TGG_SOURCE_PORT=10030 \
    TGG_SOURCE_ROOT=/var/lib/tgg-source

WORKDIR /app
COPY tgg-source ./tgg-source
RUN mkdir -p /var/lib/tgg-source && chown -R node:node /var/lib/tgg-source
USER node
EXPOSE 10030
CMD ["node","tgg-source/server.mjs"]
