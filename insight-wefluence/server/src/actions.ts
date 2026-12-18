// Insight Wefluence — monitoring-only dashboard actions.
//
// Data flow: `refreshInsight` (scheduled every 15 minutes + manual button)
// starts a background agent task that reads Joe's Wefluence creator
// dashboard with his saved login and reports back through
// `saveInsightSnapshot`, which stores submissions + a history snapshot via
// the SDK refresh helpers. `getDashboard` only reads stored rows.
// `importInitialData` seeds the exact known baseline once (campaign terms
// and the two submissions as of 16 Dec 2026) and is a no-op afterwards.

import {
defineAction,
finishBackgroundRefresh,
refreshStatus,
refreshStatusSchema,
startBackgroundRefresh,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const REFRESH_KEY = "wefluence-insight";

const submissionSchema = z.object({
  id: z.number(),
  platform: z.string(),
  handle: z.string(),
  url: z.string(),
  status: z.string(),
  verifiedViews: z.number(),
  note: z.string().nullable(),
  submittedDate: z.string().nullable(),
  updatedAt: z.string(),
});

const snapshotSchema = z.object({
  id: z.number(),
  checkedAt: z.string(),
  totalVerifiedViews: z.number(),
  earningsIdr: z.number(),
  earningsIsEstimate: z.boolean(),
  approvedCount: z.number(),
  pendingCount: z.number(),
  rejectedCount: z.number(),
  budgetRemainingPercent: z.number().nullable(),
  budgetRemainingIdr: z.number().nullable(),
  note: z.string().nullable(),
  source: z.string(),
});

const dashboardResponse = z.object({
  campaign: z
    .object({
      id: z.number(),
      name: z.string(),
      ratePer1000Idr: z.number(),
      deadlineDate: z.string(),
      withdrawalThresholdIdr: z.number(),
      verificationCode: z.string().nullable(),
    })
    .nullable(),
  submissions: z.array(submissionSchema),
  latest: snapshotSchema.nullable(),
  history: z.array(snapshotSchema),
  status: refreshStatusSchema,
});

type SnapshotRow = typeof schema.snapshots.$inferSelect;

// Older refresh reports recorded the remaining campaign budget only inside
// the snapshot note (e.g. "sisa budget 69%"); surface that recorded value
// until structured budget fields take over. Never invents a number.
function budgetPercentFromNote(note: string | null): number | null {
  if (!note) return null;
  const m = note.match(/sisa budget(?: kampanye)?\s*(\d{1,3})\s*%/i);
  if (!m?.[1]) return null;
  const value = Number(m[1]);
  return value >= 0 && value <= 100 ? value : null;
}

function toSnapshot(row: SnapshotRow): z.infer<typeof snapshotSchema> {
  return {
    id: row.id,
    checkedAt: row.checkedAt.toISOString(),
    totalVerifiedViews: row.totalVerifiedViews,
    earningsIdr: row.earningsIdr,
    earningsIsEstimate: row.earningsIsEstimate,
    approvedCount: row.approvedCount,
    pendingCount: row.pendingCount,
    rejectedCount: row.rejectedCount,
    budgetRemainingPercent: row.budgetRemainingPercent ?? budgetPercentFromNote(row.note),
    budgetRemainingIdr: row.budgetRemainingIdr,
    note: row.note,
    source: row.source,
  };
}

async function loadDashboard(ctx: Ctx): Promise<z.infer<typeof dashboardResponse>> {
  const db = ctx.db<typeof schema>();
  const [campaign] = await db
    .select()
    .from(schema.campaigns)
    .orderBy(asc(schema.campaigns.id))
    .limit(1);
  const status = await refreshStatus(ctx, REFRESH_KEY);
  if (!campaign) {
    return { campaign: null, submissions: [], latest: null, history: [], status };
  }
  const subs = await db
    .select()
    .from(schema.submissions)
    .where(eq(schema.submissions.campaignId, campaign.id))
    .orderBy(asc(schema.submissions.platform), asc(schema.submissions.id));
  const historyDesc = await db
    .select()
    .from(schema.snapshots)
    .where(eq(schema.snapshots.campaignId, campaign.id))
    .orderBy(desc(schema.snapshots.checkedAt), desc(schema.snapshots.id))
    .limit(60);
  const history = [...historyDesc].reverse().map(toSnapshot);
  return {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      ratePer1000Idr: campaign.ratePer1000Idr,
      deadlineDate: campaign.deadlineDate,
      withdrawalThresholdIdr: campaign.withdrawalThresholdIdr,
      verificationCode: campaign.verificationCode,
    },
    submissions: subs.map((s) => ({
      id: s.id,
      platform: s.platform,
      handle: s.handle,
      url: s.url,
      status: s.status,
      verifiedViews: s.verifiedViews,
      note: s.note,
      submittedDate: s.submittedDate,
      updatedAt: s.updatedAt.toISOString(),
    })),
    latest: history.length > 0 ? (history[history.length - 1] ?? null) : null,
    history,
    status,
  };
}

const REFRESH_MESSAGE = `Perbarui data monitoring Wefluence untuk dashboard "Insight Wefluence" (slug: insight-wefluence). Ini tugas BACA SAJA: jangan posting, hapus, edit, atau submit apa pun.

Langkah:
1. Login ke Wefluence sebagai kreator Joe memakai login tersimpan (email/password, bukan Google), lalu buka https://wefluence.app/my-content dan halaman kampanye "PODCAST POJOK SUMATALK" bila perlu.
2. Kampanye: PODCAST POJOK SUMATALK, tarif Rp6.000 per 1.000 views terverifikasi, deadline 28 Desember 2026, batas penarikan Rp25.000.
3. Konten yang sudah terkirim (16 Desember 2026):
   - TikTok @tahusegiempat_: https://www.tiktok.com/@tahusegiempat_/video/7719745281918553351
   - Instagram @clippoooo___: https://www.instagram.com/clippoooo___/reel/Dg_rU5hMvok/
   Ada dua versi klip yang diposting ke TikTok dan Instagram (total 4 konten). Sertakan SEMUA konten kampanye ini yang tampil di dashboard Wefluence, bukan hanya dua URL di atas.
4. Catat persis seperti yang ditampilkan Wefluence untuk tiap konten: platform, handle akun, URL konten, status (mis. Diproses/Disetujui/Ditolak, sertakan alasan penolakan di note bila ada), dan views terverifikasi. Catat juga total views terverifikasi dan penghasilan/saldo yang ditampilkan Wefluence bila ada; bila penghasilan tidak ditampilkan, kosongkan earningsIdr (null) supaya dashboard menghitung estimasi dari tarif. Catat juga SISA BUDGET kampanye yang ditampilkan Wefluence: budgetRemainingPercent (persen sisa, mis. 75) dan/atau budgetRemainingIdr (nominal sisa) — isi yang benar-benar tampil saja; yang tidak tampil kosongkan (null), jangan menebak dan jangan isi 0.
5. Laporkan hasilnya lewat action yang diminta runtime dengan ok=true. Bila login/dashboard tidak bisa diakses atau datanya tidak ditemukan, laporkan ok=false dengan submissions kosong dan note berisi penyebabnya — jangan mengarang angka.`;

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the Wefluence monitoring dashboard data: campaign terms, submitted contents with status and verified views, latest insight snapshot, history, and refresh status.",
    request: z.object({}),
    response: dashboardResponse,
    async handler(ctx) {
      return loadDashboard(ctx);
    },
  }),

  refreshInsight: defineAction({
    description:
      "Starts a background check of Joe's Wefluence dashboard (campaign status, verified views, earnings, remaining campaign budget) and stores the result when it returns. Runs automatically every 15 minutes and from the dashboard's refresh button.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message: REFRESH_MESSAGE,
        expectsAction: "saveInsightSnapshot",
        timeoutMs: 300_000,
        label: "insight Wefluence",
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveInsightSnapshot: defineAction({
    description:
      "Stores a Wefluence insight check reported by the background refresh task: per-content status and verified views, total views and earnings. Failed or empty reports keep the stored data.",
    request: z.object({
      ok: z.boolean(),
      submissions: z
        .array(
          z.object({
            platform: z.string().trim().min(1).max(40),
            handle: z.string().trim().min(1).max(80),
            url: z.string().trim().min(1).max(500),
            status: z.string().trim().min(1).max(60),
            verifiedViews: z.number().int().min(0).max(1_000_000_000),
            note: z.string().trim().max(500).nullable().default(null),
          }),
        )
        .max(50)
        .default([]),
      totalVerifiedViews: z.number().int().min(0).max(1_000_000_000).nullable().default(null),
      earningsIdr: z.number().int().min(0).max(1_000_000_000).nullable().default(null),
      budgetRemainingPercent: z.number().int().min(0).max(100).nullable().default(null),
      budgetRemainingIdr: z.number().int().min(0).max(1_000_000_000_000).nullable().default(null),
      note: z.string().trim().max(1000).nullable().default(null),
    }),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: args,
        label: "insight Wefluence",
        isEmpty: (data) => !data.ok || data.submissions.length === 0,
        save: async (data) => {
          const db = ctx.db<typeof schema>();
          const [existing] = await db
            .select()
            .from(schema.campaigns)
            .orderBy(asc(schema.campaigns.id))
            .limit(1);
          const campaign =
            existing ??
            (
              await db
                .insert(schema.campaigns)
                .values({
                  name: "PODCAST POJOK SUMATALK",
                  ratePer1000Idr: 6000,
                  deadlineDate: "2026-12-28",
                  withdrawalThresholdIdr: 25000,
                  verificationCode: "zpfw8zhr",
                })
                .returning()
            )[0];
          if (!campaign) throw new Error("saveInsightSnapshot: campaign insert failed");

          const now = new Date();
          for (const sub of data.submissions) {
            const [found] = await db
              .select()
              .from(schema.submissions)
              .where(eq(schema.submissions.url, sub.url))
              .limit(1);
            if (found) {
              await db
                .update(schema.submissions)
                .set({
                  platform: sub.platform,
                  handle: sub.handle,
                  status: sub.status,
                  verifiedViews: sub.verifiedViews,
                  note: sub.note,
                  updatedAt: now,
                })
                .where(eq(schema.submissions.id, found.id));
            } else {
              await db.insert(schema.submissions).values({
                campaignId: campaign.id,
                platform: sub.platform,
                handle: sub.handle,
                url: sub.url,
                status: sub.status,
                verifiedViews: sub.verifiedViews,
                note: sub.note,
                submittedDate: null,
                updatedAt: now,
              });
            }
          }

          const totalViews =
            data.totalVerifiedViews ??
            data.submissions.reduce((sum, s) => sum + s.verifiedViews, 0);
          const earningsIsEstimate = data.earningsIdr == null;
          const earningsIdr =
            data.earningsIdr ?? Math.round((totalViews / 1000) * campaign.ratePer1000Idr);
          const countBy = (needle: string) =>
            data.submissions.filter((s) => s.status.toLowerCase().includes(needle)).length;
          await db.insert(schema.snapshots).values({
            campaignId: campaign.id,
            checkedAt: now,
            totalVerifiedViews: totalViews,
            earningsIdr,
            earningsIsEstimate,
            approvedCount: countBy("setuju") + countBy("approved"),
            pendingCount:
              countBy("proses") + countBy("pending") + countBy("review") + countBy("tunggu"),
            rejectedCount: countBy("tolak") + countBy("rejected"),
            budgetRemainingPercent: data.budgetRemainingPercent,
            budgetRemainingIdr: data.budgetRemainingIdr,
            note: data.note,
            source: "wefluence",
          });
        },
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  importInitialData: defineAction({
    description:
      "Seeds the exact known Wefluence baseline once (Sumatalk campaign terms and the two submissions of 16 Dec 2026, status Diproses, 0 verified views); does nothing when data already exists.",
    request: z.object({}),
    response: z.object({ imported: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.campaigns).limit(1);
      if (existing.length > 0) return { imported: false };

      const [campaign] = await db
        .insert(schema.campaigns)
        .values({
          name: "PODCAST POJOK SUMATALK",
          ratePer1000Idr: 6000,
          deadlineDate: "2026-12-28",
          withdrawalThresholdIdr: 25000,
          verificationCode: "zpfw8zhr",
        })
        .returning();
      if (!campaign) throw new Error("importInitialData: campaign insert failed");

      // Submitted 16 Dec 2026 (WIB); exact clock time was not recorded, so
      // the baseline snapshot is anchored at midday WIB and labeled by date.
      const submittedAt = new Date("2026-12-16T05:00:00.000Z");
      await db.insert(schema.submissions).values([
        {
          campaignId: campaign.id,
          platform: "TikTok",
          handle: "@tahusegiempat_",
          url: "https://www.tiktok.com/@tahusegiempat_/video/7719745281918553351",
          status: "Diproses",
          verifiedViews: 0,
          note: "Caption dicek manual oleh admin Wefluence.",
          submittedDate: "2026-12-16",
          updatedAt: submittedAt,
        },
        {
          campaignId: campaign.id,
          platform: "Instagram",
          handle: "@clippoooo___",
          url: "https://www.instagram.com/clippoooo___/reel/Dg_rU5hMvok/",
          status: "Diproses",
          verifiedViews: 0,
          note: null,
          submittedDate: "2026-12-16",
          updatedAt: submittedAt,
        },
      ]);
      await db.insert(schema.snapshots).values({
        campaignId: campaign.id,
        checkedAt: submittedAt,
        totalVerifiedViews: 0,
        earningsIdr: 0,
        earningsIsEstimate: true,
        approvedCount: 0,
        pendingCount: 2,
        rejectedCount: 0,
        note: "Data awal saat dua konten terkirim ke Wefluence, 16 Desember 2026.",
        source: "baseline",
      });
      ctx.invalidateQueries();
      return { imported: true };
    },
  }),
} satisfies ActionsModule;
