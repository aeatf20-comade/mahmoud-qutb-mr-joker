# Full-Stack Web Builder (Spec-Driven 6-Step Pipeline)

## Purpose
Build complete, production-ready, tested **Full-Stack Web Applications** (PRD + Locked Architecture + Phased Tasks + Frontend + Node Serverless API + Supabase PostgreSQL Schema with RLS + Automated Smoke Tests) without placeholders or `TODO` comments.

## When to Use
Invoke automatically or via `@full-stack-builder` whenever building, adopting, or upgrading a web project, SaaS system, CRM, dashboard, booking platform, or e-commerce app.

## Mandatory 6-Step AI Engineering Pipeline
1. **PRD (`docs/PRD.md`):** Define project vision, user roles & permissions, and focused MVP scope before writing code.
2. **Locked Architecture (`docs/ARCHITECTURE.md`):** Fix the stack — Vanilla HTML5/CSS3/ES6+ Frontend, Node.js/Vercel Serverless Backend (`api/handler.js`), and Supabase PostgreSQL (`supabase/schema.sql`).
3. **Task Breakdown (`docs/TASKS.md`):** Split execution into small verifiable stages (Docs → Database Schema → Backend API → Frontend UI → Smoke Tests → Git Commit).
4. **Persistent Context:** Always read existing `docs/PRD.md`, `docs/ARCHITECTURE.md`, and `supabase/schema.sql` during surgical edits so architectural decisions never drift.
5. **Supabase & Backend Best Practices:**
   - Primary keys: `id bigint generated always as identity primary key` (avoid random UUIDv4 PK fragmentation).
   - Timestamps: `created_at timestamptz not null default now()`.
   - Security: `alter table ... enable row level security;` on every table.
   - RLS Performance: Always wrap `auth.uid()` in `(select auth.uid())` so Postgres caches it once per query, and add `create index` on `user_id` and foreign keys.
   - Backend API (`api/handler.js`): Support `GET` and `POST` with input validation, Supabase REST integration, and local JSON fallback so local previews work offline immediately.
6. **Automated Smoke Tests & Git Checkpoints (`tests/smoke.test.mjs`):**
   - Verify JS syntax (`node --check`), inline HTML scripts, Electron dialog safety (no `window.prompt/confirm/alert`), SQL RLS policies, and live `api/handler.js` execution before committing to Git.
