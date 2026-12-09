import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";

import {
  AssistantPage,
  NotConnected,
  card,
} from "../_components/AssistantPage";

export const metadata: Metadata = {
  title: "Ses",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function VoicePage() {
  try {
    await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/voice");
    throw error;
  }
  return (
    <AssistantPage
      title="Ses"
      intro="Ziyaretçiler asistanla sesle konuşur. Sesli görüşmenin kuralları hazır; ses sağlayıcısı henüz bağlı değil."
    >
      <NotConnected
        title="Sesli konuşma"
        body="Sesli görüşmeler için konuşmayı metne ve metni sese çeviren bir sağlayıcı gerekir. Bu hesapta bağlı bir ses sağlayıcısı yok; bu yüzden widget'ta ses düğmesi gösterilmiyor."
        items={[
          "Ses modeli seçimi (sağlayıcıya göre)",
          "Çok dilli ses",
          "Widget içinde gerçek zamanlı görüşme",
        ]}
        nextStep="Ses sağlayıcısı hesabı ve anahtarı sunucuya tanımlanınca bu sayfada açılır. Şimdilik ziyaretçiler yazılı sohbeti kullanır."
      />
      <section className={card} aria-labelledby="voice-rules">
        <h2 id="voice-rules" className="text-xl font-medium">
          Hazır olan kurallar
        </h2>
        <p className="text-body mt-3 max-w-2xl">
          Sağlayıcı bağlandığında her görüşme bu kurallarla çalışır:
        </p>
        <ul className="text-body mt-4 list-disc space-y-1 pl-5 text-sm">
          <li>Asistan ilk cümlede yapay zeka olduğunu söyler.</li>
          <li>Döküm yalnız ziyaretçi açıkça izin verirse kaydedilir.</li>
          <li>
            Ziyaretçi &quot;temsilci&quot; dediğinde görüşme bir insana
            aktarılır.
          </li>
          <li>
            Fiyat ve stok yazılı sohbetteki denetimden geçmeden söylenmez.
          </li>
        </ul>
      </section>
    </AssistantPage>
  );
}
