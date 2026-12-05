FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends g++ make && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN make -C engine all test
RUN npm run build

EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]
