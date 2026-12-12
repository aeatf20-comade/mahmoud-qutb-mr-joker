# Mr. Joker Open-Source Architecture

## Workspace Structure
- projects/<slug>/ — Project source directories

## API Endpoints
- POST /api/joker-engineer — Build/modify a project
- GET /api/joker-engineer?action=ping — Health check
- GET /projects/<slug>/ — Serve project files
- GET /exports/<slug>.zip — Download project ZIP

## Environment Variables
- GEMINI_API_KEY — Gemini free API key
- OPENROUTER_API_KEY — OpenRouter API key
- OLLAMA_BASE_URL — Ollama local server
- JOKER_ADMIN_TOKEN — Admin token
- ALLOWED_ORIGINS — CORS origins

## Adding a Project
- POST /api/joker-engineer with {prompt, slug}
- Project created at projects/<slug>/
- ZIP at exports/<slug>.zip

## Free AI Models
- Gemini 2.5 Flash (free tier)
- OpenRouter (free models)
- Ollama (local models)

## Security
- All API requests require x-joker-token header
- Token auto-injected for localhost:3000
