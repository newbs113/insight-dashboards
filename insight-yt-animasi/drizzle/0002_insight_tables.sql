DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE channel_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fetched_at INTEGER NOT NULL,
  total_views INTEGER NOT NULL,
  video_count INTEGER NOT NULL,
  subscribers INTEGER,
  subscribers_text TEXT,
  joined_text TEXT
);
--> statement-breakpoint
CREATE TABLE videos (
  video_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  views INTEGER NOT NULL,
  likes INTEGER,
  published_text TEXT,
  thumbnail_blob_key TEXT,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  missing INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE video_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  fetched_at INTEGER NOT NULL,
  views INTEGER NOT NULL,
  likes INTEGER
);
