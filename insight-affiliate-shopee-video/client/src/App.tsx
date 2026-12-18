import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Snapshot = NonNullable<Dashboard["latest"]>;
type HistoryRow = Dashboard["history"][number];

const rp = (n: number | null) =>
  n == null ? "—" : "Rp" + Math.round(n).toLocaleString("id-ID");
const num = (n: number | null) => (n == null ? "—" : n.toLocaleString("id-ID"));
const pct = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%";

function deltaText(current: number | null, previous: number | null | undefined, money = false) {
  if (current == null) return "belum terbaca";
  if (previous == null) return "snapshot pembanding belum ada";
  const diff = current - previous;
  if (diff === 0) return "tetap dari snapshot lalu";
  const sign = diff > 0 ? "▲ +" : "▼ −";
  const abs = money ? rp(Math.abs(diff)) : num(Math.abs(diff));
  return `${sign}${abs} dari snapshot lalu`;
}

function shortTime(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Kpi({
  label,
  value,
  sub,
  delta,
  hot,
}: {
  label: string;
  value: string;
  sub: string;
  delta: string;
  hot?: boolean;
}) {
  return (
    <div
      className="rounded-[var(--radius)] p-4"
      style={{
        background: hot ? "var(--accent)" : "var(--surface)",
        color: hot ? "var(--on-accent)" : "var(--text)",
      }}
    >
      <p
        className="text-xs font-bold tracking-wide uppercase"
        style={{ color: hot ? "var(--on-accent)" : "var(--dim)", opacity: hot ? 0.85 : 1 }}
      >
        {label}
      </p>
      <p className="font-display tnum mt-1 text-3xl font-extrabold break-words sm:text-4xl">{value}</p>
      <p className="mt-1 text-xs" style={{ color: hot ? "var(--on-accent)" : "var(--dim)", opacity: hot ? 0.9 : 1 }}>
        {sub}
      </p>
      <p className="mt-2 text-xs font-bold">{delta}</p>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-9">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-[var(--text)]">{title}</h2>
        {hint && <p className="text-xs font-semibold text-[var(--dim)]">{hint}</p>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
      <p className="text-xs font-bold tracking-wide text-[var(--dim)] uppercase">{label}</p>
      <p className="font-display tnum mt-1 text-2xl font-extrabold text-[var(--text)]">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{sub}</p>
    </div>
  );
}

function Trend({ history }: { history: HistoryRow[] }) {
  if (history.length === 0)
    return <p className="text-sm text-[var(--dim)]">Belum ada riwayat snapshot.</p>;
  const recent = history.slice(-12);
  const maxClicks = Math.max(1, ...recent.map((h) => h.clicks));
  const rows = [...history].reverse().slice(0, 8);
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
      <div className="flex items-end gap-1.5" aria-hidden style={{ height: 96 }}>
        {recent.map((h, i) => (
          <div key={`${h.capturedAt}-${i}`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1 self-stretch">
            <span className="tnum text-[10px] font-bold text-[var(--dim)]">{h.clicks > 0 ? num(h.clicks) : ""}</span>
            <div
              className="w-full rounded-t-md"
              style={{
                height: `${Math.max(4, (h.clicks / maxClicks) * 72)}px`,
                background: i === recent.length - 1 ? "var(--accent)" : "var(--cart)",
                opacity: i === recent.length - 1 ? 1 : 0.55,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between gap-2 text-[11px] text-[var(--dim)]">
        <span>{shortTime(recent[0]?.capturedAt ?? "")} WIB</span>
        <span className="text-center font-bold">batang = klik · oranye = terbaru</span>
        <span>{shortTime(recent[recent.length - 1]?.capturedAt ?? "")} WIB</span>
      </div>

      <ul className="mt-4 divide-y divide-[var(--border)]">
        {rows.map((h, i) => (
          <li key={`${h.capturedAt}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
            <span className="font-semibold text-[var(--text)]">
              {h.capturedLabel}
              {i === 0 && (
                <span className="ml-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
                  TERBARU
                </span>
              )}
            </span>
            <span className="tnum text-[var(--dim)]">
              {h.videoViews != null ? `${num(h.videoViews)} views · ` : ""}
              {num(h.clicks)} klik · {num(h.orders)} pesanan · {rp(h.commissionIdr)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--dim)]">
        {history.length} snapshot tersimpan · snapshot baru masuk tiap refresh otomatis 15 menit / manual.
      </p>
    </div>
  );
}

function Body({ latest, history }: { latest: Snapshot; history: Dashboard["history"] }) {
  const previous = history.length >= 2 ? history[history.length - 2] : undefined;

  const conversion = latest.clicks > 0 ? (latest.orders / latest.clicks) * 100 : null;
  const commissionPerOrder = latest.orders > 0 ? latest.commissionIdr / latest.orders : null;
  const commissionPerClick = latest.clicks > 0 ? latest.commissionIdr / latest.clicks : null;
  const viewsPerVideo =
    latest.videoViews != null && latest.videosPosted != null && latest.videosPosted > 0
      ? latest.videoViews / latest.videosPosted
      : null;

  const checks = [
    {
      ok: latest.paymentTaxComplete,
      label: "Pembayaran & pajak",
      detail: latest.paymentTaxComplete
        ? "Lengkap — komisi bisa dibayarkan."
        : "Belum lengkap, komisi belum bisa dibayarkan. Lengkapi di aplikasi/dashboard Shopee.",
    },
    {
      ok: latest.socialRegistered,
      label: "Media sosial terdaftar",
      detail: latest.socialRegistered
        ? "@zerrko___ sudah terhubung ke dashboard affiliate."
        : "@zerrko___ belum terdaftar di dashboard affiliate.",
    },
    {
      ok: latest.videosPosted != null && latest.videosPosted > 0,
      label: "Shopee Video terposting",
      detail:
        latest.videosPosted != null && latest.videosPosted > 0
          ? `${num(latest.videosPosted)} video sudah terposting.`
          : latest.videosPosted === 0
            ? "Belum ada video terposting. Upload hanya bisa dari aplikasi Shopee."
            : "Jumlah video terposting belum terbaca — upload hanya bisa dari aplikasi Shopee.",
    },
    {
      ok: latest.collectionItems.length > 0,
      label: "Koleksi joecol terisi",
      detail:
        latest.collectionItems.length > 0
          ? `Koleksi “All Stuff” terisi — rincian produk unik & duplikat ada di bagian koleksi.`
          : "Koleksi joecol belum terbaca / kosong.",
    },
  ];
  const readyCount = checks.filter((c) => c.ok).length;
  const readyPct = Math.round((readyCount / checks.length) * 100);

  const candidates = [...latest.candidates].sort(
    (a, b) => (b.estShopeeVideoIdr ?? -1) - (a.estShopeeVideoIdr ?? -1),
  );
  const topCandidate = candidates[0];
  const maxEst = Math.max(1, ...candidates.map((c) => c.estShopeeVideoIdr ?? 0));
  const isPosted = (status: string) => {
    const s = status.toLowerCase();
    if (/belum|menunggu|dikirim|siap|manual/.test(s)) return false;
    return /terposting|sudah posting|live|tayang/.test(s);
  };
  const postedCount = latest.videos.filter((v) => isPosted(v.shopeeStatus)).length;
  const hasDuplicate = latest.collectionItems.some((item) =>
    /duplikat|muncul 2x/i.test(item),
  );
  const collectionLabel = hasDuplicate
    ? `${latest.collectionItems.length} produk unik · termasuk duplikat`
    : `${latest.collectionItems.length} item`;

  return (
    <>
      <div className="rounded-[calc(var(--radius)+6px)] p-5" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold tracking-widest uppercase" style={{ opacity: 0.85 }}>
              Komisi affiliate terkumpul
            </p>
            <p className="font-display tnum mt-1 text-5xl font-extrabold">{rp(latest.commissionIdr)}</p>
            <p className="mt-1 text-sm font-semibold" style={{ opacity: 0.92 }}>
              {deltaText(latest.commissionIdr, previous?.commissionIdr, true)}
              {latest.paymentTaxComplete ? " · siap dibayarkan" : " · belum bisa dibayarkan"}
            </p>
          </div>
          <span className="rounded-full px-3 py-1.5 text-xs font-extrabold" style={{ background: "var(--cart-bg)", color: "#241a02" }}>
            {latest.blockers.length > 0
              ? `${latest.blockers.length} penghambat aktif`
              : "Tanpa penghambat"}
          </span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 border-t pt-4" style={{ borderColor: "rgba(255,255,255,.35)" }}>
          {[
            { label: "Views video", value: num(latest.videoViews) },
            { label: "Klik", value: num(latest.clicks) },
            { label: "Pesanan", value: num(latest.orders) },
          ].map((s) => (
            <div key={s.label}>
              <p className="font-display tnum text-2xl font-extrabold">{s.value}</p>
              <p className="text-xs font-semibold" style={{ opacity: 0.88 }}>{s.label}</p>
            </div>
          ))}
        </div>
        {latest.videoViews == null && (
          <p className="mt-3 text-xs font-semibold" style={{ opacity: 0.92 }}>
            Views Shopee Video belum terbaca dari Pusat Kreator — ditampilkan “—”, bukan nol.
          </p>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Views Shopee Video"
          value={num(latest.videoViews)}
          sub={
            latest.videoViews == null
              ? "belum terbaca dari Pusat Kreator"
              : `${num(latest.videosPosted)} video terposting`
          }
          delta={deltaText(latest.videoViews, previous?.videoViews)}
        />
        <Kpi
          label="Klik"
          value={num(latest.clicks)}
          sub="total klik affiliate"
          delta={deltaText(latest.clicks, previous?.clicks)}
        />
        <Kpi
          label="Pesanan"
          value={num(latest.orders)}
          sub="pesanan dari link/video"
          delta={deltaText(latest.orders, previous?.orders)}
        />
        <Kpi
          label="Komisi"
          value={rp(latest.commissionIdr)}
          sub={latest.paymentTaxComplete ? "siap dibayarkan" : "belum bisa dibayarkan"}
          delta={deltaText(latest.commissionIdr, previous?.commissionIdr, true)}
          hot
        />
      </div>

      <Section title="Rasio & rata-rata" hint="dihitung dari snapshot terbaru">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Konversi klik → pesanan"
            value={pct(conversion)}
            sub={conversion == null ? "butuh klik dulu untuk dihitung" : `${num(latest.orders)} pesanan dari ${num(latest.clicks)} klik`}
          />
          <Metric
            label="Komisi / pesanan"
            value={rp(commissionPerOrder)}
            sub={commissionPerOrder == null ? "belum ada pesanan" : "rata-rata per pesanan masuk"}
          />
          <Metric
            label="Komisi / klik"
            value={rp(commissionPerClick)}
            sub={commissionPerClick == null ? "belum ada klik" : "nilai rata-rata tiap klik"}
          />
          <Metric
            label="Rata-rata views / video"
            value={viewsPerVideo == null ? "—" : num(Math.round(viewsPerVideo))}
            sub={
              viewsPerVideo == null
                ? "views / jumlah video belum terbaca"
                : `${num(latest.videoViews)} views dari ${num(latest.videosPosted)} video`
            }
          />
        </div>
      </Section>

      <Section title="Kesiapan akun" hint={`${readyCount} dari ${checks.length} beres`}>
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="font-display tnum text-3xl font-extrabold text-[var(--text)]">{readyPct}%</p>
            <p className="text-sm font-semibold text-[var(--dim)]">
              {readyPct === 100 ? "Siap penuh — tinggal dorong views & klik." : "Selesaikan yang bertanda ! biar komisi bisa cair."}
            </p>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--border)]" role="img" aria-label={`Kesiapan akun ${readyPct} persen`}>
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(readyPct, 3)}%`, background: readyPct === 100 ? "var(--ok)" : "var(--cart-bg)" }}
            />
          </div>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {checks.map((c) => (
              <li key={c.label} className="flex items-start gap-3 py-3">
                <span
                  aria-hidden
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white"
                  style={{ background: c.ok ? "var(--ok)" : "var(--accent)" }}
                >
                  {c.ok ? "✓" : "!"}
                </span>
                <div>
                  <p className="font-semibold text-[var(--text)]">{c.label}</p>
                  <p className="text-sm text-[var(--dim)]">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        {latest.blockers.length > 0 && (
          <div className="mt-3 rounded-[var(--radius)] p-4" style={{ background: "var(--warn-bg)" }}>
            <p className="font-display font-extrabold text-[var(--text)]">Penghambat saat ini</p>
            <ul className="mt-2 space-y-1.5">
              {latest.blockers.map((b) => (
                <li key={b} className="flex gap-2 text-sm text-[var(--text)]">
                  <span aria-hidden className="font-extrabold" style={{ color: "var(--accent)" }}>▸</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section
        title="Pipeline video Shopee"
        hint={`${postedCount}/${latest.videos.length} terkonfirmasi jalan`}
      >
        {latest.videos.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">Belum ada video di pipeline snapshot ini.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {latest.videos.map((v, i) => {
              const pending = !isPosted(v.shopeeStatus);
              return (
                <li key={v.title} className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display font-extrabold text-[var(--text)]">{v.title}</p>
                    <span
                      aria-hidden
                      className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
                      style={{
                        background: pending ? "var(--warn-bg)" : "var(--ok)",
                        color: pending ? "var(--accent)" : "#fff",
                      }}
                    >
                      {i + 1}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-semibold" style={{ color: "var(--cart)" }}>{v.product}</p>
                  <p
                    className="mt-2 inline-block rounded-full px-3 py-1 text-xs font-extrabold"
                    style={
                      pending
                        ? { background: "var(--warn-bg)", color: "var(--accent)" }
                        : { background: "var(--ok)", color: "#fff" }
                    }
                  >
                    {v.shopeeStatus}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{v.note}</p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-[var(--dim)]">
          Performa per video (views/klik tiap video) belum tersedia dari sumber yang terbaca, jadi video teratas belum bisa ditentukan — bukan ditebak.
        </p>
      </Section>

      <Section title="Kandidat produk teratas" hint="estimasi komisi Shopee Video / penjualan">
        {topCandidate && (
          <div className="mb-3 rounded-[var(--radius)] p-4" style={{ background: "var(--cart-bg)", color: "#241a02" }}>
            <p className="text-xs font-extrabold tracking-widest uppercase">Estimasi tertinggi</p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-lg font-extrabold">{topCandidate.name}</p>
              <p className="font-display tnum text-3xl font-extrabold">
                ±{rp(topCandidate.estShopeeVideoIdr)}
              </p>
            </div>
            <p className="text-sm font-semibold">
              {topCandidate.priceIdr != null ? `Harga ${rp(topCandidate.priceIdr)} · ` : ""}
              {topCandidate.commissionNote}
            </p>
          </div>
        )}
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4">
          {candidates.map((c, i) => (
            <li key={c.name} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--text)]">
                    <span className="tnum mr-1.5" style={{ color: "var(--accent)" }}>{i + 1}.</span>
                    {c.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {c.priceIdr != null ? `${rp(c.priceIdr)} · ` : ""}{c.commissionNote}
                  </p>
                </div>
                <p className="font-display tnum shrink-0 font-extrabold" style={{ color: "var(--cart)" }}>
                  {c.estShopeeVideoIdr != null ? `±${rp(c.estShopeeVideoIdr)}` : "—"}
                </p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]" aria-hidden>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(3, ((c.estShopeeVideoIdr ?? 0) / maxEst) * 100)}%`,
                    background: i === 0 ? "var(--accent)" : "var(--cart-bg)",
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--dim)]">
          Estimasi per penjualan dari data Penawaran Produk dashboard affiliate; angka final mengikuti dashboard.
        </p>
      </Section>

      <Section title="Koleksi joecol “All Stuff”" hint={collectionLabel}>
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] bg-[var(--surface)] px-4">
          {latest.collectionItems.map((item) => (
            <li key={item} className="flex gap-2.5 py-3 text-sm text-[var(--text)]">
              <span aria-hidden className="font-extrabold">🛒</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <a
          href="https://collshp.com/joecol"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex min-h-11 items-center rounded-full px-5 font-bold"
          style={{ background: "var(--surface)", color: "var(--accent)", border: "2px solid var(--accent)" }}
        >
          Buka collshp.com/joecol ↗
        </a>
      </Section>

      <Section title="Tren snapshot" hint="klik per refresh">
        <Trend history={history} />
      </Section>

      <div className="mt-9 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--dim)]">
        <p className="font-bold text-[var(--text)]">Catatan snapshot</p>
        <p className="mt-1">{latest.note}</p>
        <p className="mt-2 text-xs">
          Sumber: {latest.source} · Snapshot: {latest.capturedLabel}
        </p>
      </div>
    </>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard({}) });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsight({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });
  const latest = dash.data?.latest ?? null;
  const running = refresh.isPending || (dash.data?.status.running ?? false);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-4xl px-4 pt-6 pb-12">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold text-[var(--dim)]">Affiliate Shopee Video · @zerrko___</p>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold"
            style={{ background: "var(--warn-bg)", color: "var(--accent)" }}
          >
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: "var(--ok)" }} />
            UPDATE OTOMATIS TIAP 15 MENIT
          </span>
        </div>
        <h1 className="font-display mt-1 text-4xl font-extrabold text-[var(--text)]">
          Insight keranjang kuning 🛒
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={running}
            className="font-display min-h-11 rounded-full px-5 font-extrabold disabled:opacity-50"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
          >
            {running ? "Lagi refresh…" : "↻ Refresh sekarang"}
          </button>
          <p className="text-sm text-[var(--dim)]">
            Update terakhir:{" "}
            <strong className="text-[var(--text)]">{latest ? latest.capturedLabel : "—"}</strong>
          </p>
        </div>
        <RefreshStatusLine
          status={dash.data?.status}
          mutation={refresh}
          locale="id-ID"
          className="mt-2 text-sm text-[var(--dim)]"
          text={{
            refreshing: "Lagi membaca dashboard Shopee Affiliate…",
            updated: "Insight diperbarui {time}.",
            lastUpdated: "Refresh terakhir {time}.",
            failed: "Refresh terakhir gagal — angka di bawah masih data terakhir yang terbaca.",
            slow: "Refresh-nya lama; data terakhir tetap ditampilkan.",
          }}
        />

        <div className="mt-6">
          {dash.isPending && <p className="text-[var(--dim)]">Memuat insight…</p>}
          {dash.error && (
            <p role="alert" className="text-[var(--accent)]">
              Gagal memuat dashboard. Coba buka lagi sebentar lagi.
            </p>
          )}
          {latest && dash.data && <Body latest={latest} history={dash.data.history} />}
          {!dash.isPending && !latest && !dash.error && (
            <p className="text-[var(--dim)]">Belum ada snapshot insight. Tekan Refresh sekarang.</p>
          )}
        </div>
      </main>
    </div>
  );
}
