DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rate_per_1000_idr INTEGER NOT NULL,
  deadline_date TEXT NOT NULL,
  withdrawal_threshold_idr INTEGER NOT NULL,
  verification_code TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  handle TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  verified_views INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  submitted_date TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  checked_at INTEGER NOT NULL,
  total_verified_views INTEGER NOT NULL,
  earnings_idr INTEGER NOT NULL,
  earnings_is_estimate INTEGER NOT NULL DEFAULT 1,
  approved_count INTEGER NOT NULL DEFAULT 0,
  pending_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  source TEXT NOT NULL
);
