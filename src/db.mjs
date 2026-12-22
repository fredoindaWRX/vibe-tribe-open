// SQLite storage via node:sqlite (data/tribe.db by default).
import { DatabaseSync } from 'node:sqlite';
import { config } from './env.mjs';

export const db = new DatabaseSync(config.DB_PATH);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 3000;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  connected_at INTEGER,
  connected_via TEXT,
  link_code TEXT UNIQUE
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  prefix TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  status TEXT NOT NULL,
  via TEXT NOT NULL,
  cell_x INTEGER,
  cell_z INTEGER,
  data TEXT NOT NULL,
  pending TEXT,
  pending_status TEXT,
  pending_note TEXT,
  receipt TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rooms_owner ON rooms(owner_id);
CREATE INDEX IF NOT EXISTS rooms_status ON rooms(status);
CREATE UNIQUE INDEX IF NOT EXISTS rooms_cell ON rooms(cell_x, cell_z) WHERE cell_x IS NOT NULL;

CREATE TABLE IF NOT EXISTS votes (
  room_id TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  value INTEGER NOT NULL CHECK (value IN (1, -1)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (room_id, member_id)
);
CREATE INDEX IF NOT EXISTS votes_room ON votes(room_id);
`);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
