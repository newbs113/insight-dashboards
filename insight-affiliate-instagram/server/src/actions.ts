import {
defineAction,
finishBackgroundRefresh,
refreshStatus,
refreshStatusSchema,
startBackgroundRefresh,
z,
type ActionsModule,
} from "@hatch/space-sdk";
import { asc, desc, eq, inArray, lt } from "drizzle-orm";
import * as schema from "./schema";

const REFRESH_KEY = "instagram-insights";
const USERNAME = "zerrko___";

const nullableInt = z.number().int().nullable();
const dailyPoint = z.object({
  date: z.string(),
  views: z.number().int(),
  profileVisits: z.number().int(),
});
const reelInput = z.object({
  label: z.string().trim().min(1).max(80),
  permalink: z.string().url(),
  publishedAt: z.string().nullable(),
  views: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0),
  reposts: z.number().int().min(0),
});

const snapshotInput = z.object({
  username: z.string().trim().min(1),
  retrievedAt: z.string(),
  periodSince: z.string().nullable(),
  periodUntil: z.string().nullable(),
  followers: nullableInt,
  accountViews: nullableInt,
  accountViewsChangePct: z.number().nullable(),
  viewers: nullableInt,
  interactions: nullableInt,
  likes: nullableInt,
  comments: nullableInt,
  shares: nullableInt,
  saves: nullableInt,
  profileVisits: nullableInt,
  profileVisitsChangePct: z.number().nullable(),
  bioLinkTaps: nullableInt,
  daily: z.array(dailyPoint).max(92),
  reels: z.array(reelInput).max(100),
});

const REFRESH_MESSAGE = `Perbarui dashboard "Insight Affiliate Instagram" (slug: insight-affiliate-instagram) dengan data insight Instagram terbaru untuk akun affiliate Shopee @${USERNAME}. Monitoring saja — jangan posting, mengubah, atau men-generate apa pun.

Langkah:
1. Jalankan \`/opt/hatch/bin/instagram-cli accounts\`, temukan akun username "${USERNAME}", pakai user_fbid-nya sebagai --account-id. Jangan pakai akun lain.
2. Jalankan \`/opt/hatch/bin/instagram-cli insights-account --account-id <fbid> --time-range last_30_days\`.
3. Jalankan \`/opt/hatch/bin/instagram-cli insights-media-list --account-id <fbid> --content-type reels --sort-by views --time-range last_90_days\` (ikuti next_cursor bila ada, maksimal 100 reel).
4. Ekstrak hanya angka metriknya, lalu panggil action \`saveSnapshot\` artifact ini dengan:
   - username, retrievedAt (ISO dari retrieved_at), periodSince/periodUntil (dari period)
   - followers (metrik followers_total), accountViews (views) + accountViewsChangePct (change_ratio*100, null bila tidak ada), viewers, interactions (total_interactions), likes, comments, shares, saves, profileVisits (profile_visits) + profileVisitsChangePct, bioLinkTaps (bio_link_taps). Metrik berstatus "No data"/"Not available" = null, bukan 0.
   - daily: gabungan breakdown date dari views dan profile_visits: [{date, views, profileVisits}] urut tanggal.
   - reels: tiap baris jadi {label, permalink, publishedAt, views, likes, comments, shares, reposts}. Label = nama produk singkat Bahasa Indonesia dari caption (mis. "Dompet slim kartu"), maksimal 80 karakter — jangan salin caption utuh.
5. Kalau CLI gagal total (mis. akun tidak terhubung / rate limit), jangan mengarang angka: panggil saveSnapshot dengan reels kosong dan semua metrik null supaya data lama tetap tampil dan kegagalan tercatat.`;

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the latest stored Instagram insight snapshot for @zerrko___ (account metrics, per-reel metrics, snapshot history) plus refresh status with last-updated time.",
    request: z.object({}),
    response: z.object({
      snapshot: z
        .object({
          username: z.string(),
          retrievedAt: z.string(),
          periodSince: z.string().nullable(),
          periodUntil: z.string().nullable(),
          followers: nullableInt,
          accountViews: nullableInt,
          accountViewsChangePct: z.number().nullable(),
          viewers: nullableInt,
          interactions: nullableInt,
          likes: nullableInt,
          comments: nullableInt,
          shares: nullableInt,
          saves: nullableInt,
          profileVisits: nullableInt,
          profileVisitsChangePct: z.number().nullable(),
          bioLinkTaps: nullableInt,
          daily: z.array(dailyPoint),
        })
        .nullable(),
      reels: z.array(reelInput),
      history: z.array(
        z.object({
          retrievedAt: z.string(),
          followers: nullableInt,
          totalReelViews: z.number().int(),
        }),
      ),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const snaps = await db
        .select()
        .from(schema.snapshots)
        .orderBy(desc(schema.snapshots.id))
        .limit(60);
      const latest = snaps[0];
      const status = await refreshStatus(ctx, REFRESH_KEY);
      if (!latest) return { snapshot: null, reels: [], history: [], status };

      const latestReels = await db
        .select()
        .from(schema.reels)
        .where(eq(schema.reels.snapshotId, latest.id))
        .orderBy(desc(schema.reels.views));

      // History totals need reel sums per snapshot.
      const ids = snaps.map((s) => s.id);
      const allReels = ids.length
        ? await db.select().from(schema.reels).where(inArray(schema.reels.snapshotId, ids))
        : [];
      const totals = new Map<number, number>();
      for (const r of allReels) totals.set(r.snapshotId, (totals.get(r.snapshotId) ?? 0) + r.views);

      let daily: z.infer<typeof dailyPoint>[] = [];
      try {
        daily = z.array(dailyPoint).parse(JSON.parse(latest.dailyJson));
      } catch {
        daily = [];
      }

      return {
        snapshot: {
          username: latest.username,
          retrievedAt: latest.retrievedAt.toISOString(),
          periodSince: latest.periodSince,
          periodUntil: latest.periodUntil,
          followers: latest.followers,
          accountViews: latest.accountViews,
          accountViewsChangePct: latest.accountViewsChangePct,
          viewers: latest.viewers,
          interactions: latest.interactions,
          likes: latest.likes,
          comments: latest.comments,
          shares: latest.shares,
          saves: latest.saves,
          profileVisits: latest.profileVisits,
          profileVisitsChangePct: latest.profileVisitsChangePct,
          bioLinkTaps: latest.bioLinkTaps,
          daily,
        },
        reels: latestReels.map((r) => ({
          label: r.label,
          permalink: r.permalink,
          publishedAt: r.publishedAt,
          views: r.views,
          likes: r.likes,
          comments: r.comments,
          shares: r.shares,
          reposts: r.reposts,
        })),
        history: [...snaps].reverse().map((s) => ({
          retrievedAt: s.retrievedAt.toISOString(),
          followers: s.followers,
          totalReelViews: totals.get(s.id) ?? 0,
        })),
        status,
      };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Starts a background refresh of @zerrko___ Instagram insights via the user's agent and the Instagram connector; results arrive through saveSnapshot.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message: REFRESH_MESSAGE,
        expectsAction: "saveSnapshot",
        label: "insight Instagram",
        timeoutMs: 5 * 60 * 1000,
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveSnapshot: defineAction({
    description:
      "Saves one extracted Instagram insight snapshot for @zerrko___ (account metrics + per-reel metrics); an empty snapshot is recorded as a failed refresh and keeps stored data.",
    request: snapshotInput,
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: args,
        label: "insight Instagram",
        isEmpty: (d) => d.reels.length === 0 && d.followers === null && d.accountViews === null,
        save: async (d) => {
          const [inserted] = await db
            .insert(schema.snapshots)
            .values({
              retrievedAt: new Date(d.retrievedAt),
              username: d.username,
              periodSince: d.periodSince,
              periodUntil: d.periodUntil,
              followers: d.followers,
              accountViews: d.accountViews,
              accountViewsChangePct: d.accountViewsChangePct,
              viewers: d.viewers,
              interactions: d.interactions,
              likes: d.likes,
              comments: d.comments,
              shares: d.shares,
              saves: d.saves,
              profileVisits: d.profileVisits,
              profileVisitsChangePct: d.profileVisitsChangePct,
              bioLinkTaps: d.bioLinkTaps,
              dailyJson: JSON.stringify(d.daily),
            })
            .returning();
          if (!inserted) throw new Error("saveSnapshot: insert returned no rows");
          if (d.reels.length) {
            await db.insert(schema.reels).values(
              d.reels.map((r) => ({
                snapshotId: inserted.id,
                label: r.label,
                permalink: r.permalink,
                publishedAt: r.publishedAt,
                views: r.views,
                likes: r.likes,
                comments: r.comments,
                shares: r.shares,
                reposts: r.reposts,
              })),
            );
          }
          // Prune to the newest 60 snapshots.
          const keep = await db
            .select({ id: schema.snapshots.id })
            .from(schema.snapshots)
            .orderBy(desc(schema.snapshots.id))
            .limit(60);
          const oldestKept = keep[keep.length - 1];
          if (oldestKept && keep.length === 60) {
            const stale = await db
              .select({ id: schema.snapshots.id })
              .from(schema.snapshots)
              .where(lt(schema.snapshots.id, oldestKept.id))
              .orderBy(asc(schema.snapshots.id));
            if (stale.length) {
              const staleIds = stale.map((s) => s.id);
              await db.delete(schema.reels).where(inArray(schema.reels.snapshotId, staleIds));
              await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, staleIds));
            }
          }
        },
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),
} satisfies ActionsModule;
