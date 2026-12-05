FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl gcc g++ openjdk-21-jdk python3 golang-go nodejs npm \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash sandbox
WORKDIR /app

COPY package.json server.js ./
RUN npm install --omit=dev

USER sandbox
EXPOSE 7070
CMD ["node", "server.js"]
