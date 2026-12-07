-- ============================================================================
-- Migration 002: Remote Commands, Smart CRM Formulas, Live Tunnel & Strict RLS
-- Blocks anonymous read/write unless caller is authenticated OR presents a
-- valid x-joker-token / x-joker-secret header matching private_joker_secrets.
-- ============================================================================

-- 1) Private secrets store (revoked from anon/authenticated; read ONLY by SECURITY DEFINER)
CREATE TABLE IF NOT EXISTS public.private_joker_secrets (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.private_joker_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.private_joker_secrets FROM PUBLIC, anon, authenticated;

-- 2) Token validator helper (reads x-joker-token or x-joker-secret from PostgREST headers)
CREATE OR REPLACE FUNCTION public.is_valid_joker_token()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  headers_json jsonb;
  provided text;
  expected text;
BEGIN
  headers_json := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb;
  provided := COALESCE(
    NULLIF(headers_json->>'x-joker-token', ''),
    NULLIF(headers_json->>'x-joker-secret', ''),
    ''
  );
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT value INTO expected FROM public.private_joker_secrets WHERE key = 'joker_admin_token' LIMIT 1;
  RETURN expected IS NOT NULL AND expected <> '' AND provided = expected;
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_valid_joker_token() TO anon, authenticated;

-- 3) Remote Commands Table
CREATE TABLE IF NOT EXISTS public.joker_remote_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  command_type text NOT NULL DEFAULT 'joker_prompt',
  command_text text NOT NULL,
  target_project text DEFAULT 'mahmoud-landing',
  payload jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  output_log text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 4) Smart CRM Formulas Table
CREATE TABLE IF NOT EXISTS public.crm_formulas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  target_table text NOT NULL DEFAULT 'leads',
  target_field text NOT NULL DEFAULT 'deal_value',
  expression text NOT NULL,
  description text DEFAULT '',
  is_active boolean DEFAULT true,
  last_applied_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 5) Live Tunnel Registry Table
CREATE TABLE IF NOT EXISTS public.joker_live_tunnel (
  id text PRIMARY KEY DEFAULT 'primary',
  https_url text NOT NULL DEFAULT '',
  lan_url text NOT NULL DEFAULT '',
  updated_at timestamptz DEFAULT now()
);

-- Enable Strict RLS & Replace Legacy Open Policies
ALTER TABLE public.joker_remote_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_formulas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.joker_live_tunnel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS joker_remote_all ON public.joker_remote_commands;
DROP POLICY IF EXISTS joker_remote_token_policy ON public.joker_remote_commands;
CREATE POLICY joker_remote_token_policy ON public.joker_remote_commands
  FOR ALL
  USING (auth.role() = 'authenticated' OR public.is_valid_joker_token())
  WITH CHECK (auth.role() = 'authenticated' OR public.is_valid_joker_token());

DROP POLICY IF EXISTS crm_formulas_all ON public.crm_formulas;
DROP POLICY IF EXISTS crm_formulas_token_policy ON public.crm_formulas;
CREATE POLICY crm_formulas_token_policy ON public.crm_formulas
  FOR ALL
  USING (auth.role() = 'authenticated' OR public.is_valid_joker_token())
  WITH CHECK (auth.role() = 'authenticated' OR public.is_valid_joker_token());

DROP POLICY IF EXISTS joker_tunnel_all ON public.joker_live_tunnel;
DROP POLICY IF EXISTS joker_tunnel_token_policy ON public.joker_live_tunnel;
CREATE POLICY joker_tunnel_token_policy ON public.joker_live_tunnel
  FOR ALL
  USING (auth.role() = 'authenticated' OR public.is_valid_joker_token())
  WITH CHECK (auth.role() = 'authenticated' OR public.is_valid_joker_token());

-- Allow verified mobile token to read/write leads and read/update projects
DROP POLICY IF EXISTS joker_mobile_token_leads ON public.leads;
CREATE POLICY joker_mobile_token_leads ON public.leads
  FOR ALL
  USING (public.is_valid_joker_token())
  WITH CHECK (public.is_valid_joker_token());

DROP POLICY IF EXISTS joker_mobile_token_projects ON public.projects;
CREATE POLICY joker_mobile_token_projects ON public.projects
  FOR ALL
  USING (public.is_valid_joker_token())
  WITH CHECK (public.is_valid_joker_token());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.joker_remote_commands TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_formulas TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.joker_live_tunnel TO anon, authenticated;

-- NOTE: After running this migration, insert your secret token once via SQL Editor:
-- INSERT INTO public.private_joker_secrets (key, value)
-- VALUES ('joker_admin_token', 'YOUR_JOKER_ADMIN_TOKEN')
-- ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
