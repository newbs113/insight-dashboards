import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import miuImg from "./assets/miu-widget.jpg";
import { Glance, PhotoWithDetail, WidgetFrame } from "./widget-kit";

const nf = new Intl.NumberFormat("id-ID");

export function Widget() {
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
  });
  const data = dashboard.data;
  const latest = data?.latest ?? null;
  const followers = latest?.followers ?? null;
  const delta = data?.followersDelta ?? null;

  const rows = [
    {
      id: "views",
      title: "👀 Total views",
      detail: data?.totals.views == null ? "Belum terbaca" : nf.format(data.totals.views),
    },
    {
      id: "likes",
      title: "❤️ Suka di profil",
      detail: latest?.totalLikes == null ? "Belum terbaca" : nf.format(latest.totalLikes),
    },
    {
      id: "videos",
      title: "🎬 Video publik",
      detail: latest?.videoCount == null ? "Belum terbaca" : nf.format(latest.videoCount),
    },
  ];

  return (
    <WidgetFrame>
      <PhotoWithDetail
        photo={{
          src: miuImg,
          alt: "Miu, kucing tortoiseshell berwajah belah hitam-oranye dengan lonceng perak",
          title: "Miu & Mio 🐾",
          subtitle: "@miubukanmio_",
        }}
      >
        <Glance
          label="Miu & Mio 🐾"
          value={followers == null ? "—" : nf.format(followers)}
          unit="pengikut"
          caption={
            dashboard.isPending
              ? "Lagi dibaca…"
              : !latest
                ? "Belum ada data"
                : delta == null
                  ? "Tiap 10 menit"
                  : delta === 0
                    ? "Tetap sejak update lalu"
                    : `${delta > 0 ? "▲" : "▼"} ${nf.format(Math.abs(delta))} sejak update lalu`
          }
          rows={latest ? rows : undefined}
        />
      </PhotoWithDetail>
    </WidgetFrame>
  );
}
