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

const REFRESH_KEY = "instagram-miu-mio-insights";
const USERNAME = "stulimcats___";
const KEEP_SNAPSHOTS = 144;

const nullableInt = z.number().int().nullable();
const shareItem = z.object({ label: z.string(), share: z.string() });
const reelDetail = z.object({
  viewSources: z.array(shareItem).max(10),
  countries: z.array(shareItem).max(10),
  genders: z.array(shareItem).max(10),
  ages: z.array(shareItem).max(10),
});
const dailyPoint = z.object({
  date: z.string(),
  views: z.number().int(),
  viewers: z.number().int(),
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
  saves: nullableInt,
  viewers: nullableInt,
  follows: nullableInt,
  watchTimeLabel: z.string().max(30).nullable(),
  avgWatchLabel: z.string().max(30).nullable(),
  skipRateLabel: z.string().max(30).nullable(),
  likeRateLabel: z.string().max(30).nullable(),
  detail: reelDetail.nullable(),
});

const snapshotInput = z.object({
  username: z.string().trim().min(1),
  displayName: z.string().trim().max(80).nullable(),
  retrievedAt: z.string(),
  periodSince: z.string().nullable(),
  periodUntil: z.string().nullable(),
  followers: nullableInt,
  following: nullableInt,
  postCount: nullableInt,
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

const REFRESH_MESSAGE = `Perbarui dashboard "Insight Instagram Miu & Mio" (slug: insight-instagram-miu-mio) dengan data insight Instagram terbaru untuk akun serial kucing Miu & Mio @${USERNAME}. Monitoring saja — jangan posting, mengubah, atau men-generate apa pun. Jangan pernah memulai sign-in baru atau memicu prompt verifikasi.

Langkah:
1. Jalankan \`/opt/hatch/bin/instagram-cli accounts\`, temukan akun username "${USERNAME}", pakai user_fbid-nya sebagai --account-id. Jangan pakai akun lain (bukan zerrko___, bukan jndsn_). Kalau username itu tidak ada, berhenti dan panggil saveSnapshot dengan reels kosong dan semua metrik null.
2. Jalankan \`/opt/hatch/bin/instagram-cli profile --account-id <fbid>\` untuk displayName (name), followers (follower_count), following (following_count), postCount (post_count).
3. Jalankan \`/opt/hatch/bin/instagram-cli insights-account --account-id <fbid> --time-range last_30_days\`.
4. Jalankan \`/opt/hatch/bin/instagram-cli insights-media-list --account-id <fbid> --content-type reels --sort-by views --time-range last_90_days\` (ikuti next_cursor bila ada, maksimal 100 reel).
5. Untuk reel TERBARU saja (published_at paling akhir), jalankan \`/opt/hatch/bin/instagram-cli insights-media --account-id <fbid> --media-id <media_id reel terbaru>\` untuk detailnya. Reel lain detailnya null.
6. Ekstrak hanya angka/label metriknya, lalu panggil action \`saveSnapshot\` artifact ini dengan:
   - username "${USERNAME}", displayName, retrievedAt (ISO dari retrieved_at insights-account), periodSince/periodUntil (dari period)
   - followers/following/postCount dari profile (kalau profile gagal, followers dari metrik followers_total, sisanya null)
   - accountViews (views) + accountViewsChangePct (change_ratio*100, null bila tidak ada), viewers, interactions (total_interactions), likes, comments, shares, saves, profileVisits (profile_visits) + profileVisitsChangePct, bioLinkTaps (bio_link_taps). Metrik berstatus "No data"/"Not available" atau tanpa value = null, bukan 0.
   - daily: gabungan breakdown date dari views, viewers, dan profile_visits: [{date, views, viewers, profileVisits}] urut tanggal naik. Tanggal yang tidak ada di salah satu breakdown = 0 untuk metrik itu.
   - reels: tiap baris jadi {label, permalink, publishedAt, views, likes, comments, shares, reposts, saves, viewers, follows, watchTimeLabel, avgWatchLabel, skipRateLabel, likeRateLabel, detail}. Label = judul episode singkat Bahasa Indonesia dari caption (mis. "Episode 1 — Miu Hilang Tujuh Menit"), maksimal 80 karakter — jangan salin caption utuh. Untuk reel selain yang terbaru: saves/viewers/follows/watchTimeLabel/avgWatchLabel/skipRateLabel/likeRateLabel/detail = null. Untuk reel terbaru isi dari insights-media: saves, viewers, follows, watchTimeLabel (value watch_time, mis. "48m 23s"), avgWatchLabel (avg_watch_time), skipRateLabel (skip_rate), likeRateLabel (like_rate), detail = {viewSources, countries, genders, ages} dari breakdowns metrik views (view_source, country, gender, age), tiap item {label, share} apa adanya (maksimal 10 per daftar); breakdown yang tidak ada = daftar kosong.
7. Kalau CLI gagal total (akun tidak terhubung / rate limit 429 — berhenti, jangan ulangi), jangan mengarang angka: panggil saveSnapshot dengan username "${USERNAME}", displayName null, retrievedAt waktu sekarang ISO, periodSince/periodUntil null, semua metrik null, daily [], reels [] supaya data lama tetap tampil dan kegagalan tercatat.`;

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the latest stored Instagram insight snapshot for @stulimcats___ (Miu & Mio: account metrics, per-episode reel metrics, daily series, snapshot history) plus refresh status.",
    request: z.object({}),
    response: z.object({
      snapshot: z
        .object({
          username: z.string(),
          displayName: z.string().nullable(),
          retrievedAt: z.string(),
          periodSince: z.string().nullable(),
          periodUntil: z.string().nullable(),
          followers: nullableInt,
          following: nullableInt,
          postCount: nullableInt,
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
          totalLikes: z.number().int(),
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
        .limit(KEEP_SNAPSHOTS);
      const latest = snaps[0];
      const status = await refreshStatus(ctx, REFRESH_KEY);
      if (!latest) return { snapshot: null, reels: [], history: [], status };

      const latestReels = await db
        .select()
        .from(schema.reels)
        .where(eq(schema.reels.snapshotId, latest.id))
        .orderBy(desc(schema.reels.views));

      const ids = snaps.map((s) => s.id);
      const allReels = ids.length
        ? await db.select().from(schema.reels).where(inArray(schema.reels.snapshotId, ids))
        : [];
      const viewTotals = new Map<number, number>();
      const likeTotals = new Map<number, number>();
      for (const r of allReels) {
        viewTotals.set(r.snapshotId, (viewTotals.get(r.snapshotId) ?? 0) + r.views);
        likeTotals.set(r.snapshotId, (likeTotals.get(r.snapshotId) ?? 0) + r.likes);
      }

      let daily: z.infer<typeof dailyPoint>[] = [];
      try {
        daily = z.array(dailyPoint).parse(JSON.parse(latest.dailyJson));
      } catch {
        daily = [];
      }

      return {
        snapshot: {
          username: latest.username,
          displayName: latest.displayName,
          retrievedAt: latest.retrievedAt.toISOString(),
          periodSince: latest.periodSince,
          periodUntil: latest.periodUntil,
          followers: latest.followers,
          following: latest.following,
          postCount: latest.postCount,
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
        reels: latestReels.map((r) => {
          let detail: z.infer<typeof reelDetail> | null = null;
          if (r.detailJson) {
            try {
              detail = reelDetail.parse(JSON.parse(r.detailJson));
            } catch {
              detail = null;
            }
          }
          return {
            label: r.label,
            permalink: r.permalink,
            publishedAt: r.publishedAt,
            views: r.views,
            likes: r.likes,
            comments: r.comments,
            shares: r.shares,
            reposts: r.reposts,
            saves: r.saves,
            viewers: r.viewers,
            follows: r.follows,
            watchTimeLabel: r.watchTimeLabel,
            avgWatchLabel: r.avgWatchLabel,
            skipRateLabel: r.skipRateLabel,
            likeRateLabel: r.likeRateLabel,
            detail,
          };
        }),
        history: [...snaps].reverse().map((s) => ({
          retrievedAt: s.retrievedAt.toISOString(),
          followers: s.followers,
          totalReelViews: viewTotals.get(s.id) ?? 0,
          totalLikes: likeTotals.get(s.id) ?? 0,
        })),
        status,
      };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Starts a background refresh of @stulimcats___ Instagram insights via the user's agent and the Instagram connector; results arrive through saveSnapshot.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message: REFRESH_MESSAGE,
        expectsAction: "saveSnapshot",
        label: "insight Instagram Miu & Mio",
        timeoutMs: 5 * 60 * 1000,
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveSnapshot: defineAction({
    description:
      "Saves one extracted Instagram insight snapshot for @stulimcats___ (account metrics + per-episode reel metrics); an empty snapshot is recorded as a failed refresh and keeps stored data.",
    request: snapshotInput,
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: args,
        label: "insight Instagram Miu & Mio",
        isEmpty: (d) =>
          d.username !== USERNAME ||
          (d.reels.length === 0 && d.followers === null && d.accountViews === null),
        save: async (d) => {
          const [inserted] = await db
            .insert(schema.snapshots)
            .values({
              retrievedAt: new Date(d.retrievedAt),
              username: d.username,
              displayName: d.displayName,
              periodSince: d.periodSince,
              periodUntil: d.periodUntil,
              followers: d.followers,
              following: d.following,
              postCount: d.postCount,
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
                saves: r.saves,
                viewers: r.viewers,
                follows: r.follows,
                watchTimeLabel: r.watchTimeLabel,
                avgWatchLabel: r.avgWatchLabel,
                skipRateLabel: r.skipRateLabel,
                likeRateLabel: r.likeRateLabel,
                detailJson: r.detail ? JSON.stringify(r.detail) : null,
              })),
            );
          }
          const keep = await db
            .select({ id: schema.snapshots.id })
            .from(schema.snapshots)
            .orderBy(desc(schema.snapshots.id))
            .limit(KEEP_SNAPSHOTS);
          const oldestKept = keep[keep.length - 1];
          if (oldestKept && keep.length === KEEP_SNAPSHOTS) {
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
