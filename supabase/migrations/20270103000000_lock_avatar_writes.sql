-- Migration: players write only their own photos ("<user id>-..."), admins write any.
-- Older policies allowed any signed-in user, and policies add up, so they all have to go.
-- Public read policies are unchanged.

BEGIN;

DROP POLICY IF EXISTS "Users can upload their own avatars." ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatars." ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own avatars." ON storage.objects;
DROP POLICY IF EXISTS "Avatar Auth Upload" ON storage.objects;
DROP POLICY IF EXISTS "Avatar Auth Update" ON storage.objects;
DROP POLICY IF EXISTS "Avatar Auth Delete" ON storage.objects;
DROP POLICY IF EXISTS "Avatar Uploads" ON storage.objects;
DROP POLICY IF EXISTS "Avatar Updates" ON storage.objects;
DROP POLICY IF EXISTS "Avatar Deletes" ON storage.objects;

CREATE POLICY "Avatar Uploads" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (name LIKE auth.uid()::text || '-%' OR public.is_admin()));

CREATE POLICY "Avatar Updates" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (name LIKE auth.uid()::text || '-%' OR public.is_admin()));

CREATE POLICY "Avatar Deletes" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (name LIKE auth.uid()::text || '-%' OR public.is_admin()));

COMMIT;
