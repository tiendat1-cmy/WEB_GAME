import pg from 'pg';
import { RoundResult } from '@sam-loc/shared';

const { Pool } = pg;

export interface MatchRoundRecord {
  id: number;
  room_code: string;
  round_number: number;
  winner_name: string;
  reason: string;
  reason_label: string;
  players_json: Array<{ name: string; delta: number; score: number }>;
  created_at: string;
}

class DatabaseService {
  private pool: pg.Pool | null = null;
  private initialized = false;

  async init(): Promise<void> {
    const connStr = process.env.DATABASE_URL;
    if (!connStr) {
      console.log('[DB] DATABASE_URL not set — running with in-memory state only.');
      return;
    }

    try {
      this.pool = new Pool({
        connectionString: connStr,
        ssl: connStr.includes('localhost') || connStr.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      });

      await this.pool.query(`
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
      `);
      this.initialized = true;
      console.log('[DB] Connected to PostgreSQL and ensured schema exists.');
    } catch (err) {
      console.error('[DB] Failed to connect to PostgreSQL, continuing in-memory:', err);
      this.pool = null;
      this.initialized = false;
    }
  }

  isEnabled(): boolean {
    return this.initialized && this.pool !== null;
  }

  async saveRoundResult(roomCode: string, result: RoundResult): Promise<void> {
    if (!this.pool || !this.initialized) return;
    try {
      const summary = result.breakdowns.map((b) => ({
        name: b.playerName,
        delta: b.totalDelta,
        score: b.newTotalScore,
        isWinner: b.isWinner,
      }));
      await this.pool.query(
        `INSERT INTO match_rounds (room_code, round_number, winner_name, reason, reason_label, players_json)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          roomCode,
          result.roundNumber,
          result.winnerName,
          result.reason,
          result.reasonLabel,
          JSON.stringify(summary),
        ]
      );
    } catch (err) {
      console.error('[DB] Error saving round result:', err);
    }
  }

  async getRecentRounds(limit = 20): Promise<MatchRoundRecord[]> {
    if (!this.pool || !this.initialized) return [];
    try {
      const res = await this.pool.query<MatchRoundRecord>(
        `SELECT id, room_code, round_number, winner_name, reason, reason_label, players_json, created_at
         FROM match_rounds
         ORDER BY created_at DESC
         LIMIT $1`,
        [Math.min(Math.max(limit, 1), 50)]
      );
      return res.rows;
    } catch (err) {
      console.error('[DB] Error fetching recent rounds:', err);
      return [];
    }
  }
}

export const db = new DatabaseService();
