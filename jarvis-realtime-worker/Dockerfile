FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./server.mjs
COPY security ./security
RUN printf '{"name":"arix-jarvis-realtime-worker","version":"41.0.0","type":"module"}\n' > package.json
ENV NODE_ENV=production
ENV PORT=8787
EXPOSE 8787
USER node
CMD ["node", "server.mjs"]
