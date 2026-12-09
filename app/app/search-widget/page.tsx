import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";

import { AssistantPage, NotConnected } from "../_components/AssistantPage";

export const metadata: Metadata = {
  title: "Arama widget'ı",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function SearchWidgetPage() {
  try {
    await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/search-widget");
    throw error;
  }
  return (
    <AssistantPage
      title="Arama widget'ı"
      intro="Sitenizin arama kutusunu yapay zekalı ürün aramasına çevirir. Ürün kataloğu gerektirir."
    >
      <NotConnected
        title="Ürün araması"
        body="Arama widget'ı sonuçları bağlı bir ürün kataloğundan getirir. Bu hesapta bağlı bir mağaza veya ürün akışı yok; bu yüzden arama widget'ı açılamaz."
        items={[
          "Kurulum: masaüstü ve mobil arama kutusu seçicileri",
          "Tetikleyiciler ve zamanlama",
          "Sonuç ve ürün kartları, yerleşim",
          "Dil, görünüm ve arayüz metinleri",
          "Katalog testi",
        ]}
        nextStep="Bağlantılar sayfasından bir mağaza veya ürün akışı bağlandığında bu ayarlar açılır."
        link={{ href: "/app/connections", label: "Bağlantılara git" }}
      />
    </AssistantPage>
  );
}
