DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at INTEGER NOT NULL,
  account_name TEXT NOT NULL,
  consent_status TEXT NOT NULL,
  follower_count INTEGER,
  views_28d INTEGER,
  views_7d INTEGER,
  unique_viewers_28d INTEGER,
  engagement_28d INTEGER,
  profile_visits_28d INTEGER,
  new_followers_28d INTEGER,
  unfollowers_28d INTEGER,
  net_followers_28d INTEGER,
  published_content_28d INTEGER,
  one_minute_views_28d INTEGER,
  earnings_text TEXT,
  total_reactions INTEGER,
  total_comments INTEGER,
  reels_tracked INTEGER,
  note TEXT
);
--> statement-breakpoint
CREATE TABLE reels (
  post_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  views INTEGER,
  unique_viewers INTEGER,
  engagements INTEGER,
  reactions INTEGER,
  comments INTEGER,
  saves INTEGER,
  net_follows INTEGER,
  avg_watch_seconds REAL,
  updated_at INTEGER NOT NULL
);
