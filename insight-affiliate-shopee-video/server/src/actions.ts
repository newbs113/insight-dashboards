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
import { asc, desc } from "drizzle-orm";
import * as schema from "./schema";

const REFRESH_KEY = "shopee-insight";

const videoSchema = z.object({
  title: z.string(),
  product: z.string(),
  shopeeStatus: z.string(),
  note: z.string(),
});
const candidateSchema = z.object({
  name: z.string(),
  priceIdr: z.number().nullable(),
  commissionNote: z.string(),
  estShopeeVideoIdr: z.number().nullable(),
});

const snapshotSchema = z.object({
  id: z.number(),
  capturedAt: z.string(),
  capturedLabel: z.string(),
  clicks: z.number(),
  orders: z.number(),
  commissionIdr: z.number(),
  videoViews: z.number().nullable(),
  videosPosted: z.number().nullable(),
  paymentTaxComplete: z.boolean(),
  socialRegistered: z.boolean(),
  collectionItems: z.array(z.string()),
  videos: z.array(videoSchema),
  blockers: z.array(z.string()),
  candidates: z.array(candidateSchema),
  note: z.string(),
  source: z.string(),
});

// Snapshot awal dari pembacaan dashboard Shopee Affiliate Joe sendiri
// (16 Des 2026 dini hari WIB). Di-seed sekali saja bila tabel kosong.
const INITIAL = {
  capturedAt: new Date("2026-12-16T00:00:00+07:00"),
  capturedLabel: "16 Des 2026 dini hari WIB",
  clicks: 0,
  orders: 0,
  commissionIdr: 0,
  videoViews: null,
  videosPosted: null,
  paymentTaxComplete: false,
  socialRegistered: false,
  collectionItems: [
    "Phone Holder Hp Motor / Sepeda Waterproof Anti Air 360 (muncul 2x / duplikat)",
    "TERLARIS! ZACRO GUB P30 Original Holder Hp Motor Aluminium Alloy",
    "Open Ending Dompet Kartu Dan Uang Pria Wanita Card Holder Premium [LW.04]",
  ],
  videos: [
    {
      title: "Draft 01 — Dompet kartu slim",
      product: "Open Ending Dompet Kartu [LW.04]",
      shopeeStatus: "Belum terposting di Shopee Video",
      note: "Upload Shopee Video hanya dari aplikasi; Joe posting manual dengan produk dompet dari koleksi sebagai keranjang kuning.",
    },
    {
      title: "Draft 02 — Holder HP motor",
      product: "Holder HP motor waterproof / ZACRO GUB P30",
      shopeeStatus: "Versi Shopee Video siap, belum terkonfirmasi terposting",
      note: "Versi Instagram sudah posting; versi Shopee Video menunggu posting manual dari aplikasi.",
    },
    {
      title: "Draft 03 — Jas hujan setelan",
      product: "MERUS / Aimon jas hujan motor",
      shopeeStatus: "Versi Shopee Video siap, belum terkonfirmasi terposting",
      note: "Produk jas hujan masih perlu ditambahkan ke koleksi joecol.",
    },
    {
      title: "Draft 04 — Gas Spontan Acerbis V2",
      product: "Gas Spontan Acerbis V2 Universal Motor",
      shopeeStatus: "Versi Shopee Video dikirim ke Joe untuk posting manual",
      note: "CTA cek keranjang kuning; produk masih perlu ditambahkan ke koleksi joecol.",
    },
  ],
  blockers: [
    "Informasi pembayaran & pajak belum lengkap — komisi belum bisa dibayarkan",
    "Media sosial belum terdaftar di dashboard affiliate (@zerrko___ belum terhubung)",
    "Produk jas hujan & gas spontan belum masuk koleksi joecol",
    "Video Shopee Video belum terkonfirmasi terposting (upload hanya dari aplikasi Shopee)",
  ],
  candidates: [
    { name: "Gas Spontan Acerbis V2 Universal Motor", priceIdr: 50000, commissionNote: "Komisi Shopee Video 25%", estShopeeVideoIdr: 12500 },
    { name: "MERUS Jas Hujan Motor Pria Wanita Anti Air", priceIdr: 80000, commissionNote: "Komisi 15%", estShopeeVideoIdr: 12000 },
    { name: "Aimon Jas Hujan Motor Anti Air", priceIdr: 54400, commissionNote: "Komisi 11,5%", estShopeeVideoIdr: 5440 },
    { name: "Kahf Face Wash Pria", priceIdr: 43500, commissionNote: "Komisi 11,5%", estShopeeVideoIdr: 4350 },
    { name: "Dompet Kartu RFID LUNATERA88", priceIdr: 39000, commissionNote: "Komisi Shopee Video 5,5%", estShopeeVideoIdr: 2145 },
  ],
  note: "Dashboard affiliate aktif (tipe Perorangan), performa masih 0 klik / 0 pesanan / Rp0 komisi. Koleksi joecol \"All Stuff\" berisi 4 item (holder waterproof duplikat).",
  source: "Dashboard Shopee Affiliate Joe (affiliate.shopee.co.id), dibaca Omega 16 Des 2026 dini hari WIB",
};

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

type Row = typeof schema.snapshots.$inferSelect;
function toSnapshot(row: Row): z.infer<typeof snapshotSchema> {
  return {
    id: row.id,
    capturedAt: row.capturedAt.toISOString(),
    capturedLabel: row.capturedLabel,
    clicks: row.clicks,
    orders: row.orders,
    commissionIdr: row.commissionIdr,
    videoViews: row.videoViews,
    videosPosted: row.videosPosted,
    paymentTaxComplete: row.paymentTaxComplete,
    socialRegistered: row.socialRegistered,
    collectionItems: parseJson<string[]>(row.collectionItems, []),
    videos: parseJson<z.infer<typeof videoSchema>[]>(row.videos, []),
    blockers: parseJson<string[]>(row.blockers, []),
    candidates: parseJson<z.infer<typeof candidateSchema>[]>(row.candidates, []),
    note: row.note,
    source: row.source,
  };
}

async function ensureSeed(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select({ id: schema.snapshots.id }).from(schema.snapshots).limit(1);
  if (existing.length === 0) {
    await db.insert(schema.snapshots).values({
      ...INITIAL,
      collectionItems: JSON.stringify(INITIAL.collectionItems),
      videos: JSON.stringify(INITIAL.videos),
      blockers: JSON.stringify(INITIAL.blockers),
      candidates: JSON.stringify(INITIAL.candidates),
    });
  }
}

const REFRESH_MESSAGE = [
  "Perbarui insight Affiliate Shopee Video Joe untuk dashboard monitoring ini. Monitoring saja: jangan posting, jangan generate konten, jangan ubah apa pun di akun.",
  "Buka dashboard Shopee Affiliate Joe di affiliate.shopee.co.id (sesi login Joe yang tersimpan; jangan minta password di chat) dan, bila bisa diakses dari web, Pusat Kreator / insight Shopee Video.",
  "Baca angka sebenarnya yang tampil: total klik, total pesanan, total komisi (Rp), views Shopee Video dan jumlah video terposting bila tampil, status informasi pembayaran & pajak (lengkap/belum), apakah media sosial @zerrko___ sudah terdaftar, isi koleksi joecol \"All Stuff\", dan video Shopee Video yang sudah terposting beserta statusnya.",
  "Jangan mengarang angka. Field yang tidak tampil / tidak bisa dibaca isi null (videoViews, videosPosted) atau pertahankan daftar terakhir yang kamu ketahui dari konteks (collectionItems, videos, blockers, candidates) hanya bila memang tidak berubah menurut yang kamu lihat; bila ragu, tulis di note apa yang tidak terverifikasi.",
  "Lalu simpan hasilnya lewat action saveSnapshot yang diminta runtime: blocked=false, clicks, orders, commissionIdr, videoViews, videosPosted, paymentTaxComplete, socialRegistered, collectionItems (array string), videos (array {title, product, shopeeStatus, note}), blockers (array string penghambat saat ini), candidates (array {name, priceIdr, commissionNote, estShopeeVideoIdr}), note (ringkasan singkat Bahasa Indonesia), source (dari mana angka dibaca).",
  "Kalau login terhalang / dashboard tidak bisa dibuka, panggil saveSnapshot dengan blocked=true dan note berisi alasan terhalangnya; angka lain isi 0/null dan array kosong. Jangan mengubah data lama.",
].join("\n");

export const Actions = {
  getDashboard: defineAction({
    description: "Mengembalikan snapshot insight Shopee Video affiliate terbaru, riwayat snapshot untuk tren, dan status refresh terakhir.",
    request: z.object({}),
    response: z.object({
      latest: snapshotSchema.nullable(),
      history: z.array(
        z.object({
          capturedAt: z.string(),
          capturedLabel: z.string(),
          clicks: z.number(),
          orders: z.number(),
          commissionIdr: z.number(),
          videoViews: z.number().nullable(),
        }),
      ),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.snapshots).orderBy(desc(schema.snapshots.id)).limit(1);
      const all = await db.select().from(schema.snapshots).orderBy(asc(schema.snapshots.capturedAt));
      const latest = rows[0] ? toSnapshot(rows[0]) : null;
      return {
        latest,
        history: all.map((r) => ({
          capturedAt: r.capturedAt.toISOString(),
          capturedLabel: r.capturedLabel,
          clicks: r.clicks,
          orders: r.orders,
          commissionIdr: r.commissionIdr,
          videoViews: r.videoViews,
        })),
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
  }),

  refreshInsight: defineAction({
    description: "Memulai refresh insight Shopee Video affiliate di latar belakang: agent membaca dashboard Shopee Affiliate Joe lalu menyimpan snapshot baru lewat saveSnapshot.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message: REFRESH_MESSAGE,
        expectsAction: "saveSnapshot",
        label: "insight Shopee Video",
        timeoutMs: 10 * 60 * 1000,
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveSnapshot: defineAction({
    description: "Menyimpan snapshot insight Shopee Video hasil pembacaan dashboard affiliate; blocked=true mencatat refresh terhalang tanpa mengubah angka lama.",
    request: z.object({
      blocked: z.boolean().default(false),
      clicks: z.number().int().min(0).default(0),
      orders: z.number().int().min(0).default(0),
      commissionIdr: z.number().int().min(0).default(0),
      videoViews: z.number().int().min(0).nullable().default(null),
      videosPosted: z.number().int().min(0).nullable().default(null),
      paymentTaxComplete: z.boolean().default(false),
      socialRegistered: z.boolean().default(false),
      collectionItems: z.array(z.string()).default([]),
      videos: z.array(videoSchema).default([]),
      blockers: z.array(z.string()).default([]),
      candidates: z.array(candidateSchema).default([]),
      note: z.string().default(""),
      source: z.string().default("Dashboard Shopee Affiliate Joe"),
    }),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: args,
        label: "insight Shopee Video",
        isEmpty: () => false,
        save: async (data) => {
          if (data.blocked) {
            throw new Error(data.note || "Dashboard Shopee Affiliate tidak bisa dibuka saat refresh.");
          }
          const now = new Date();
          const label = now.toLocaleString("id-ID", {
            timeZone: "Asia/Jakarta",
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }) + " WIB";
          await ctx.db<typeof schema>().insert(schema.snapshots).values({
            capturedAt: now,
            capturedLabel: label,
            clicks: data.clicks,
            orders: data.orders,
            commissionIdr: data.commissionIdr,
            videoViews: data.videoViews,
            videosPosted: data.videosPosted,
            paymentTaxComplete: data.paymentTaxComplete,
            socialRegistered: data.socialRegistered,
            collectionItems: JSON.stringify(data.collectionItems),
            videos: JSON.stringify(data.videos),
            blockers: JSON.stringify(data.blockers),
            candidates: JSON.stringify(data.candidates),
            note: data.note,
            source: data.source,
          });
        },
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),
} satisfies ActionsModule;
