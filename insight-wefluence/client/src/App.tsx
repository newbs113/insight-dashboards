import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  CalendarClock,
  CircleCheck,
  Clock3,
  ExternalLink,
  Eye,
  Hourglass,
  PiggyBank,
  RefreshCw,
  Target,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Submission = Dashboard["submissions"][number];
type Snapshot = Dashboard["history"][number];

const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat("id-ID");

function formatWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatDateId(dateStr: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateStr}T05:00:00.000Z`));
}

function daysUntil(deadlineDate: string): number {
  const todayWib = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const ms = Date.parse(`${deadlineDate}T00:00:00Z`) - Date.parse(`${todayWib}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

function sourceLabel(source: string): string {
  if (source === "baseline") return "Data awal 16 Des 2026";
  if (source === "wefluence") return "Dashboard Wefluence";
  return source;
}

function statusStyle(status: string): { bg: string; fg: string; Icon: typeof Clock3 } {
  const s = status.toLowerCase();
  if (s.includes("setuju") || s.includes("approved"))
    return { bg: "var(--green-bg)", fg: "var(--accent-strong)", Icon: CircleCheck };
  if (s.includes("tolak") || s.includes("rejected"))
    return { bg: "var(--red-bg)", fg: "var(--red)", Icon: XCircle };
  return { bg: "var(--amber-bg)", fg: "var(--amber)", Icon: Hourglass };
}

function platformColor(platform: string): string {
  const p = platform.toLowerCase();
  if (p.includes("tiktok")) return "var(--tiktok)";
  if (p.includes("instagram")) return "var(--instagram)";
  if (p.includes("youtube") || p.includes("shorts")) return "var(--red)";
  return "var(--accent-strong)";
}

function Delta({ value, format }: { value: number | null; format: (n: number) => string }) {
  if (value == null || value === 0) return null;
  return (
    <span
      className="inline-flex items-center gap-0.5 font-bold"
      style={{ color: value > 0 ? "var(--lime)" : "#fca5a5" }}
    >
      <TrendingUp size={14} aria-hidden className={value < 0 ? "rotate-180" : undefined} />
      {value > 0 ? "+" : "−"}
      {format(Math.abs(value))}
    </span>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: 30_000,
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsight({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const data = dashboard.data;
  const campaign = data?.campaign ?? null;
  const latest = data?.latest ?? null;
  const history = data?.history ?? [];
  const prev = history.length >= 2 ? (history[history.length - 2] ?? null) : null;

  const earnings = latest?.earningsIdr ?? null;
  const views = latest?.totalVerifiedViews ?? null;
  const threshold = campaign?.withdrawalThresholdIdr ?? 25_000;
  const rate = campaign?.ratePer1000Idr ?? 6000;
  const progress =
    earnings != null && threshold > 0 ? Math.min(100, (earnings / threshold) * 100) : 0;
  const remainingIdr = earnings != null ? Math.max(0, threshold - earnings) : null;
  const viewsNeeded =
    remainingIdr != null && rate > 0 ? Math.ceil((remainingIdr / rate) * 1000) : null;
  const deadlineDays = campaign ? daysUntil(campaign.deadlineDate) : null;
  const viewsPerDay =
    viewsNeeded != null && viewsNeeded > 0 && deadlineDays != null && deadlineDays > 0
      ? Math.ceil(viewsNeeded / deadlineDays)
      : null;
  const deltaViews = latest && prev ? latest.totalVerifiedViews - prev.totalVerifiedViews : null;
  const deltaEarnings = latest && prev ? latest.earningsIdr - prev.earningsIdr : null;
  const budgetSnap =
    [...history]
      .reverse()
      .find((h) => h.budgetRemainingPercent != null || h.budgetRemainingIdr != null) ?? null;
  const budgetIsLatest = budgetSnap != null && latest != null && budgetSnap.id === latest.id;
  const totalSubs = data?.submissions.length ?? 0;
  const refreshing = refresh.isPending || (data?.status.running ?? false);
  const deadlineSoon = deadlineDays != null && deadlineDays <= 3;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-2 sm:px-6">
        <header className="pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--accent-strong)]">
              Wefluence · Kampanye clipping
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--green-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-strong)]">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              Auto-update tiap 15 menit
            </span>
          </div>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {campaign?.name ?? "PODCAST POJOK SUMATALK"}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-[var(--surface)] px-3 py-1 font-bold shadow-sm">
              {idr.format(rate)}{" "}
              <span className="font-semibold text-[var(--dim)]">/ 1.000 views</span>
            </span>
            <span className="rounded-full bg-[var(--surface)] px-3 py-1 font-bold shadow-sm">
              Batas penarikan {idr.format(threshold)}
            </span>
            {campaign && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold shadow-sm"
                style={{
                  backgroundColor: deadlineSoon ? "var(--amber-bg)" : "var(--surface)",
                  color: deadlineSoon ? "var(--amber)" : "var(--text)",
                }}
              >
                <CalendarClock size={15} aria-hidden />
                Deadline {formatDateId(campaign.deadlineDate)}
                {deadlineDays != null && deadlineDays >= 0 && (
                  <span>· {deadlineDays === 0 ? "hari ini!" : `${deadlineDays} hari lagi`}</span>
                )}
                {deadlineDays != null && deadlineDays < 0 && <span>· sudah lewat</span>}
              </span>
            )}
          </div>
        </header>

        {dashboard.isPending && <p className="py-16 text-center text-[var(--dim)]">Memuat insight…</p>}
        {dashboard.isError && (
          <div className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] p-5">
            <p className="font-semibold">Insight gagal dimuat.</p>
            <p className="mt-1 text-sm text-[var(--dim)]">Coba muat ulang; data tersimpan tidak hilang.</p>
            <button
              type="button"
              onClick={() => dashboard.refetch()}
              className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-bold text-[var(--on-accent)]"
            >
              Muat ulang
            </button>
          </div>
        )}

        {data && (
          <>
            <section
              aria-label="Penghasilan dan views terverifikasi"
              className="mt-6 overflow-hidden rounded-3xl p-5 text-[var(--hero-text)] shadow-lg sm:p-7"
              style={{ background: "linear-gradient(135deg, var(--hero-bg) 0%, var(--hero-bg-2) 100%)" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[var(--hero-dim)]">
                    <Wallet size={16} aria-hidden />
                    Penghasilan{latest?.earningsIsEstimate ? " (estimasi)" : ""}
                  </p>
                  <p className="mt-1 text-5xl font-extrabold tabular-nums tracking-tight sm:text-6xl">
                    {earnings != null ? idr.format(earnings) : "Belum terbaca"}
                  </p>
                  {deltaEarnings != null && deltaEarnings !== 0 && (
                    <p className="mt-1 text-sm text-[var(--hero-dim)]">
                      <Delta value={deltaEarnings} format={(n) => idr.format(n)} /> dari pengecekan sebelumnya
                    </p>
                  )}
                </div>
                <div className="sm:text-right">
                  <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[var(--hero-dim)] sm:justify-end">
                    <Eye size={16} aria-hidden />
                    Views terverifikasi
                  </p>
                  <p className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight sm:text-5xl">
                    {views != null ? num.format(views) : "—"}
                  </p>
                  {deltaViews != null && deltaViews !== 0 && (
                    <p className="mt-1 text-sm text-[var(--hero-dim)]">
                      <Delta value={deltaViews} format={(n) => num.format(n)} /> dari pengecekan sebelumnya
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-bold">Progress ke batas penarikan</span>
                  <span className="tabular-nums text-[var(--hero-dim)]">
                    {earnings != null ? idr.format(earnings) : "—"} / {idr.format(threshold)}
                    {earnings != null && (
                      <b className="ml-2 text-[var(--lime)]">
                        {progress.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
                      </b>
                    )}
                  </span>
                </div>
                <div
                  className="mt-2 h-4 overflow-hidden rounded-full bg-black/35"
                  role="progressbar"
                  aria-label={`Progress menuju batas penarikan ${idr.format(threshold)}`}
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-[var(--lime)] transition-[width] duration-500"
                    style={{ width: `${Math.max(progress, earnings ? 2 : 0)}%` }}
                  />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--hero-dim)]">
                  {earnings == null ? (
                    "Penghasilan belum terbaca dari Wefluence — angka akan muncul setelah pengecekan berikutnya berhasil, bukan dianggap nol."
                  ) : remainingIdr != null && remainingIdr > 0 ? (
                    <>
                      Kurang <b className="text-[var(--hero-text)]">{idr.format(remainingIdr)}</b> lagi — sekitar{" "}
                      <b className="text-[var(--hero-text)]">{num.format(viewsNeeded ?? 0)} views</b> terverifikasi lagi
                      {viewsPerDay != null && <> (≈{num.format(viewsPerDay)} views/hari sampai deadline)</>}.
                    </>
                  ) : (
                    <b className="text-[var(--lime)]">
                      Sudah melewati batas penarikan {idr.format(threshold)} — saldo bisa ditarik.
                    </b>
                  )}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-white/15 rounded-2xl bg-black/25 py-3 text-center">
                <div>
                  <p className="flex items-center justify-center gap-1 text-2xl font-extrabold tabular-nums">
                    <CircleCheck size={19} className="text-[var(--lime)]" aria-hidden />
                    {latest?.approvedCount ?? "—"}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--hero-dim)]">Disetujui</p>
                </div>
                <div>
                  <p className="flex items-center justify-center gap-1 text-2xl font-extrabold tabular-nums">
                    <Hourglass size={19} className="text-amber-300" aria-hidden />
                    {latest?.pendingCount ?? "—"}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--hero-dim)]">Diproses</p>
                </div>
                <div>
                  <p className="flex items-center justify-center gap-1 text-2xl font-extrabold tabular-nums">
                    <XCircle size={19} className="text-red-300" aria-hidden />
                    {latest?.rejectedCount ?? "—"}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--hero-dim)]">Ditolak</p>
                </div>
              </div>
            </section>

            <section aria-label="Ringkasan kampanye" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                  <PiggyBank size={15} aria-hidden />
                  Sisa budget kampanye
                </p>
                {budgetSnap ? (
                  <>
                    <p className="mt-1.5 text-3xl font-extrabold tabular-nums tracking-tight">
                      {budgetSnap.budgetRemainingPercent != null
                        ? `${num.format(budgetSnap.budgetRemainingPercent)}%`
                        : idr.format(budgetSnap.budgetRemainingIdr ?? 0)}
                    </p>
                    {budgetSnap.budgetRemainingPercent != null && budgetSnap.budgetRemainingIdr != null && (
                      <p className="text-sm font-semibold tabular-nums text-[var(--dim)]">
                        {idr.format(budgetSnap.budgetRemainingIdr)}
                      </p>
                    )}
                    {budgetSnap.budgetRemainingPercent != null && (
                      <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
                        role="progressbar"
                        aria-label="Sisa budget kampanye"
                        aria-valuenow={budgetSnap.budgetRemainingPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${budgetSnap.budgetRemainingPercent}%`,
                            backgroundColor:
                              budgetSnap.budgetRemainingPercent <= 15
                                ? "var(--red)"
                                : budgetSnap.budgetRemainingPercent <= 35
                                  ? "var(--amber)"
                                  : "var(--accent)",
                          }}
                        />
                      </div>
                    )}
                    <p className="mt-1.5 text-xs text-[var(--dim)]">
                      {budgetIsLatest
                        ? "Dari pengecekan terakhir"
                        : `Terakhir terbaca ${formatWib(budgetSnap.checkedAt)} WIB`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-2xl font-extrabold tracking-tight">Belum terbaca</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                      Sisa budget belum tercatat di snapshot tersimpan — akan terisi pada pengecekan
                      Wefluence berikutnya (tiap 15 menit).
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                  <CalendarClock size={15} aria-hidden />
                  Deadline kampanye
                </p>
                <p
                  className="mt-1.5 text-3xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: deadlineSoon ? "var(--amber)" : "var(--text)" }}
                >
                  {deadlineDays == null
                    ? "—"
                    : deadlineDays < 0
                      ? "Lewat"
                      : deadlineDays === 0
                        ? "Hari ini"
                        : `${deadlineDays} hari`}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                  {campaign ? formatDateId(campaign.deadlineDate) : "28 Desember 2026"}
                </p>
              </div>

              <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                  <CircleCheck size={15} aria-hidden />
                  Konten terkirim
                </p>
                <p className="mt-1.5 text-3xl font-extrabold tabular-nums tracking-tight">
                  {latest?.approvedCount ?? "—"}
                  <span className="text-lg font-bold text-[var(--dim)]">/{totalSubs} disetujui</span>
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                  {latest
                    ? `${latest.pendingCount} diproses · ${latest.rejectedCount} ditolak`
                    : "Status belum terbaca"}
                </p>
              </div>

              <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                  <Target size={15} aria-hidden />
                  Kejar batas penarikan
                </p>
                {viewsNeeded == null ? (
                  <>
                    <p className="mt-1.5 text-2xl font-extrabold tracking-tight">Belum terbaca</p>
                    <p className="mt-1 text-xs text-[var(--dim)]">Dihitung setelah penghasilan terbaca.</p>
                  </>
                ) : viewsNeeded === 0 ? (
                  <>
                    <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-[var(--accent-strong)]">
                      Tercapai
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--dim)]">Saldo sudah bisa ditarik.</p>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-3xl font-extrabold tabular-nums tracking-tight">
                      {num.format(viewsNeeded)}
                      <span className="text-lg font-bold text-[var(--dim)]"> views lagi</span>
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                      {viewsPerDay != null
                        ? `≈${num.format(viewsPerDay)} views/hari sampai deadline`
                        : `Tarif ${idr.format(rate)}/1.000 views`}
                    </p>
                  </>
                )}
              </div>
            </section>

            <section
              aria-label="Status update"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 shadow-sm"
            >
              <div className="min-w-0 text-sm">
                {latest ? (
                  <p className="font-bold">
                    Update terakhir:{" "}
                    {latest.source === "baseline"
                      ? `${formatDateId(latest.checkedAt.slice(0, 10))} (data awal)`
                      : `${formatWib(latest.checkedAt)} WIB`}
                  </p>
                ) : (
                  <p className="font-bold">Belum ada data insight tersimpan.</p>
                )}
                <p className="mt-0.5 text-[var(--dim)]">
                  Sumber: {latest ? sourceLabel(latest.source) : "—"} · update otomatis tiap 15 menit
                </p>
                {(data.status.running || data.status.error) && (
                  <RefreshStatusLine
                    status={data.status}
                    mutation={refresh}
                    locale="id-ID"
                    text={{
                      refreshing: "Sedang mengecek Wefluence…",
                      updated: "Update terakhir: {time} WIB",
                      lastUpdated: "Update terakhir: {time} WIB",
                      failed: "Pengecekan terakhir gagal; data di atas adalah data tersimpan terakhir.",
                      slow: "Pengecekan berjalan lebih lama dari biasanya; hasilnya tetap akan masuk.",
                    }}
                    className="mt-0.5 text-[var(--dim)]"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => refresh.mutate()}
                disabled={refreshing}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--on-accent)] disabled:opacity-60"
              >
                <RefreshCw size={17} className={refreshing ? "animate-spin" : undefined} aria-hidden />
                {refreshing ? "Mengecek…" : "Perbarui sekarang"}
              </button>
            </section>

            <section aria-label="Konten terkirim" className="mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold tracking-tight">Konten terkirim</h2>
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {totalSubs} konten
                  {views != null && <> · {num.format(views)} views terverifikasi total</>}
                </p>
              </div>
              {data.submissions.length === 0 ? (
                <p className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">
                  Belum ada konten tercatat. Tekan “Perbarui sekarang” untuk mengecek dashboard Wefluence.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {[...data.submissions]
                    .sort((a, b) => b.verifiedViews - a.verifiedViews)
                    .map((sub) => (
                      <SubmissionCard key={sub.id} sub={sub} totalViews={views ?? 0} rate={rate} />
                    ))}
                </ul>
              )}
              <p className="mt-3 text-sm font-semibold text-[var(--amber)]">
                Jangan hapus atau sembunyikan konten sebelum pembayaran diproses.
              </p>
            </section>

            <TrendSection history={history} />
          </>
        )}
      </main>
    </div>
  );
}

function SubmissionCard({
  sub,
  totalViews,
  rate,
}: {
  sub: Submission;
  totalViews: number;
  rate: number;
}) {
  const { bg, fg, Icon } = statusStyle(sub.status);
  const share = totalViews > 0 ? (sub.verifiedViews / totalViews) * 100 : 0;
  const estEarnings = Math.round((sub.verifiedViews / 1000) * rate);
  return (
    <li className="overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] shadow-sm">
      <div className="h-1.5" style={{ backgroundColor: platformColor(sub.platform) }} aria-hidden />
      <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-extrabold">
            {sub.platform} <span className="font-semibold text-[var(--dim)]">{sub.handle}</span>
          </p>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold"
            style={{ backgroundColor: bg, color: fg }}
          >
            <Icon size={15} aria-hidden />
            {sub.status}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-2">
          <div>
            <p className="text-3xl font-extrabold tabular-nums tracking-tight">
              {num.format(sub.verifiedViews)}
            </p>
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
              Views terverifikasi
            </p>
          </div>
          <div>
            <p className="text-xl font-extrabold tabular-nums">{idr.format(estEarnings)}</p>
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
              Estimasi dari konten ini
            </p>
          </div>
          {sub.submittedDate && (
            <p className="pb-0.5 text-sm font-semibold text-[var(--dim)]">
              Terkirim {formatDateId(sub.submittedDate)}
            </p>
          )}
        </div>
        {totalViews > 0 && (
          <div className="mt-3">
            <div
              className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
              role="progressbar"
              aria-label={`Kontribusi views ${sub.platform} ${sub.handle}`}
              aria-valuenow={Math.round(share)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.max(share, sub.verifiedViews > 0 ? 2 : 0)}%` }}
              />
            </div>
            <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
              {share.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari total views terverifikasi
            </p>
          </div>
        )}
        {sub.note && <p className="mt-2 text-sm text-[var(--dim)]">{sub.note}</p>}
        <a
          href={sub.url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 font-bold text-[var(--accent-strong)]"
          aria-label={`Buka konten ${sub.platform} ${sub.handle}`}
        >
          Buka konten
          <ExternalLink size={15} aria-hidden />
        </a>
      </div>
    </li>
  );
}

function TrendSection({ history }: { history: Snapshot[] }) {
  const [metric, setMetric] = useState<"views" | "earnings">("views");
  const points = useMemo(
    () =>
      history.map((h) => ({
        at: h.checkedAt,
        value: metric === "views" ? h.totalVerifiedViews : h.earningsIdr,
      })),
    [history, metric],
  );
  const max = Math.max(...points.map((p) => p.value), 1);
  const W = 640;
  const H = 180;
  const PAD = 12;
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? W / 2 : PAD + (i / (points.length - 1)) * (W - PAD * 2);
    const y = H - PAD - (p.value / max) * (H - PAD * 2);
    return { x, y, ...p };
  });
  const line = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const area = coords.length > 1 ? `${PAD},${H - PAD} ${line} ${W - PAD},${H - PAD}` : "";
  const first = points[0]?.value ?? 0;
  const last = points[points.length - 1]?.value ?? 0;
  const totalDelta = last - first;
  const fmt = (n: number) => (metric === "views" ? num.format(n) : idr.format(n));

  return (
    <section aria-label="Riwayat insight" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">Tren snapshot</h2>
        <div className="flex rounded-full bg-[var(--surface-2)] p-1" role="group" aria-label="Pilih metrik grafik">
          {(
            [
              ["views", "Views"],
              ["earnings", "Penghasilan"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={metric === value}
              onClick={() => setMetric(value)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                metric === value ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-5 shadow-sm">
        {history.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">
            Riwayat akan muncul setelah update pertama dari Wefluence.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="text-3xl font-extrabold tabular-nums tracking-tight">{fmt(last)}</p>
              {history.length > 1 && totalDelta !== 0 && (
                <p
                  className="inline-flex items-center gap-1 font-bold"
                  style={{ color: totalDelta > 0 ? "var(--accent-strong)" : "var(--red)" }}
                >
                  <TrendingUp size={16} aria-hidden className={totalDelta < 0 ? "rotate-180" : undefined} />
                  {totalDelta > 0 ? "+" : "−"}
                  {fmt(Math.abs(totalDelta))}
                  <span className="font-semibold text-[var(--dim)]">
                    sejak snapshot pertama ({history.length} pengecekan)
                  </span>
                </p>
              )}
              {history.length > 1 && totalDelta === 0 && (
                <p className="font-semibold text-[var(--dim)]">
                  Belum bergerak dari {history.length} pengecekan terakhir.
                </p>
              )}
            </div>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="mt-2 h-40 w-full"
              role="img"
              aria-label={`Grafik ${metric === "views" ? "views terverifikasi" : "penghasilan"} dari ${history.length} kali pengecekan, nilai terakhir ${fmt(last)}`}
            >
              {area && <polygon points={area} fill="var(--accent)" opacity="0.14" />}
              {coords.length > 1 && (
                <polyline
                  points={line}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {coords.map((c, i) => (
                <circle
                  key={c.at}
                  cx={c.x}
                  cy={c.y}
                  r={i === coords.length - 1 ? 6 : 4}
                  fill={i === coords.length - 1 ? "var(--lime-strong)" : "var(--accent)"}
                />
              ))}
            </svg>
            {history.length === 1 && (
              <p className="mt-1 text-sm text-[var(--dim)]">
                Baru satu titik data — grafik tren terbentuk setelah update berikutnya.
              </p>
            )}
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {[...history]
                .reverse()
                .slice(0, 12)
                .map((h, i, arr) => {
                  const prevSnap = arr[i + 1];
                  const deltaViews = prevSnap ? h.totalVerifiedViews - prevSnap.totalVerifiedViews : null;
                  return (
                    <li
                      key={h.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm"
                    >
                      <span className="font-semibold">
                        {h.source === "baseline"
                          ? formatDateId(h.checkedAt.slice(0, 10))
                          : `${formatWib(h.checkedAt)} WIB`}
                        <span className="ml-2 font-normal text-[var(--dim)]">{sourceLabel(h.source)}</span>
                      </span>
                      <span className="tabular-nums text-[var(--dim)]">
                        <b className="text-[var(--text)]">{num.format(h.totalVerifiedViews)}</b> views
                        {deltaViews != null && deltaViews !== 0 && (
                          <span
                            className={
                              deltaViews > 0
                                ? "font-bold text-[var(--accent-strong)]"
                                : "font-bold text-[var(--red)]"
                            }
                          >
                            {" "}
                            ({deltaViews > 0 ? "+" : ""}
                            {num.format(deltaViews)})
                          </span>
                        )}{" "}
                        · <b className="text-[var(--text)]">{idr.format(h.earningsIdr)}</b>
                        {h.budgetRemainingPercent != null && (
                          <>
                            {" "}
                            · budget sisa{" "}
                            <b className="text-[var(--text)]">{num.format(h.budgetRemainingPercent)}%</b>
                          </>
                        )}
                      </span>
                      {h.note && <span className="w-full text-[var(--dim)]">{h.note}</span>}
                    </li>
                  );
                })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
