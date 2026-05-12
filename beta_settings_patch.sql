-- ═══════════════════════════════════════════════════════
-- AnxietyCore — Incremental Settings Patch
-- Adds new site_settings keys for beta billing system
-- Safe to run multiple times (ON CONFLICT DO NOTHING)
-- ═══════════════════════════════════════════════════════

-- Insert new beta control keys with safe defaults
INSERT INTO site_settings (key, value, updated_at)
VALUES
  ('hide_payment_mentions',   'false', now()),
  ('enable_premium_after_beta', 'false', now())
ON CONFLICT (key) DO NOTHING;

-- Ensure beta_access table has beta_expires_at column (safe alter)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='beta_access' AND column_name='beta_expires_at'
  ) THEN
    ALTER TABLE beta_access ADD COLUMN beta_expires_at timestamptz DEFAULT NULL;
  END IF;
END $$;

-- Create index for efficient expiry queries
CREATE INDEX IF NOT EXISTS idx_beta_access_expires_at
  ON beta_access(beta_expires_at)
  WHERE beta_expires_at IS NOT NULL;

-- Update existing beta_access rows that have no expiry to 14 days from now
-- (only affects rows where beta_expires_at IS NULL)
UPDATE beta_access
SET beta_expires_at = now() + INTERVAL '14 days'
WHERE beta_expires_at IS NULL;

-- Verify
SELECT key, value FROM site_settings
WHERE key IN ('beta_mode','global_override','hide_paywall','hide_pricing',
              'hide_payment_mentions','enable_premium_after_beta','registrations_open','maintenance')
ORDER BY key;
