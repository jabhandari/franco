-- Invalidate the old normalization once; later startups retain the rebuilt index.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version='20261029010000_accent_reindex') THEN
    DELETE FROM question_index_state WHERE id=1;
    INSERT INTO schema_migrations(version) VALUES('20261029010000_accent_reindex');
  END IF;
END $$;
