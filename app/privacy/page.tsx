import Link from "next/link";

import { PageContainer } from "@/components/layout/PageContainer";
import { PageHero } from "@/components/layout/PageHero";
import { marketingConsent } from "@/lib/leads/validation";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Gizlilik",
  description:
    "Bu web sitesinin neleri, neden topladığı ve pazarlama izninin nasıl yönetildiği.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        eyebrow="Gizlilik"
        before="Gizlilik"
        description="Bu sayfa, Cael AI Sales Agent web sitesinin kişisel verilerle ne yaptığını açıklar. Müşteri çalışma alanlarının koşulları ayrıca belirlenir."
      />
      <PageContainer
        width="text"
        className="border-t border-[#d5d7db] pt-6 pb-16 sm:pb-20"
      >
        <div className="prose-cael">
          <h2>Ne topluyoruz</h2>
          <ul>
            <li>
              İletişim formu: konunuz, adınız, iş e-postanız, mesajınız ve
              verirseniz şirketiniz.
            </li>
            <li>
              Ücretsiz başla formu: adınız, iş e-postanız, şirketiniz ve
              seçtiğiniz ajan modu ile kanal.
            </li>
            <li>Giriş: oturum açmak için e-posta adresiniz ve şifreniz.</li>
          </ul>
          <h2>Neden kullanıyoruz</h2>
          <p>
            Form bilgilerini talebinizi yanıtlamak ve ücretsiz başla talebinde
            sizi bir çalışma alanına davet etmek için kullanırız. Giriş
            bilgilerini yalnız sizin olduğunuzu doğrulamak için kullanırız.
          </p>
          <h2>Pazarlama izni</h2>
          <p>
            İzin kutusu isteğe bağlıdır ve işaretsiz başlar. Metni şudur: “
            {marketingConsent.text}” Kabul edip etmediğinizi, amacı, metin
            sürümünü ({marketingConsent.version}), zamanı ve sayfayı kaydederiz.
            İzniniz olmadan ürün güncellemesi almazsınız.
          </p>
          <h2>Çerezler ve izleme</h2>
          <p>
            Bu web sitesi reklam veya analitik çerezi kullanmaz. Giriş
            yaparsanız oturumunuzu sürdürmek ve aktif çalışma alanınızı
            hatırlamak için gerekli çerezleri ayarlar.
          </p>
          <h2>Seçenekleriniz</h2>
          <p>
            Verilerinizin bir kopyasını, düzeltilmesini veya silinmesini istemek
            ya da izninizi geri çekmek için{" "}
            <Link
              href="/contact?topic=general"
              className="text-violet-ink font-medium underline underline-offset-4"
            >
              iletişim sayfası
            </Link>{" "}
            üzerinden bize yazın.
          </p>
        </div>
      </PageContainer>
    </>
  );
}
