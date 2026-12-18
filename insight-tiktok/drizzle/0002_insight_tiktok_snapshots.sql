DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at INTEGER NOT NULL,
  display_name TEXT,
  handle TEXT,
  followers INTEGER,
  following INTEGER,
  total_likes INTEGER,
  video_count INTEGER,
  source TEXT
);
--> statement-breakpoint
CREATE TABLE video_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_id INTEGER NOT NULL,
  video_key TEXT NOT NULL,
  caption TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT,
  views INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER
);
--> statement-breakpoint
CREATE TABLE checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checked_at INTEGER NOT NULL,
  state TEXT NOT NULL,
  message TEXT
);
