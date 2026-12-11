-- FRA-287: one row per speaking-partner reply, for the daily cap
-- (CONVERSATION_DAILY_TURNS, server/conversation-turn.js). Failed replies are
-- marked 'failed' and don't count. The API also creates this table at boot.
CREATE TABLE IF NOT EXISTS public.conversation_turn_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  model TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS conversation_turn_requests_user_time_idx
  ON public.conversation_turn_requests (user_id, created_at DESC);

-- Franco uses opaque server sessions, not Supabase Auth JWTs. Only the trusted
-- backend connection reads or writes this table.
ALTER TABLE public.conversation_turn_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.conversation_turn_requests FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.conversation_turn_requests FROM anon;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.conversation_turn_requests FROM authenticated;
  END IF;
END $$;
