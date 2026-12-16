-- ============================================================================
-- 🔒 Security Migration 004: Strict RLS Lockdown (Phase 0A)
-- 1) Drops leaked anon SELECT/INSERT policies from schema.sql
-- 2) Introduces is_joker_admin() helper checking crm_users.role = 'admin'
-- 3) Restricts joker_remote_commands, joker_live_tunnel, crm_formulas,
--    managed_projects, joker_rules, and crm_users writes to admins only
-- 4) Revokes direct anon RPC execution on is_valid_joker_token()
-- ============================================================================

-- 1. Drop overly permissive anon policies left open from schema.sql
DROP POLICY IF EXISTS "Allow read active managed_projects" ON public.managed_projects;
DROP POLICY IF EXISTS "Allow read active joker_rules" ON public.joker_rules;
DROP POLICY IF EXISTS "Allow joker insert projects" ON public.projects;

-- 2. Admin role helper (checks crm_users for active admin user matching auth.uid())
CREATE OR REPLACE FUNCTION public.is_joker_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.crm_users u
    WHERE u.id = auth.uid()
      AND lower(coalesce(u.role, '')) IN ('admin', 'owner', 'superadmin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_joker_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_joker_admin() TO authenticated;

-- Revoke unthrottled anon RPC oracle on is_valid_joker_token()
REVOKE EXECUTE ON FUNCTION public.is_valid_joker_token() FROM anon;

-- 3. Lock down joker_remote_commands (prevents any signed-in user from executing laptop commands)
DROP POLICY IF EXISTS "joker_remote_commands_auth_all" ON public.joker_remote_commands;
CREATE POLICY "joker_remote_commands_admin_only" ON public.joker_remote_commands
  FOR ALL
  USING (public.is_joker_admin() OR public.is_valid_joker_token())
  WITH CHECK (public.is_joker_admin() OR public.is_valid_joker_token());

-- 4. Lock down joker_live_tunnel
DROP POLICY IF EXISTS "joker_live_tunnel_auth_all" ON public.joker_live_tunnel;
CREATE POLICY "joker_live_tunnel_admin_only" ON public.joker_live_tunnel
  FOR ALL
  USING (public.is_joker_admin() OR public.is_valid_joker_token())
  WITH CHECK (public.is_joker_admin() OR public.is_valid_joker_token());

-- 5. Lock down crm_formulas
DROP POLICY IF EXISTS "crm_formulas_auth_all" ON public.crm_formulas;
CREATE POLICY "crm_formulas_admin_only" ON public.crm_formulas
  FOR ALL
  USING (public.is_joker_admin() OR public.is_valid_joker_token())
  WITH CHECK (public.is_joker_admin() OR public.is_valid_joker_token());

-- 6. Lock down managed_projects
DROP POLICY IF EXISTS "managed_projects_auth_all" ON public.managed_projects;
DROP POLICY IF EXISTS "Allow authenticated manage managed_projects" ON public.managed_projects;
CREATE POLICY "managed_projects_admin_only" ON public.managed_projects
  FOR ALL
  USING (public.is_joker_admin() OR public.is_valid_joker_token())
  WITH CHECK (public.is_joker_admin() OR public.is_valid_joker_token());

-- 7. Lock down joker_rules
DROP POLICY IF EXISTS "joker_rules_auth_all" ON public.joker_rules;
DROP POLICY IF EXISTS "Allow authenticated manage joker_rules" ON public.joker_rules;
CREATE POLICY "joker_rules_admin_only" ON public.joker_rules
  FOR ALL
  USING (public.is_joker_admin() OR public.is_valid_joker_token())
  WITH CHECK (public.is_joker_admin() OR public.is_valid_joker_token());

-- 8. Lock down crm_users (prevent self-privilege escalation)
DROP POLICY IF EXISTS "Allow authenticated manage crm_users" ON public.crm_users;
CREATE POLICY "crm_users_read_self_or_admin" ON public.crm_users
  FOR SELECT
  USING (id = auth.uid() OR public.is_joker_admin());
CREATE POLICY "crm_users_admin_write" ON public.crm_users
  FOR ALL
  USING (public.is_joker_admin())
  WITH CHECK (public.is_joker_admin());
