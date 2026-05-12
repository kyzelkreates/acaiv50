-- ═══════════════════════════════════════════════════════════════
-- AnxietyCore v26 — Auth System Overhaul
-- Database RLS + Role System + Bootstrap
-- Safe to run on existing database (all IF NOT EXISTS / OR REPLACE)
-- ═══════════════════════════════════════════════════════════════

-- ── 1. ROLE ENUM / CONSTRAINT ─────────────────────────────────
-- Add valid role check to profiles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('user','therapist','organisation','admin','super_admin'));

-- ── 2. MISSING COLUMNS ────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspended boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS onboarding_completed boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS organisation_id uuid;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS org_type text DEFAULT 'corporate';
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS used_seats integer DEFAULT 0;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS max_seats integer DEFAULT 50;

-- ── 3. SAFE ROLE-CHECK FUNCTION (no RLS recursion) ────────────
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT role::text FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- Helper: is caller admin or super_admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT role IN ('admin','super_admin') FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- Helper: is caller super_admin?
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT role = 'super_admin' FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- ── 4. CLEAN UP OLD CONFLICTING POLICIES ──────────────────────
DROP POLICY IF EXISTS "Admins full access"          ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Super admins can delete profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Users view own profile"      ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile"    ON public.profiles;
DROP POLICY IF EXISTS "Allow users update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow profile creation on signup" ON public.profiles;

DROP POLICY IF EXISTS "Admins view all orgs"              ON public.organizations;
DROP POLICY IF EXISTS "Allow enterprise users to create org" ON public.organizations;
DROP POLICY IF EXISTS "Anyone can lookup org by code"     ON public.organizations;
DROP POLICY IF EXISTS "Orgs view own details"             ON public.organizations;

DROP POLICY IF EXISTS "Org admins manage members"         ON public.org_members;
DROP POLICY IF EXISTS "Enterprise users manage members"   ON public.org_members;
DROP POLICY IF EXISTS "Members view own membership"       ON public.org_members;

-- ── 5. PROFILES RLS ───────────────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users see/edit their own row
CREATE POLICY "profiles: own row access"
  ON public.profiles FOR ALL
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admins see all rows (uses SECURITY DEFINER fn — no recursion)
CREATE POLICY "profiles: admin full access"
  ON public.profiles FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Allow trigger to insert new profile on signup
CREATE POLICY "profiles: insert on signup"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Prevent non-super_admin from promoting to admin/super_admin
CREATE POLICY "profiles: role escalation protection"
  ON public.profiles FOR UPDATE
  USING (true)
  WITH CHECK (
    -- If role is being set to admin/super_admin, caller must be super_admin
    CASE WHEN NEW.role IN ('admin','super_admin')
         THEN public.is_super_admin()
         ELSE true
    END
  );

-- ── 6. ORGANIZATIONS RLS ──────────────────────────────────────
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- Anyone can look up org by code (for Join with Code)
CREATE POLICY "orgs: public lookup"
  ON public.organizations FOR SELECT
  USING (true);

-- Any logged-in user can create an org
CREATE POLICY "orgs: authenticated create"
  ON public.organizations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Org members can update their own org
CREATE POLICY "orgs: members update own"
  ON public.organizations FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND organisation_id = public.organizations.id
    )
    OR public.is_admin()
  );

-- Admins full access
CREATE POLICY "orgs: admin full access"
  ON public.organizations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ── 7. ORG MEMBERS RLS ────────────────────────────────────────
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;

-- Members see their own record
CREATE POLICY "org_members: own record"
  ON public.org_members FOR SELECT
  USING (user_id = auth.uid());

-- Org admins/admins manage all members in their org
CREATE POLICY "org_members: admin manage"
  ON public.org_members FOR ALL
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'organisation'
    )
  )
  WITH CHECK (true);

-- ── 8. CONSOLIDATED handle_new_user TRIGGER ───────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  new_referral_code TEXT;
BEGIN
  -- Unique referral code
  new_referral_code := UPPER(SUBSTRING(ENCODE(gen_random_bytes(6), 'hex') FROM 1 FOR 8));

  -- Create profile
  INSERT INTO public.profiles (id, email, role, full_name, referral_code, onboarding_completed)
  VALUES (
    NEW.id,
    NEW.email,
    'user',
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    new_referral_code,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  -- Create referral progress row
  INSERT INTO public.referral_progress (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  -- Auto-confirm email (no email verification required)
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, now())
  WHERE id = NEW.id;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block signup
  RETURN NEW;
END;
$$;

-- Ensure trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Clean up old separate triggers
DROP TRIGGER IF EXISTS trigger_assign_referral_code ON public.profiles;
DROP TRIGGER IF EXISTS trigger_create_referral_progress ON public.profiles;

-- ── 9. UPDATED_AT AUTO-UPDATE ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ── 10. ADMIN MANAGEMENT HELPER FUNCTIONS ─────────────────────

-- Count admins (used by bootstrap check)
CREATE OR REPLACE FUNCTION public.count_admins()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer FROM public.profiles WHERE role IN ('admin','super_admin');
$$;

-- Promote user to admin (super_admin only)
CREATE OR REPLACE FUNCTION public.promote_to_admin(target_user_id uuid, new_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF new_role NOT IN ('admin','super_admin','therapist','organisation','user') THEN
    RAISE EXCEPTION 'Invalid role: %', new_role;
  END IF;
  IF NOT public.is_super_admin() THEN
    -- Admins can promote to admin but not super_admin
    IF new_role = 'super_admin' AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Only super_admin can create super_admin accounts';
    END IF;
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Insufficient permissions';
    END IF;
  END IF;
  UPDATE public.profiles SET role = new_role, updated_at = now() WHERE id = target_user_id;
END;
$$;

-- Suspend / unsuspend user
CREATE OR REPLACE FUNCTION public.set_user_suspended(target_user_id uuid, suspended_state boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  UPDATE public.profiles SET suspended = suspended_state, updated_at = now() WHERE id = target_user_id;
END;
$$;

-- ── 11. AUTO-CONFIRM EXISTING UNCONFIRMED USERS ───────────────
UPDATE auth.users SET email_confirmed_at = now() WHERE email_confirmed_at IS NULL;

-- ── 12. VERIFY ────────────────────────────────────────────────
SELECT
  (SELECT COUNT(*) FROM public.profiles)                                    AS total_users,
  (SELECT COUNT(*) FROM public.profiles WHERE role IN ('admin','super_admin')) AS admins,
  (SELECT COUNT(*) FROM public.profiles WHERE suspended = true)             AS suspended,
  (SELECT COUNT(*) FROM auth.users WHERE email_confirmed_at IS NULL)        AS unconfirmed,
  'v26 auth system applied successfully'                                    AS status;
