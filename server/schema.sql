-- Optional PostgreSQL schema for persisting Sâm Lốc match history
CREATE TABLE IF NOT EXISTS match_rounds (
  id BIGSERIAL PRIMARY KEY,
  room_code VARCHAR(16) NOT NULL,
  round_number INTEGER NOT NULL,
  winner_name VARCHAR(64) NOT NULL,
  reason VARCHAR(32) NOT NULL,
  reason_label VARCHAR(128) NOT NULL,
  players_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_rounds_created_at ON match_rounds (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_rounds_room_code ON match_rounds (room_code);
