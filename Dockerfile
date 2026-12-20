# ============================================================================
# 🃏 Mr. Joker — Full Autonomous Server Dockerfile (Hugging Face Spaces / Cloud)
# Runs the complete Node.js server (dev-server.mjs) with 100% execution engines:
# joker-brain, joker-engineer, joker-executor, joker-core, joker-skills, CRM & UI
# ============================================================================
FROM node:22-bookworm-slim

# Install git & certificates so autonomous project builds, checks, and git ops work
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    ca-certificates \
    curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install production dependencies with layer caching
COPY --chown=1000:1000 package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

# Copy full project workspace owned by UID 1000 (required by Hugging Face Spaces)
COPY --chown=1000:1000 . .

# Ensure writable runtime directories for project generation, backups, and exports
RUN mkdir -p /app/projects /app/exports /app/.engineer-backups /app/.evolve-backups /app/.self-upgrade-backups /app/.joker \
  && chown -R 1000:1000 /app

# Hugging Face Spaces runs as UID 1000 and routes traffic to port 7860
USER 1000

ENV NODE_ENV=production \
    PORT=7860 \
    HF_SPACE=1 \
    LOCAL_DEV_SERVER=1

EXPOSE 7860

CMD ["node", "dev-server.mjs"]
