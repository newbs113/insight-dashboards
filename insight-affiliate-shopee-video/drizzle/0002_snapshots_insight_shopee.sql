DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at INTEGER NOT NULL,
  captured_label TEXT NOT NULL,
  clicks INTEGER NOT NULL,
  orders INTEGER NOT NULL,
  commission_idr INTEGER NOT NULL,
  video_views INTEGER,
  videos_posted INTEGER,
  payment_tax_complete INTEGER NOT NULL,
  social_registered INTEGER NOT NULL,
  collection_items TEXT NOT NULL,
  videos TEXT NOT NULL,
  blockers TEXT NOT NULL,
  candidates TEXT NOT NULL,
  note TEXT NOT NULL,
  source TEXT NOT NULL
);
