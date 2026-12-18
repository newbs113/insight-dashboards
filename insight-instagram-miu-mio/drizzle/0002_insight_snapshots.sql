DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  retrieved_at INTEGER NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT,
  period_since TEXT,
  period_until TEXT,
  followers INTEGER,
  following INTEGER,
  post_count INTEGER,
  account_views INTEGER,
  account_views_change_pct REAL,
  viewers INTEGER,
  interactions INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  saves INTEGER,
  profile_visits INTEGER,
  profile_visits_change_pct REAL,
  bio_link_taps INTEGER,
  daily_json TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE reels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  permalink TEXT NOT NULL,
  published_at TEXT,
  views INTEGER NOT NULL,
  likes INTEGER NOT NULL,
  comments INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  reposts INTEGER NOT NULL,
  saves INTEGER,
  viewers INTEGER,
  follows INTEGER,
  watch_time_label TEXT,
  avg_watch_label TEXT,
  skip_rate_label TEXT,
  like_rate_label TEXT,
  detail_json TEXT
);
