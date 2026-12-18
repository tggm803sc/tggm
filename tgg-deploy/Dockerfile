FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node tgg-deploy ./tgg-deploy
RUN mkdir -p /var/lib/tgg-deploy /workspace/artifacts && chown -R node:node /var/lib/tgg-deploy /workspace/artifacts /app
ENV NODE_ENV=production TGG_DEPLOY_BIND=0.0.0.0 TGG_DEPLOY_PORT=8788 TGG_DEPLOY_DATA=/var/lib/tgg-deploy TGG_DEPLOY_ARTIFACT_ROOT=/workspace/artifacts
USER node
EXPOSE 8788
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 CMD node -e "fetch('http://127.0.0.1:8788/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "tgg-deploy/server.mjs"]
