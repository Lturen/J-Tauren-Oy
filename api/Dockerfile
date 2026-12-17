FROM docker.io/library/node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate
COPY src ./src
COPY scripts ./scripts
ENV NODE_ENV=production
# Taltio perii kansion omistajan, joten node-käyttäjä voi kirjoittaa siihen
RUN mkdir -p /data/liitteet && chown node:node /data/liitteet
USER node
# Tietokannan muutokset ajetaan aina ennen käynnistystä
CMD ["sh", "-c", "npx prisma migrate deploy && exec node src/server.ts"]
