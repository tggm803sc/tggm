FROM node:22-alpine

ENV NODE_ENV=production \
    TGG_PROJECTS_HOST=0.0.0.0 \
    TGG_PROJECTS_PORT=10020 \
    TGG_PROJECTS_ROOT=/var/lib/tgg-projects

WORKDIR /app
COPY tgg-projects ./tgg-projects
COPY tgg-intelligence ./tgg-intelligence
RUN mkdir -p /var/lib/tgg-projects && chown -R node:node /var/lib/tgg-projects
USER node
EXPOSE 10020
CMD ["node","tgg-projects/server.mjs"]
