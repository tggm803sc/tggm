FROM node:22-alpine

ENV NODE_ENV=production \
    TGG_CONNECT_HOST=0.0.0.0 \
    TGG_CONNECT_PORT=10050 \
    TGG_CONNECT_DATA=/var/lib/tgg-connect

WORKDIR /app
COPY tgg-connect ./tgg-connect
RUN mkdir -p /var/lib/tgg-connect && chown -R node:node /var/lib/tgg-connect
USER node
EXPOSE 10050
CMD ["node","tgg-connect/server.mjs"]
