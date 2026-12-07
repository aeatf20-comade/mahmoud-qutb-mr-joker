-- ============================================================================
-- Migration 003: Managed Projects & Joker Rules Tables with Strict RLS
-- Matches 002_remote_and_formulas.sql token + authenticated security model.
-- ============================================================================

-- 1) Managed Projects Registry
CREATE TABLE IF NOT EXISTS public.managed_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  local_path text DEFAULT '',
  github_repo text DEFAULT '',
  vercel_url text DEFAULT '',
  build_cmd text DEFAULT '',
  default_branch text NOT NULL DEFAULT 'main',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_managed_projects_active_created
  ON public.managed_projects (is_active, created_at ASC);

-- 2) Joker Equations & Engineering Rules
CREATE TABLE IF NOT EXISTS public.joker_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  content text NOT NULL,
  category text NOT NULL DEFAULT 'equation',
  audit_status text NOT NULL DEFAULT 'valid',
  audit_note text DEFAULT '',
  suggested_fix text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_joker_rules_active_created
  ON public.joker_rules (is_active, created_at DESC);

-- 3) Enable Row Level Security
ALTER TABLE public.managed_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.joker_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS managed_projects_token_policy ON public.managed_projects;
CREATE POLICY managed_projects_token_policy ON public.managed_projects
  FOR ALL
  TO anon, authenticated
  USING (auth.uid() IS NOT NULL OR public.is_valid_joker_token())
  WITH CHECK (auth.uid() IS NOT NULL OR public.is_valid_joker_token());

DROP POLICY IF EXISTS joker_rules_token_policy ON public.joker_rules;
CREATE POLICY joker_rules_token_policy ON public.joker_rules
  FOR ALL
  TO anon, authenticated
  USING (auth.uid() IS NOT NULL OR public.is_valid_joker_token())
  WITH CHECK (auth.uid() IS NOT NULL OR public.is_valid_joker_token());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.managed_projects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.joker_rules TO anon, authenticated;
