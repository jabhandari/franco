-- Extend existing two-seat rooms without changing player IDs or race history.
-- The API replays SQL migrations at startup, so avoid taking a table lock
-- on every later restart once the wider constraint is already installed.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid='public.race_players'::regclass
      AND c.conname='race_players_seat_check'
      AND pg_get_constraintdef(c.oid) LIKE '%5%'
  ) THEN
    ALTER TABLE public.race_players DROP CONSTRAINT IF EXISTS race_players_seat_check;
    ALTER TABLE public.race_players ADD CONSTRAINT race_players_seat_check CHECK (seat BETWEEN 1 AND 5);
  END IF;
END $$;
