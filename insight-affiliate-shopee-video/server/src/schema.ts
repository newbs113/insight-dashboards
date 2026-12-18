import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  capturedAt: integer("captured_at", { mode: "timestamp_ms" }).notNull(),
  capturedLabel: text("captured_label").notNull(),
  clicks: integer("clicks").notNull(),
  orders: integer("orders").notNull(),
  commissionIdr: integer("commission_idr").notNull(),
  videoViews: integer("video_views"),
  videosPosted: integer("videos_posted"),
  paymentTaxComplete: integer("payment_tax_complete", { mode: "boolean" }).notNull(),
  socialRegistered: integer("social_registered", { mode: "boolean" }).notNull(),
  collectionItems: text("collection_items").notNull(),
  videos: text("videos").notNull(),
  blockers: text("blockers").notNull(),
  candidates: text("candidates").notNull(),
  note: text("note").notNull(),
  source: text("source").notNull(),
});
