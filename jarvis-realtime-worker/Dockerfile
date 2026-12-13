FROM node:20-alpine
WORKDIR /app
COPY server.mjs ./server.mjs
RUN printf '{"name":"arix-jarvis-realtime-worker","version":"41.0.0","type":"module"}\n' > package.json
ENV NODE_ENV=production
ENV PORT=8787
EXPOSE 8787
CMD ["node", "server.mjs"]
