-- Dialect is a content tag and learner preference, never a curriculum fork.
ALTER TABLE learner_profiles ADD COLUMN IF NOT EXISTS dialect_variant TEXT NOT NULL DEFAULT 'both'
  CHECK (dialect_variant IN ('france', 'quebec', 'both'));
INSERT INTO tags (id, slug, label) VALUES
  ('dialect-shared', 'shared', 'Shared'),
  ('dialect-france', 'france', 'France'),
  ('dialect-quebec', 'quebec', 'Québec')
ON CONFLICT (slug) DO NOTHING;
-- Existing unclassified material remains available to every learner.
INSERT INTO content_tags (item_id, tag_id)
SELECT i.id, t.id FROM content_items i CROSS JOIN tags t
WHERE t.slug = 'shared' AND NOT EXISTS (
  SELECT 1 FROM content_tags ct JOIN tags dt ON dt.id = ct.tag_id
  WHERE ct.item_id = i.id AND dt.slug IN ('shared', 'france', 'quebec')
) ON CONFLICT DO NOTHING;
