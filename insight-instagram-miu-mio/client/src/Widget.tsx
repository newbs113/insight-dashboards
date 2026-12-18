import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId } from "./spaceTarget";
import { Glance, WidgetFrame } from "./widget-kit";

const fmt = new Intl.NumberFormat("id-ID");

export function Widget() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
  });
  const snap = query.data?.snapshot ?? null;
  const reels = query.data?.reels ?? [];
  const totalViews = reels.reduce((a, r) => a + r.views, 0);

  return (
    <WidgetFrame>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        {snap ? (
          <Glance
            label="🐱 Total views"
            value={fmt.format(totalViews)}
            caption={`${snap.followers !== null ? fmt.format(snap.followers) : "—"} followers`}
          />
        ) : (
          <Glance label="🐱 Miu & Mio" value="—" caption="Belum ada data insight" />
        )}
      </div>
    </WidgetFrame>
  );
}
