// Insight TikTok — snapshot schema.
//
// One snapshot per successful read of @tahusegiempat_ (every 10 minutes).
// Numbers are exact-as-read or NULL ("Belum terbaca"): never converted
// from abbreviations, never carried over from an older snapshot.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  capturedAt: integer("captured_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  displayName: text("display_name"),
  handle: text("handle"),
  followers: integer("followers"),
  following: integer("following"),
  // TikTok profile "Suka" total (heartCount).
  totalLikes: integer("total_likes"),
  // Public video count as read on the profile.
  videoCount: integer("video_count"),
  source: text("source"),
});

export const videoSnapshots = sqliteTable("video_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  snapshotId: integer("snapshot_id").notNull(),
  videoKey: text("video_key").notNull(),
  caption: text("caption").notNull(),
  url: text("url").notNull(),
  publishedAt: text("published_at"),
  views: integer("views"),
  likes: integer("likes"),
  comments: integer("comments"),
  shares: integer("shares"),
});

// One row per refresh attempt, so the dashboard can say honestly when a
// read failed or the account could not be verified.
export const checks = sqliteTable("checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  state: text("state", { enum: ["ok", "gagal"] }).notNull(),
  message: text("message"),
});
