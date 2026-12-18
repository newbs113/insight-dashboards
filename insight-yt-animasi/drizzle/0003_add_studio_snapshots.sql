CREATE TABLE studio_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  checked_at INTEGER NOT NULL,
  checked_label TEXT,
  views INTEGER NOT NULL,
  engaged_views INTEGER,
  stayed_pct REAL,
  swiped_pct REAL,
  avg_duration_text TEXT,
  avg_view_pct REAL,
  sources_text TEXT,
  likes INTEGER,
  subs_gained INTEGER,
  retention_note TEXT,
  note TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX studio_snapshots_video_checked_idx ON studio_snapshots (video_id, checked_at);
