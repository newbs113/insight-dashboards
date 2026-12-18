import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  retrievedAt: integer("retrieved_at", { mode: "timestamp_ms" }).notNull(),
  username: text("username").notNull(),
  periodSince: text("period_since"),
  periodUntil: text("period_until"),
  followers: integer("followers"),
  accountViews: integer("account_views"),
  accountViewsChangePct: real("account_views_change_pct"),
  viewers: integer("viewers"),
  interactions: integer("interactions"),
  likes: integer("likes"),
  comments: integer("comments"),
  shares: integer("shares"),
  saves: integer("saves"),
  profileVisits: integer("profile_visits"),
  profileVisitsChangePct: real("profile_visits_change_pct"),
  bioLinkTaps: integer("bio_link_taps"),
  dailyJson: text("daily_json").notNull().default("[]"),
});

export const reels = sqliteTable("reels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  snapshotId: integer("snapshot_id").notNull(),
  label: text("label").notNull(),
  permalink: text("permalink").notNull(),
  publishedAt: text("published_at"),
  views: integer("views").notNull(),
  likes: integer("likes").notNull(),
  comments: integer("comments").notNull(),
  shares: integer("shares").notNull(),
  reposts: integer("reposts").notNull(),
});
