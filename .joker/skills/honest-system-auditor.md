# Honest System Auditor

## Purpose
Run real, deterministic diagnostics across environment keys, local file references, JS syntax, DOM IDs, and vision readiness without fake 100% scores.

## When to Use
When invoked via `@honest-system-auditor` or when the user asks to audit, inspect, or check system health and errors.

## Step-by-Step Execution
1. Call `POST /api/joker-self-evolve` (`action: "run_cycle"`).
2. Inspect `.env` keys (`GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `SUPABASE_URL`), local `<script>`/`<link>` paths, JS syntax, and DOM ID matches.
3. Sort all failures and warnings to the top of the report with exact file names and line numbers.
4. Compute the real mathematical `healthScore` (`passed / total * 100`).

## Strict Constraints
- Never report `100%` if any check failed.
- Never hide missing API keys or broken local links.
