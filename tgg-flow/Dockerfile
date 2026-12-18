FROM node:22-alpine
WORKDIR /app
COPY tgg-flow/ ./tgg-flow/
COPY tgg-coordination/client.mjs ./tgg-coordination/client.mjs
ENV TGG_FLOW_HOST=0.0.0.0
ENV TGG_FLOW_PORT=10060
EXPOSE 10060
CMD ["node", "tgg-flow/server.mjs"]
