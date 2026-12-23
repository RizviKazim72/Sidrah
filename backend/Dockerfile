# SIDRA (سِدْرَة) Backend Production Dockerfile (Node.js + ffmpeg + yt-dlp)
FROM node:20-bookworm-slim

# Install ffmpeg, python3, curl, and latest yt-dlp for MP4/Social-URL to MP3 conversion
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python-is-python3 \
    curl \
    ca-certificates \
  && curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies and build TypeScript
COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
EXPOSE 5000

CMD ["node", "dist/server.js"]
