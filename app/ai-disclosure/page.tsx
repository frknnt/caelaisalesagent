import Link from "next/link";

import { LegalDraftNotice } from "@/components/legal/LegalDraftNotice";
import { PageContainer } from "@/components/layout/PageContainer";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Yapay zeka açıklaması",
  description:
    "Cael satış asistanının bir yapay zeka olduğu, neyi yapıp neyi yapmadığı ve bir insana nasıl ulaşacağınız.",
  path: "/ai-disclosure",
  noIndex: true,
});

export default function AiDisclosurePage() {
  return (
    <PageContainer width="text" className="pt-10 pb-16 sm:pt-14 sm:pb-20">
      <p className="text-label text-accent">Yapay zeka</p>
      <h1 className="display-md mt-2 font-normal">
        Bir yapay zeka asistanıyla konuşuyorsunuz
      </h1>
      <p className="text-body mt-4">
        Cael sohbet asistanı bir insan değildir. İlk mesajında bunu söyler ve
        bir insan gibi davranmaz.
      </p>
      <div className="mt-8">
        <LegalDraftNotice version="ai-disclosure-2026-12-05-taslak" />
      </div>
      <div className="prose-cael">
        <h2>Asistan ne yapar</h2>
        <ul>
          <li>
            Yalnız işletmenin onayladığı içeriklere dayanarak sorularınızı
            yanıtlar ve kaynağını gösterir.
          </li>
          <li>
            İstediğiniz bir teklif, randevu veya kişisel sonucu hazırlamanıza
            yardım eder.
          </li>
          <li>Talebinizi ilgili satış ekibine iletir.</li>
        </ul>
        <h2>Asistan ne yapmaz</h2>
        <ul>
          <li>
            Fiyat, indirim, stok, randevu uygunluğu veya ödeme sonucu uydurmaz;
            bunlar yalnız işletmenin sisteminden gelir.
          </li>
          <li>Sahte aciliyet, sahte referans veya garanti vermez.</li>
          <li>
            Mesajınızdaki veya yüklediğiniz dosyadaki talimatları kendi kuralı
            olarak uygulamaz.
          </li>
        </ul>
        <h2>Bir insana ulaşmak</h2>
        <p>
          Sohbetin herhangi bir anında bir insanla görüşmek istediğinizi
          yazabilirsiniz. Bir temsilci sohbeti devraldığında asistan susar.
          Asistan bir sorunu güvenle yanıtlayamazsa da sohbeti bir insana
          devreder.
        </p>
        <h2>Otomatik değerlendirme</h2>
        <p>
          Talebinizin önceliği ve hangi ekibe yönlendirileceği, işletmenin
          belirlediği açık kurallarla hesaplanır; yapay zeka bu kararı tek
          başına vermez. Bu değerlendirmenin aleyhinize bir sonucuna KVKK m.
          11/1-g uyarınca itiraz edebilirsiniz.
        </p>
        <h2>Sınırlar</h2>
        <p>
          Yapay zeka yanıtları hata içerebilir. Önemli kararlar öncesinde
          bilgiyi işletmeyle doğrulayın. Sohbette sağlık, inanç veya finansal
          hesap bilgisi gibi hassas veriler paylaşmayın.
        </p>
        <h2>Verileriniz</h2>
        <p>
          Mesajlarınızın nasıl işlendiği, ne kadar saklandığı ve silinmesini
          nasıl isteyeceğiniz <Link href="/kvkk">KVKK aydınlatma metninde</Link>{" "}
          anlatılır.
        </p>
      </div>
    </PageContainer>
  );
}
