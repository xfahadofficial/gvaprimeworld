FROM node:24-bookworm-slim
WORKDIR /game/PrimeCity
COPY PrimeCity/package.json PrimeCity/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY PrimeCity/ ./
COPY *.glb /game/
RUN node tools/verify-pack.mjs
ENV HOST=0.0.0.0 PORT=5050
USER node
EXPOSE 5050
CMD ["node", "server.mjs"]
