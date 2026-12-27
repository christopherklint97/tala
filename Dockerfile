# syntax=docker/dockerfile:1.7
FROM oven/bun:1.4 AS builder
WORKDIR /app
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache,sharing=locked \
    bun install --frozen-lockfile
COPY . .
RUN bun run build

# The speech library and models: about 60 MB, pinned by checksum in speech/. A layer of its own,
# so a change in the app doesn't fetch or push them again.
FROM debian:trixie-slim AS speech
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip
WORKDIR /src
COPY scripts/fetch-speech.sh scripts/
COPY speech speech
RUN scripts/fetch-speech.sh /speech

# Debian, not Alpine: the speech library needs glibc and libstdc++.
FROM oven/bun:1.4-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3330 DATA_DIR=/data SPEECH_DIR=/speech
COPY --from=speech /speech /speech
COPY content ./content
COPY shared ./shared
COPY server ./server
COPY --from=builder /app/dist ./dist
USER bun
EXPOSE 3330
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3330/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "server/index.ts"]
