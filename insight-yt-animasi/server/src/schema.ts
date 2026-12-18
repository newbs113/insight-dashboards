import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// One row per successful refresh of the animalo channel's public insight.
export const channelSnapshots = sqliteTable("channel_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
  totalViews: integer("total_views").notNull(),
  videoCount: integer("video_count").notNull(),
  subscribers: integer("subscribers"),
  subscribersText: text("subscribers_text"),
  joinedText: text("joined_text"),
  // 1 when the refresh only read part of the channel's videos and retained
  // last-known numbers for the rest; excluded from the trend chart.
  partial: integer("partial").notNull().default(0),
});

// Latest known state per video, upserted on every refresh.
export const videos = sqliteTable("videos", {
  videoId: text("video_id").primaryKey(),
  title: text("title").notNull(),
  views: integer("views").notNull(),
  likes: integer("likes"),
  publishedText: text("published_text"),
  thumbnailBlobKey: text("thumbnail_blob_key"),
  firstSeenAt: integer("first_seen_at", { mode: "timestamp_ms" }).notNull(),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
  missing: integer("missing").notNull().default(0),
});

// Per-video view/like points over time, one per refresh.
export const videoHistory = sqliteTable("video_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  videoId: text("video_id").notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
  views: integer("views").notNull(),
  likes: integer("likes"),
});

// Manual YouTube Studio snapshots (login-only metrics: engaged views,
// stayed-vs-swiped, average view duration, traffic sources). Recorded by
// hand from Studio; never fetched publicly or invented.
export const studioSnapshots = sqliteTable(
  "studio_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    videoId: text("video_id").notNull(),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }).notNull(),
    checkedLabel: text("checked_label"),
    views: integer("views").notNull(),
    engagedViews: integer("engaged_views"),
    stayedPct: real("stayed_pct"),
    swipedPct: real("swiped_pct"),
    avgDurationText: text("avg_duration_text"),
    avgViewPct: real("avg_view_pct"),
    sourcesText: text("sources_text"),
    likes: integer("likes"),
    subsGained: integer("subs_gained"),
    retentionNote: text("retention_note"),
    note: text("note"),
  },
  (table) => [uniqueIndex("studio_snapshots_video_checked_idx").on(table.videoId, table.checkedAt)],
);
