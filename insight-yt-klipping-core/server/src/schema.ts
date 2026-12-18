import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Single-row config (id = 1): which YouTube channel this dashboard monitors.
// Empty until Joe creates/names the YT Klipping Core channel.
export const channelConfig = sqliteTable("channel_config", {
  id: integer("id").primaryKey(),
  handle: text("handle"),
  channelUrl: text("channel_url"),
  channelName: text("channel_name"),
  note: text("note"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One row per successful insight refresh: the channel-level numbers as read.
export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  capturedAt: integer("captured_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  channelName: text("channel_name"),
  handle: text("handle"),
  subscribers: integer("subscribers"),
  totalViews: integer("total_views"),
  videoCount: integer("video_count"),
  source: text("source"),
});

// Per-video numbers belonging to one snapshot.
export const videoSnapshots = sqliteTable("video_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  snapshotId: integer("snapshot_id").notNull(),
  videoKey: text("video_key").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  publishedAt: text("published_at"),
  views: integer("views"),
  likes: integer("likes"),
  comments: integer("comments"),
});

// Every refresh outcome, including "channel does not exist yet", so the
// dashboard can always show when it last checked.
export const checks = sqliteTable("checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  state: text("state", { enum: ["ok", "belum_ada_channel", "gagal"] }).notNull(),
  message: text("message"),
});
