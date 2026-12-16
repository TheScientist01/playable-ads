# Playable Studio: the factory behind a web page. Users bring their own model keys; no key is baked in here.
FROM node:24.12.0-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg webp unzip ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.13.8 /uv /usr/local/bin/uv

ENV UV_CACHE_DIR=/opt/uv/cache \
    UV_PYTHON_INSTALL_DIR=/opt/uv/python \
    UV_HTTP_TIMEOUT=600 \
    PLAYWRIGHT_BROWSERS_PATH=/opt/playwright \
    FACTORY_CHROME=bundled \
    STUDIO_DATA=/data \
    PORT=8080

WORKDIR /app
RUN corepack enable
# One layer each, so a failed download retries only its own step.
RUN uv python install 3.12 \
  && uv run --python 3.12 --with UnityPy==1.25.4 --with Pillow==13.0.0 --with numpy==2.5.5 --with scipy==1.18.1 python -c "import UnityPy, PIL, numpy, scipy"
RUN npm install -g @anthropic-ai/claude-code@2.1.346
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
RUN npx playwright-core install --with-deps chromium

COPY tsconfig.json README.md dominations.html ./
COPY runtime runtime
COPY scripts scripts
COPY games/dominations games/dominations
COPY factory factory
COPY studio studio

RUN useradd --create-home studio \
  && mkdir -p /data \
  && chown -R studio /data /opt/uv
USER studio

EXPOSE 8080
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "studio/server.ts"]
