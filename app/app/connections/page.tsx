import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  AssistantPage,
  NotConnected,
  card,
} from "../_components/AssistantPage";

export const metadata: Metadata = {
  title: "Bağlantılar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const kindLabels: Record<string, string> = {
  generic_crm: "CRM",
  calendar: "Takvim",
  webhook: "Webhook",
};

const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" });

const stores = [
  "WooCommerce",
  "Shopify",
  "Ecwid",
  "BigCommerce",
  "PrestaShop",
  "Wix",
  "OpenCart",
  "XML ürün akışı",
];

export default async function ConnectionsPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/connections");
    throw error;
  }
  const role = context.activeMembership.role;
  const canSee = role === "owner" || role === "admin" || role === "sales";
  const supabase = await createClient();
  const { data, error } = canSee
    ? await supabase
        .from("connector_configs")
        .select("id,kind,name,enabled,updated_at")
        .eq("organization_id", context.activeMembership.organization_id)
        .order("created_at", { ascending: true })
    : { data: [], error: null };
  if (error) throw new Error("connections_unavailable");

  return (
    <AssistantPage
      title="Bağlantılar"
      intro="Asistanı dış sistemlere bağlar: nitelendirilen müşteriler CRM'e, randevular takvime, olaylar webhook'a gider."
    >
      <section className={card} aria-labelledby="connectors-title">
        <h2 id="connectors-title" className="text-xl font-medium">
          CRM, takvim ve webhook
        </h2>
        {!canSee ? (
          <p className="text-body mt-3">
            Bağlantıları yalnız sahip, yönetici ve satış rolleri görür.
          </p>
        ) : data.length === 0 ? (
          <p className="text-body mt-3 max-w-2xl">
            Henüz bağlantı yok. Bağlayıcılar bugün sunucu tarafında
            yapılandırılıyor; panelden ekleme formu sonraki adımda gelecek.
          </p>
        ) : (
          <ul className="divide-line mt-4 divide-y">
            {data.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-body text-sm">
                    {kindLabels[item.kind] ?? item.kind} · Güncellendi{" "}
                    {dateTime.format(new Date(item.updated_at))}
                  </p>
                </div>
                <span
                  className={
                    item.enabled
                      ? "bg-cael-soft text-cael-ink rounded-full px-3 py-1 text-xs font-semibold"
                      : "bg-mist text-ink rounded-full px-3 py-1 text-xs font-semibold"
                  }
                >
                  {item.enabled ? "Etkin" : "Kapalı"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <NotConnected
        title="Mağaza bağlantıları"
        body="Ürün kartları, stok ve sipariş takibi bir mağaza bağlantısı ister. Bu mağazalar için bağlayıcı henüz yok; asistan ürün, fiyat veya stok bilgisi uydurmaz."
        items={stores}
        nextStep="Her mağaza için yetkilendirme ve katalog eşitlemesi ayrı ayrı eklenecek. O zamana kadar ürün bilgisi Bilgi sayfasındaki kaynaklardan gelir."
        link={{ href: "/app/knowledge", label: "Bilgi kaynaklarına git" }}
      />
      <NotConnected
        title="E-posta gelen kutusu"
        body="Müşteri e-postalarının gelen kutusuna bilet olarak düşmesi için bir posta sağlayıcısı gerekir. Bu hesapta bağlı posta kutusu yok."
        nextStep="Posta sağlayıcısı seçilip alan adı doğrulandığında açılır."
      />
    </AssistantPage>
  );
}
