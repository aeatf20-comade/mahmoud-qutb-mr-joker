---
title: Mr. Joker AI — Autonomous Software Engineer
emoji: 🃏
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
---

# 🃏 Mr. Joker — Open-Source Autonomous Software Engineer & Business CRM

An **Open-Source (MIT)** full-stack AI engineering & business operations platform built by **Mahmoud Qutb**.

## Core Capabilities
- **Autonomous Engineering Engine (`api/joker-self-upgrade.js`):** Reads/writes workspace files directly, verifies JS syntax via `node --check` with automatic rollback on errors, and compiles Android Flutter APKs (`flutter build apk --release`).
- **Live Antigravity ReAct Stream (`api/joker-stream.js`):** Real-time Server-Sent Events (SSE) execution terminal streaming `Analyzing...`, `Editing [filename]...`, `Verifying & Testing...`, up to 3 self-correction retries, and an Engineering Audit Summary.
- **Unified Command Center & Clean CRM (`command-center.html`, `crm.html`):** Real-time Supabase leads, projects, support tickets, 1-click task launcher, Live Proof-of-Work Monitor, and direct image/WhatsApp Vision-to-Code intake.
- **Voice AI & Acoustic Voiceprint (`mr-joker-live.js`, `js/joker-voiceprint.js`):** Gemini Live API (Egyptian Arabic `ar-XA`) with echo-muted mic during playback, 1.2s Full Utterance Gate, and real-time Pitch/Spectral voiceprint matching.
- **Mobile Companion & Remote Control (`api/joker-remote.js`, `api/joker-flutter.js`):** Supabase Realtime command queue (`joker_remote_commands`), automatic CRM Formula Engine (`crm_formulas`), and automatic HTTPS tunnel sync for mobile access.
- **VS Code Integration (`vscode-extension/`, `mcp-server.mjs`, `.vscode/mcp.json`):** Sidebar chat with Mr. Joker in Egyptian Arabic, active-file context, one-click apply for code blocks, plus an MCP server for Copilot Chat agent mode. See [VSCODE.md](VSCODE.md).

## Quick Start (Local)
1. Copy `.env.example` to `.env.local` and fill in your `GEMINI_API_KEY` and Supabase credentials.
2. Start the local server:
   ```bash
   node dev-server.mjs
   ```
3. Open:
   - Command Center: `http://localhost:3000/command-center`
   - CRM Dashboard: `http://localhost:3000/crm`
   - VS Code: install `exports/mr-joker-vscode-1.0.0.vsix` and open the **MQ** sidebar (details in [VSCODE.md](VSCODE.md))

## License
Released under the **MIT License** — see [LICENSE](LICENSE).
