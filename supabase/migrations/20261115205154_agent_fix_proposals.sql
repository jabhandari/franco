-- Private review proposals; API keys and transactions are the only access path.
CREATE TABLE IF NOT EXISTS public.content_fix_proposals (
  id TEXT PRIMARY KEY,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('content','lesson','exam','drill')),
  target_id TEXT NOT NULL,
  version TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('revision','assessment')),
  fixed_by TEXT NOT NULL CHECK (fixed_by IN ('muse','codex')),
  revision_json JSONB,
  findings JSONB NOT NULL CHECK (jsonb_typeof(findings)='array'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Legacy stores have hash versions and no revision metadata. This links the
  -- accepted proposal to the resulting version for all three exclusion paths.
  accepted_version TEXT,
  CHECK ((type='revision' AND revision_json IS NOT NULL AND jsonb_typeof(revision_json)='object') OR (type='assessment' AND revision_json IS NULL)),
  CHECK ((status='accepted') = (accepted_version IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS content_fix_proposals_pending_idx
  ON public.content_fix_proposals(target_kind,target_id,version) WHERE status='pending';
CREATE INDEX IF NOT EXISTS content_fix_proposals_version_idx
  ON public.content_fix_proposals(target_kind,target_id,version);
CREATE INDEX IF NOT EXISTS content_fix_proposals_accepted_idx
  ON public.content_fix_proposals(target_kind,target_id,accepted_version) WHERE status='accepted';
ALTER TABLE public.content_fix_proposals ENABLE ROW LEVEL SECURITY;
