DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE channel_config (
  id INTEGER PRIMARY KEY,
  handle TEXT,
  channel_url TEXT,
  channel_name TEXT,
  note TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at INTEGER NOT NULL,
  channel_name TEXT,
  handle TEXT,
  subscribers INTEGER,
  total_views INTEGER,
  video_count INTEGER,
  source TEXT
);
--> statement-breakpoint
CREATE TABLE video_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_id INTEGER NOT NULL,
  video_key TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT,
  views INTEGER,
  likes INTEGER,
  comments INTEGER
);
--> statement-breakpoint
CREATE TABLE checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checked_at INTEGER NOT NULL,
  state TEXT NOT NULL,
  message TEXT
);
