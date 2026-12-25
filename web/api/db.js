import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const db = new Database(path.join(__dirname, 'data.sqlite'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS comments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    anime_title TEXT NOT NULL,
    anime_sub   TEXT DEFAULT '',
    name        TEXT NOT NULL,
    qq          TEXT DEFAULT '',
    avatar      TEXT DEFAULT '',
    text        TEXT DEFAULT '',
    medal       TEXT DEFAULT '',
    images      TEXT DEFAULT '[]',
    updated_at  INTEGER NOT NULL,
    UNIQUE(anime_title, name)
  );
  CREATE INDEX IF NOT EXISTS idx_title ON comments(anime_title);

  CREATE TABLE IF NOT EXISTS animes (
    season      TEXT NOT NULL,
    title       TEXT NOT NULL,
    subtitle    TEXT DEFAULT '',
    type        TEXT DEFAULT '',
    tags        TEXT DEFAULT '[]',
    visual      TEXT DEFAULT '',
    staff       TEXT DEFAULT '',
    cast        TEXT DEFAULT '',
    broadcast   TEXT DEFAULT '',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    updated_at  INTEGER NOT NULL,
    PRIMARY KEY (season, title)
  );
  CREATE INDEX IF NOT EXISTS idx_animes_season ON animes(season);
`);

export default db;
