-- FRA-259: whether the learner has a password they chose. Google-created
-- accounts get an unguessable random password and, since FRA-57 keeps Google
-- and password accounts apart, never get a reset link ("Forgot password" only
-- points them to Google sign-in). The signed-in password change answers 409
-- for an account without one.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_set'
  ) THEN
    ALTER TABLE public.users ADD COLUMN password_set BOOLEAN NOT NULL DEFAULT TRUE;
    -- Backfill once: a Google account has a password of its own only if a
    -- reset link was ever used (only a successful reset marks them used; none
    -- are issued to Google accounts since FRA-57, so older ones only).
    UPDATE public.users u SET password_set = FALSE
    WHERE u.google_sub IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.email_tokens t
        WHERE t.user_id = u.id AND t.type = 'reset' AND t.used_at IS NOT NULL
      );
  END IF;
END $$;
