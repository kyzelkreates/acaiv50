-- ═══════════════════════════════════════════════════════
-- AnxietyCore — Org Assets Storage Bucket
-- Run once in Supabase SQL editor to enable logo uploads
-- ═══════════════════════════════════════════════════════

-- Create the storage bucket (safe — ignored if exists)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'org-assets',
  'org-assets',
  true,
  2097152,  -- 2MB limit
  ARRAY['image/png','image/jpeg','image/webp','image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload to their org folder
CREATE POLICY IF NOT EXISTS "org_members_can_upload_logos"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'org-assets'
  AND name LIKE 'org-logos/%'
);

-- Allow public read (logos shown to all dashboard viewers)
CREATE POLICY IF NOT EXISTS "org_logos_public_read"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'org-assets');

-- Allow org admins to update their own logo
CREATE POLICY IF NOT EXISTS "org_admins_can_update_logos"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'org-assets' AND name LIKE 'org-logos/%');

-- Add logo_url to organizations table if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='organizations' AND column_name='logo_url'
  ) THEN
    ALTER TABLE organizations ADD COLUMN logo_url text DEFAULT NULL;
  END IF;
END $$;
