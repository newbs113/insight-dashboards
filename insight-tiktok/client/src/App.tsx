import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
CartesianGrid,
Line,
LineChart,
ResponsiveContainer,
Tooltip,
XAxis,
YAxis,
} from "recharts";
import { api, type ApiResponse } from "./api";
import miuImg from "./assets/miu.jpg";
import mioImg from "./assets/mio.jpg";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Video = Dashboard["videos"][number];

const nf = new Intl.NumberFormat("id-ID");

function fmt(value: number | null | undefined): string {
  return value == null ? "Belum terbaca" : nf.format(value);
}

function fmtShort(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (value >= 10_000) return `${(value / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} rb`;
  return nf.format(value);
}

function fmtWib(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${date}, ${time} WIB`;
}

function Paw({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" fill="currentColor">
      <ellipse cx="50" cy="68" rx="24" ry="19" />
      <ellipse cx="18" cy="48" rx="10" ry="14" transform="rotate(-18 18 48)" />
      <ellipse cx="38" cy="32" rx="10" ry="15" transform="rotate(-6 38 32)" />
      <ellipse cx="62" cy="32" rx="10" ry="15" transform="rotate(6 62 32)" />
      <ellipse cx="82" cy="48" rx="10" ry="14" transform="rotate(18 82 48)" />
    </svg>
  );
}

function DeltaPill({ delta, suffix }: { delta: number | null; suffix: string }) {
  if (delta == null) return null;
  const up = delta > 0;
  const flat = delta === 0;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold"
      style={{
        background: flat ? "var(--surface-soft)" : up ? "var(--cyan-soft)" : "var(--pink-soft)",
        color: flat ? "var(--dim)" : up ? "var(--cyan)" : "var(--accent)",
      }}
    >
      {flat ? "→ tetap" : `${up ? "▲" : "▼"} ${nf.format(Math.abs(delta))}`} {suffix}
    </span>
  );
}

function StatCard({
  label,
  value,
  sub,
  bg,
  accent,
  emoji,
}: {
  label: string;
  value: string;
  sub?: string;
  bg: string;
  accent: string;
  emoji: string;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-[var(--radius)] border-2 p-4"
      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
    >
      <div
        className="absolute -right-3 -top-3 flex h-14 w-14 items-center justify-center rounded-full text-2xl"
        style={{ background: bg }}
        aria-hidden="true"
      >
        {emoji}
      </div>
      <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: accent }}>
        {label}
      </p>
      <p className="font-display mt-1 text-3xl font-extrabold leading-none text-[var(--text)]">
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

function VideoCard({ video, rank }: { video: Video; rank: number }) {
  const metrics: { label: string; value: number | null; emoji: string }[] = [
    { label: "Views", value: video.views, emoji: "👀" },
    { label: "Suka", value: video.likes, emoji: "❤️" },
    { label: "Komentar", value: video.comments, emoji: "💬" },
    { label: "Dibagikan", value: video.shares, emoji: "↗️" },
  ];
  return (
    <article
      className="relative rounded-[var(--radius)] border-2 p-4"
      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
    >
      <div className="flex items-start gap-3">
        <span
          className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-white"
          style={{
            background:
              rank === 1 ? "var(--amber)" : rank === 2 ? "var(--violet)" : rank === 3 ? "var(--cyan)" : "var(--dim)",
          }}
          aria-label={`Peringkat ${rank}`}
        >
          {rank === 1 ? "👑" : rank}
        </span>
        <div className="min-w-0 flex-1">
          <a
            href={video.url}
            target="_blank"
            rel="noreferrer"
            className="font-display block text-base font-bold leading-snug text-[var(--text)] underline-offset-2 hover:underline"
          >
            {video.caption}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {video.publishedAt ? (
              <span className="text-xs font-semibold text-[var(--dim)]">Tayang {video.publishedAt}</span>
            ) : null}
            <DeltaPill delta={video.viewsDelta} suffix="views sejak update lalu" />
          </div>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-2xl px-2 py-2 text-center"
            style={{ background: "var(--surface-soft)" }}
          >
            <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
              <span aria-hidden="true">{m.emoji} </span>
              {m.label}
            </dt>
            <dd className="font-display text-base font-extrabold leading-tight text-[var(--text)]">
              {m.value == null ? "—" : nf.format(m.value)}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [metric, setMetric] = useState<"followers" | "totalViews">("followers");
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: 60_000,
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const data = dashboard.data;
  const latest = data?.latest ?? null;
  const chartData = (data?.history ?? [])
    .filter((h) => h[metric] != null)
    .map((h) => ({
      time: new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(h.capturedAt)),
      value: h[metric] as number,
    }));

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        {/* Hero */}
        <section
          className="relative mt-3 overflow-hidden rounded-[28px] p-5 text-white shadow-[6px_6px_0_var(--cyan),-6px_-2px_0_var(--accent)]"
          style={{ background: "#121212" }}
        >
          <Paw className="absolute -left-4 top-16 h-20 w-20 rotate-[-18deg] text-white/10" />
          <Paw className="absolute bottom-6 right-24 h-12 w-12 rotate-[24deg] text-white/10" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25f4ee] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#25f4ee]" />
                </span>
                Update otomatis tiap 10 menit
              </span>
              <h1 className="font-display mt-3 text-2xl font-extrabold leading-tight">
                Miu &amp; Mio di TikTok 🐾
              </h1>
              <a
                href={data?.profileUrl ?? "https://www.tiktok.com/@miubukanmio_"}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-bold text-[#25f4ee] underline-offset-2 hover:underline"
              >
                @{data?.handle ?? "miubukanmio_"}
                {latest?.displayName ? ` · ${latest.displayName}` : ""}
              </a>
            </div>
            <div className="flex shrink-0 -space-x-4 pt-1">
              <img
                src={miuImg}
                alt="Miu, kucing tortoiseshell berwajah belah hitam-oranye dengan lonceng perak"
                className="bob h-20 w-16 rounded-2xl border-4 border-white object-cover shadow-lg sm:h-24 sm:w-20"
                style={{ ["--tilt" as string]: "-6deg" }}
              />
              <img
                src={mioImg}
                alt="Mio, kucing tabby cokelat-abu dengan lonceng ungu"
                className="bob h-20 w-16 rounded-2xl border-4 border-white object-cover shadow-lg sm:h-24 sm:w-20"
                style={{ ["--tilt" as string]: "6deg", animationDelay: "0.6s" }}
              />
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap items-end gap-x-4 gap-y-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-white/60">
                Pengikut
              </p>
              <p className="font-display text-6xl font-extrabold leading-none">
                {latest ? fmt(latest.followers) : "—"}
              </p>
            </div>
            <div className="pb-1">
              <DeltaPill delta={data?.followersDelta ?? null} suffix="sejak update lalu" />
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
              className="font-display rounded-full bg-[var(--accent)] px-5 py-2.5 text-base font-extrabold text-white shadow-[3px_3px_0_#25f4ee] transition-transform active:translate-y-0.5 disabled:opacity-60"
            >
              {refresh.isPending ? "Lagi dibaca… 🐱" : "🔄 Perbarui sekarang"}
            </button>
            <div className="text-xs font-semibold text-white/70">
              {latest ? (
                <p>
                  Terakhir dibaca {fmtWib(latest.capturedAt)}
                  {latest.source ? ` · ${latest.source}` : ""}
                </p>
              ) : data?.status.running ? (
                <p>Miu &amp; Mio lagi nunggu bacaan pertama…</p>
              ) : data?.lastCheck ? (
                <p>Belum ada bacaan yang berhasil — update berikutnya otomatis jalan.</p>
              ) : (
                <p>Bacaan pertama belum jalan.</p>
              )}
              {data?.status.running || refresh.isPending ? (
                <p role="status">Lagi membaca angka terbaru… 🐾</p>
              ) : null}
            </div>
          </div>
        </section>

        {dashboard.isPending ? (
          <p className="py-16 text-center font-bold text-[var(--dim)]">
            Miu lagi ngitung pengikut… 🐾
          </p>
        ) : dashboard.isError ? (
          <div
            className="mt-6 rounded-[var(--radius)] border-2 p-5 text-center"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <p className="text-4xl" aria-hidden="true">😿</p>
            <p className="font-display mt-2 text-lg font-bold text-[var(--text)]">
              Dashboard-nya lagi nggak bisa dibuka
            </p>
            <button
              type="button"
              onClick={() => dashboard.refetch()}
              className="font-display mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-extrabold text-white"
            >
              Coba lagi
            </button>
          </div>
        ) : !latest ? (
          <div
            className="mt-6 rounded-[var(--radius)] border-2 border-dashed p-6 text-center"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <p className="text-5xl" aria-hidden="true">🐱💤</p>
            <h2 className="font-display mt-3 text-xl font-extrabold text-[var(--text)]">
              Belum ada angka yang terbaca
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-semibold text-[var(--dim)]">
              {data?.status.running
                ? "Bacaan pertama lagi jalan. "
                : "Belum ada snapshot yang berhasil dibaca. "}
              Begitu ada bacaan yang berhasil, pengikut, views, suka, komentar,
              dan performa tiap video @miubukanmio_ bakal nongol di sini — lalu
              diperbarui otomatis tiap 10 menit.
            </p>
            {data?.lastCheck?.state === "gagal" && data.lastCheck.message ? (
              <p
                className="mx-auto mt-4 max-w-md rounded-2xl px-4 py-3 text-sm font-bold"
                style={{ background: "var(--pink-soft)", color: "var(--accent)" }}
              >
                Update terakhir ({fmtWib(data.lastCheck.checkedAt)}): {data.lastCheck.message}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            {/* Stat tiles */}
            <section aria-label="Ringkasan angka" className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Total views"
                value={fmt(data?.totals.views)}
                sub={
                  data && data.videos.length > 0
                    ? `dari ${data.videos.length} video publik`
                    : "belum ada video publik"
                }
                bg="var(--cyan-soft)"
                accent="var(--cyan)"
                emoji="👀"
              />
              <StatCard
                label="Suka di profil"
                value={fmt(latest.totalLikes)}
                sub="total ❤️ di akun"
                bg="var(--pink-soft)"
                accent="var(--accent)"
                emoji="❤️"
              />
              <StatCard
                label="Video publik"
                value={fmt(latest.videoCount)}
                sub="yang tampil di profil"
                bg="var(--amber-soft)"
                accent="var(--amber)"
                emoji="🎬"
              />
              <StatCard
                label="Mengikuti"
                value={fmt(latest.following)}
                sub="akun yang diikuti"
                bg="var(--violet-soft)"
                accent="var(--violet)"
                emoji="🐾"
              />
            </section>

            {data && data.videos.length > 0 ? (
              <section
                aria-label="Total interaksi video"
                className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius)] border-2 px-4 py-3 text-sm font-bold text-[var(--text)]"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span aria-hidden="true">✨</span>
                <span>Total dari video publik:</span>
                <span>❤️ {fmt(data.totals.likes)} suka</span>
                <span aria-hidden="true" className="text-[var(--dim)]">·</span>
                <span>💬 {fmt(data.totals.comments)} komentar</span>
                <span aria-hidden="true" className="text-[var(--dim)]">·</span>
                <span>↗️ {fmt(data.totals.shares)} dibagikan</span>
                <DeltaPill delta={data.totalViewsDelta} suffix="views sejak update lalu" />
              </section>
            ) : null}

            {data?.lastCheck?.state === "gagal" && data.lastCheck.message ? (
              <p
                className="mt-3 rounded-[var(--radius)] px-4 py-3 text-sm font-bold"
                style={{ background: "var(--amber-soft)", color: "var(--text)" }}
                role="status"
              >
                ⚠️ Update terakhir ({fmtWib(data.lastCheck.checkedAt)}) belum berhasil:{" "}
                {data.lastCheck.message} Angka di atas dari bacaan {fmtWib(latest.capturedAt)}.
              </p>
            ) : null}

            {/* Trend */}
            <section
              aria-label="Grafik tren"
              className="mt-5 rounded-[var(--radius)] border-2 p-4"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-[var(--text)]">
                  📈 Tren Miu &amp; Mio
                </h2>
                <div className="flex gap-1.5" role="group" aria-label="Pilih metrik grafik">
                  {(
                    [
                      ["followers", "Pengikut"],
                      ["totalViews", "Total views"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={metric === key}
                      onClick={() => setMetric(key)}
                      className="rounded-full px-3.5 py-1.5 text-sm font-extrabold"
                      style={
                        metric === key
                          ? { background: "var(--accent)", color: "#fff" }
                          : { background: "var(--surface-soft)", color: "var(--dim)" }
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {chartData.length >= 2 ? (
                <div className="mt-3 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 6" stroke="var(--border)" />
                      <XAxis
                        dataKey="time"
                        tick={{ fontSize: 11, fill: "var(--dim)", fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: "var(--border)" }}
                        minTickGap={40}
                      />
                      <YAxis
                        tickFormatter={(v: number) => fmtShort(v)}
                        tick={{ fontSize: 11, fill: "var(--dim)", fontWeight: 700 }}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        domain={["auto", "auto"]}
                        allowDecimals={false}
                      />
                      <Tooltip
                        formatter={(value: number) => [
                          nf.format(value),
                          metric === "followers" ? "Pengikut" : "Total views",
                        ]}
                        labelFormatter={(label: string) => `Pukul ${label} WIB`}
                        contentStyle={{
                          borderRadius: 16,
                          border: "2px solid var(--border)",
                          background: "var(--surface)",
                          color: "var(--text)",
                          fontWeight: 800,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="var(--accent)"
                        strokeWidth={3}
                        dot={{ r: 3.5, fill: "var(--cyan)", stroke: "var(--surface)", strokeWidth: 2 }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-3 rounded-2xl px-4 py-5 text-center text-sm font-bold text-[var(--dim)]" style={{ background: "var(--surface-soft)" }}>
                  🌱 Grafiknya tumbuh setelah beberapa kali update — tiap 10 menit ada
                  titik baru buat Miu &amp; Mio.
                </p>
              )}
            </section>

            {/* Videos */}
            <section aria-label="Performa video" className="mt-6">
              <h2 className="font-display text-xl font-extrabold text-[var(--text)]">
                🎬 Video publik
                {data && data.videos.length > 0 ? (
                  <span className="ml-2 align-middle text-sm font-bold text-[var(--dim)]">
                    urut dari views terbanyak
                  </span>
                ) : null}
              </h2>
              {data && data.videos.length > 0 ? (
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  {data.videos.map((video, i) => (
                    <VideoCard key={video.videoKey} video={video} rank={i + 1} />
                  ))}
                </div>
              ) : (
                <div
                  className="mt-3 rounded-[var(--radius)] border-2 border-dashed p-6 text-center"
                  style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <img
                    src={mioImg}
                    alt="Mio menunggu episode pertamanya tayang di TikTok"
                    className="mx-auto h-28 w-24 rounded-3xl border-4 object-cover"
                    style={{ borderColor: "var(--violet-soft)" }}
                  />
                  <p className="font-display mt-3 text-lg font-extrabold text-[var(--text)]">
                    Belum ada video publik nih 🐱
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-sm font-semibold text-[var(--dim)]">
                    Profil @miubukanmio_ lagi kosong dari video publik (video privat
                    nggak dihitung di sini). Begitu episode Miu &amp; Mio tayang,
                    views, suka, komentar, dan share-nya langsung kepantau tiap
                    10 menit.
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        <footer className="mt-8 flex items-center justify-center gap-2 text-center text-xs font-bold text-[var(--dim)]">
          <Paw className="h-4 w-4 text-[var(--accent)]" />
          <span>
            {latest
              ? "Angka persis dari bacaan terakhir akun @miubukanmio_ · diperbarui otomatis tiap 10 menit"
              : "Akun @miubukanmio_ dipantau otomatis tiap 10 menit"}
          </span>
          <Paw className="h-4 w-4 text-[var(--cyan)]" />
        </footer>
      </main>
    </div>
  );
}
