import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
Bookmark,
Clock,
Eye,
Heart,
MessageCircle,
PawPrint,
Play,
RefreshCw,
Repeat2,
Share2,
Sparkles,
Timer,
TrendingUp,
UserPlus,
Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { api, type ApiResponse } from "./api";
import miuImg from "./assets/miu.jpg";
import mioImg from "./assets/mio.jpg";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Reel = Dashboard["reels"][number];

const fmt = new Intl.NumberFormat("id-ID");
const num = (v: number | null | undefined) => (v === null || v === undefined ? "—" : fmt.format(v));

function fmtDateWib(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d) + " WIB";
}

function fmtDay(date: string | null): string {
  if (!date) return "—";
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(d);
}

function parseShare(share: string): number {
  const v = Number.parseFloat(share.replace("%", "").replace(",", "."));
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;
}

function Delta({ value, suffix }: { value: number; suffix?: string }) {
  if (value === 0) return <span className="text-[var(--dim)]">tetap{suffix ?? ""}</span>;
  const up = value > 0;
  return (
    <span style={{ color: up ? "var(--mint)" : "var(--accent)" }} className="font-extrabold">
      {up ? "▲" : "▼"} {fmt.format(Math.abs(value))}
      {suffix ?? ""}
    </span>
  );
}

function Kpi({
  icon,
  label,
  value,
  sub,
  color,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: ReactNode;
  color: string;
}) {
  return (
    <div className="anim-pop rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_6px_0_var(--border)]">
      <div
        className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-2xl text-white"
        style={{ background: color }}
      >
        {icon}
      </div>
      <p className="font-display text-3xl font-extrabold leading-none text-[var(--text)]">{value}</p>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">{label}</p>
      {sub ? <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

function ShareBars({
  title,
  items,
  color,
}: {
  title: string;
  items: { label: string; share: string }[];
  color: string;
}) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-extrabold text-[var(--text)]">{title}</p>
      <div className="space-y-2">
        {items.map((it) => (
          <div key={it.label}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-bold text-[var(--text)]">{it.label}</span>
              <span className="font-extrabold" style={{ color }}>
                {it.share}
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(3, parseShare(it.share))}%`, background: color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DailyChart({ daily }: { daily: NonNullable<Dashboard["snapshot"]>["daily"] }) {
  if (!daily.length) return null;
  const max = Math.max(1, ...daily.map((d) => d.views));
  const total = daily.reduce((a, d) => a + d.views, 0);
  return (
    <section className="rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_6px_0_var(--border)] sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-[var(--text)]">
          Views harian <span aria-hidden>📈</span>
        </h2>
        <p className="text-sm font-bold text-[var(--dim)]">
          total {fmt.format(total)} · tertinggi {fmt.format(max)}/hari
        </p>
      </div>
      <div className="mt-4 flex h-36 items-end gap-[3px]" role="img" aria-label={`Grafik views harian, total ${fmt.format(total)}`}>
        {daily.map((d) => (
          <div
            key={d.date}
            title={`${fmtDay(d.date)}: ${fmt.format(d.views)} views`}
            className="min-w-0 flex-1 rounded-t-full"
            style={{
              height: `${Math.max(3, (d.views / max) * 100)}%`,
              background:
                d.views === max && d.views > 0
                  ? "linear-gradient(180deg, var(--peach), var(--accent))"
                  : "linear-gradient(180deg, var(--lav), var(--accent))",
              opacity: d.views === 0 ? 0.25 : 1,
            }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs font-bold text-[var(--dim)]">
        <span>{fmtDay(daily[0]?.date ?? null)}</span>
        <span>{fmtDay(daily[daily.length - 1]?.date ?? null)}</span>
      </div>
    </section>
  );
}

function HistoryChart({ history }: { history: Dashboard["history"] }) {
  if (history.length < 2) return null;
  const values = history.map((h) => h.totalReelViews);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = Math.max(1, max - min);
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${36 - ((v - min) / range) * 30}`)
    .join(" ");
  const first = history[0];
  const last = history[history.length - 1];
  return (
    <section className="rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_6px_0_var(--border)] sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-[var(--text)]">
          Pertumbuhan views <span aria-hidden>🌱</span>
        </h2>
        <p className="text-sm font-bold text-[var(--dim)]">
          {history.length} kali update · sejak {first ? fmtDateWib(first.retrievedAt) : "—"}
        </p>
      </div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-3 h-24 w-full" role="img" aria-label="Grafik pertumbuhan total views antar update">
        <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex justify-between text-sm font-extrabold text-[var(--text)]">
        <span>{fmt.format(values[0] ?? 0)} views</span>
        <span>
          sekarang {fmt.format(last?.totalReelViews ?? 0)} views{" "}
          <Delta value={(last?.totalReelViews ?? 0) - (values[0] ?? 0)} />
        </span>
      </div>
    </section>
  );
}

function EpisodeCard({ reel, rank }: { reel: Reel; rank: number }) {
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <article className="anim-pop rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_6px_0_var(--border)]">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>
          {medals[rank] ?? "🐾"}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-extrabold leading-snug text-[var(--text)]">{reel.label}</h3>
          <p className="text-xs font-bold text-[var(--dim)]">Tayang {fmtDateWib(reel.publishedAt)}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl font-extrabold leading-none" style={{ color: "var(--accent)" }}>
            {fmt.format(reel.views)}
          </p>
          <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">views</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm font-extrabold text-[var(--text)]">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1">
          <Heart size={15} style={{ color: "var(--accent)" }} /> {fmt.format(reel.likes)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1">
          <MessageCircle size={15} style={{ color: "var(--sky)" }} /> {fmt.format(reel.comments)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1">
          <Share2 size={15} style={{ color: "var(--mint)" }} /> {fmt.format(reel.shares)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1">
          <Repeat2 size={15} style={{ color: "var(--lav)" }} /> {fmt.format(reel.reposts)}
        </span>
        {reel.saves !== null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1">
            <Bookmark size={15} style={{ color: "var(--peach)" }} /> {fmt.format(reel.saves)}
          </span>
        )}
      </div>
      <a
        href={reel.permalink}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold text-white"
        style={{ background: "linear-gradient(90deg, var(--peach), var(--accent), var(--lav))" }}
      >
        <Play size={16} /> Tonton di Instagram
      </a>
    </article>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: 60_000,
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const data = query.data;
  const snap = data?.snapshot ?? null;
  const reels = data?.reels ?? [];
  const history = data?.history ?? [];
  const totalViews = reels.reduce((a, r) => a + r.views, 0);
  const totalLikes = reels.reduce((a, r) => a + r.likes, 0);
  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const latestDetail =
    [...reels]
      .filter((r) => r.detail || r.watchTimeLabel)
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))[0] ?? null;
  const refreshing = refresh.isPending || (data?.status.running ?? false);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        {/* Hero */}
        <header
          className="relative mt-3 overflow-hidden rounded-[28px] border-2 border-[var(--border)] px-4 pb-6 pt-6 text-center shadow-[0_8px_0_var(--border)] sm:px-8"
          style={{
            background:
              "linear-gradient(150deg, #ffd6e4 0%, #ffe3c7 45%, #e3d7ff 100%)",
          }}
        >
          <PawPrint className="anim-wiggle absolute left-4 top-4 text-white/70" size={30} aria-hidden />
          <PawPrint className="anim-wiggle absolute bottom-5 right-5 rotate-12 text-white/60" size={38} aria-hidden />
          <PawPrint className="absolute right-10 top-6 -rotate-12 text-white/50" size={22} aria-hidden />
          <PawPrint className="absolute bottom-8 left-8 rotate-45 text-white/50" size={20} aria-hidden />

          <p className="relative inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#b8326e]">
            <Sparkles size={14} /> Insight Instagram
          </p>
          <h1 className="font-display relative mt-2 text-4xl font-extrabold leading-tight text-[#3b1f2e] sm:text-5xl">
            Miu <span className="text-[#ec4899]">&amp;</span> Mio
          </h1>
          <a
            href="https://www.instagram.com/stulimcats___/"
            target="_blank"
            rel="noreferrer"
            className="relative mt-1 inline-block min-h-8 text-base font-extrabold text-[#8a4b6b] underline decoration-wavy decoration-[#ec4899] underline-offset-4"
          >
            @{snap?.username ?? "stulimcats___"}
            {snap?.displayName ? ` · ${snap.displayName}` : ""}
          </a>

          <div className="relative mt-4 flex items-end justify-center gap-3 sm:gap-6">
            <figure className="anim-floaty w-20 shrink-0 sm:w-36">
              <img
                src={miuImg}
                alt="Miu, kucing tortoiseshell wajah belah hitam-oranye dengan lonceng perak"
                className="aspect-[3/4] w-full border-4 border-white object-cover shadow-lg"
                style={{ borderRadius: "58% 42% 55% 45% / 48% 55% 45% 52%" }}
              />
              <figcaption className="font-display mt-2 inline-block -rotate-3 rounded-full bg-[#fb923c] px-3 py-0.5 text-sm font-extrabold text-white shadow">
                Miu · usil 😼
              </figcaption>
            </figure>

            <div className="min-w-0 flex-1 pb-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8a4b6b] sm:text-xs sm:tracking-widest">
                Total views semua episode
              </p>
              <p className="font-display whitespace-nowrap text-5xl font-extrabold leading-none text-[#3b1f2e] sm:text-7xl">
                {snap ? fmt.format(totalViews) : "—"}
              </p>
              {prev && snap ? (
                <p className="mt-1 text-sm font-bold text-[#8a4b6b]">
                  <Delta value={totalViews - prev.totalReelViews} /> sejak update sebelumnya
                </p>
              ) : (
                <p className="mt-1 text-sm font-bold text-[#8a4b6b]">dari {reels.length} episode tayang</p>
              )}
              <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm font-extrabold text-[#3b1f2e]">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1">
                  <Users size={15} className="text-[#ec4899]" /> {num(snap?.followers)} followers
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1">
                  <Heart size={15} className="text-[#ec4899]" /> {snap ? fmt.format(totalLikes) : "—"} likes
                </span>
              </div>
            </div>

            <figure className="anim-floaty w-20 shrink-0 sm:w-36" style={{ animationDelay: "0.8s" }}>
              <img
                src={mioImg}
                alt="Mio, kucing tabby cokelat-abu dengan lonceng ungu"
                className="aspect-[3/4] w-full border-4 border-white object-cover shadow-lg"
                style={{ borderRadius: "42% 58% 45% 55% / 55% 48% 52% 45%" }}
              />
              <figcaption className="font-display mt-2 inline-block rotate-3 rounded-full bg-[#a78bfa] px-3 py-0.5 text-sm font-extrabold text-white shadow">
                Mio · kalem 😽
              </figcaption>
            </figure>
          </div>
        </header>

        {/* Refresh row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <RefreshStatusLine
              status={data?.status}
              mutation={refresh}
              locale="id-ID"
              text={{
                updated: "Terakhir diperbarui {time} · update otomatis tiap 10 menit 🐾",
                lastUpdated: "Terakhir diperbarui {time} · update otomatis tiap 10 menit 🐾",
                refreshing: "Lagi ngintip insight Miu & Mio… 🐱",
                failed: "Update terakhir gagal — angka di bawah dari update sebelumnya.",
                slow: "Update lagi jalan, agak lama…",
              }}
              className="text-sm font-bold text-[var(--dim)]"
            />
            {data && !data.status.asOf && !data.status.running && (
              <p className="text-sm font-bold text-[var(--dim)]">
                Belum pernah diperbarui · update otomatis tiap 10 menit 🐾
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={refreshing}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_rgba(0,0,0,0.15)] transition active:translate-y-0.5 disabled:opacity-50"
            style={{ background: "linear-gradient(90deg, var(--peach), var(--accent))" }}
          >
            <RefreshCw size={17} className={refreshing ? "animate-spin" : undefined} />
            {refreshing ? "Memperbarui…" : "Perbarui sekarang"}
          </button>
        </div>

        {query.isPending && (
          <p className="mt-10 text-center text-base font-bold text-[var(--dim)]">Membangunkan Miu &amp; Mio… 🐱💤</p>
        )}
        {query.isError && (
          <p className="mt-10 text-center text-base font-bold text-[var(--accent)]">
            Gagal memuat dashboard. Coba buka lagi sebentar ya.
          </p>
        )}

        {data && !snap && (
          <section className="mt-6 rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <p className="text-5xl" aria-hidden>🐾</p>
            <h2 className="font-display mt-2 text-2xl font-extrabold text-[var(--text)]">
              Belum ada data insight
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-sm font-semibold text-[var(--dim)]">
              Tekan “Perbarui sekarang” buat narik angka asli @stulimcats___ dari
              Instagram. Setelah itu dashboard ini update sendiri tiap 10 menit.
            </p>
          </section>
        )}

        {snap && (
          <div className="mt-5 space-y-5">
            {/* KPI bento */}
            <section aria-label="Angka utama">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi
                  icon={<Users size={20} />}
                  label="Followers"
                  value={num(snap.followers)}
                  sub={
                    prev && snap.followers !== null && prev.followers !== null ? (
                      <Delta value={snap.followers - prev.followers} suffix=" sejak update lalu" />
                    ) : (
                      `${num(snap.following)} following · ${num(snap.postCount)} postingan`
                    )
                  }
                  color="var(--accent)"
                />
                <Kpi
                  icon={<Eye size={20} />}
                  label="Viewers (30 hari)"
                  value={num(snap.viewers)}
                  sub={`views akun ${num(snap.accountViews)}`}
                  color="var(--lav)"
                />
                <Kpi
                  icon={<Heart size={20} />}
                  label="Interaksi (30 hari)"
                  value={num(snap.interactions)}
                  sub={`${num(snap.likes)} likes · ${num(snap.comments)} komentar`}
                  color="var(--peach)"
                />
                <Kpi
                  icon={<TrendingUp size={20} />}
                  label="Kunjungan profil"
                  value={num(snap.profileVisits)}
                  sub={`tap link bio ${num(snap.bioLinkTaps)}`}
                  color="var(--mint)"
                />
              </div>
              <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
                Angka 30 hari dari Instagram Insights, periode {fmtDay(snap.periodSince)} –{" "}
                {fmtDay(snap.periodUntil)} (biasanya telat sehari). Total views di atas dihitung dari
                views tiap episode, jadi paling mutakhir. Share {num(snap.shares)} · Save {num(snap.saves)} (30 hari).
              </p>
            </section>

            <DailyChart daily={snap.daily} />

            {/* Episodes */}
            <section aria-label="Episode">
              <h2 className="font-display mb-3 text-2xl font-extrabold text-[var(--text)]">
                Episode paling ramai <span aria-hidden>🎬</span>
              </h2>
              {reels.length ? (
                <div className="space-y-3">
                  {reels.map((reel, i) => (
                    <EpisodeCard key={reel.permalink} reel={reel} rank={i} />
                  ))}
                </div>
              ) : (
                <p className="rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm font-bold text-[var(--dim)]">
                  Belum ada episode yang terbaca. Nanti muncul sendiri setelah update berikutnya 🐾
                </p>
              )}
            </section>

            {/* Latest episode detail */}
            {latestDetail && (
              <section
                aria-label="Detail episode terbaru"
                className="rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_6px_0_var(--border)] sm:p-5"
              >
                <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">
                  Bedah episode terbaru <span aria-hidden>🔍</span>
                </h2>
                <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{latestDetail.label}</p>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <Clock className="mx-auto" size={20} style={{ color: "var(--accent)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {latestDetail.watchTimeLabel ?? "—"}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Total ditonton</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <Timer className="mx-auto" size={20} style={{ color: "var(--lav)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {latestDetail.avgWatchLabel ?? "—"}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Rata-rata nonton</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <UserPlus className="mx-auto" size={20} style={{ color: "var(--mint)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {num(latestDetail.follows)}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Followers baru</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <Eye className="mx-auto" size={20} style={{ color: "var(--sky)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {num(latestDetail.viewers)}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Penonton unik</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <Heart className="mx-auto" size={20} style={{ color: "var(--peach)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {latestDetail.likeRateLabel ?? "—"}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Like rate</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-center">
                    <Play className="mx-auto" size={20} style={{ color: "var(--accent)" }} />
                    <p className="font-display mt-1 text-2xl font-extrabold text-[var(--text)]">
                      {latestDetail.skipRateLabel ?? "—"}
                    </p>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">Skip 3 detik awal</p>
                  </div>
                </div>

                {latestDetail.detail && (
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <ShareBars title="Penonton datang dari 🧭" items={latestDetail.detail.viewSources} color="var(--accent)" />
                    <ShareBars title="Negara penonton 🌏" items={latestDetail.detail.countries} color="var(--mint)" />
                    <ShareBars title="Gender penonton 💗" items={latestDetail.detail.genders} color="var(--lav)" />
                    <ShareBars title="Umur penonton 🎂" items={latestDetail.detail.ages} color="var(--peach)" />
                  </div>
                )}
              </section>
            )}

            <HistoryChart history={history} />

            <footer className="pb-2 text-center text-xs font-semibold text-[var(--dim)]">
              <PawPrint className="mr-1 inline" size={13} aria-hidden />
              Sumber: Instagram Insights @{snap.username} · dibaca {fmtDateWib(snap.retrievedAt)} ·
              update otomatis tiap 10 menit
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}
