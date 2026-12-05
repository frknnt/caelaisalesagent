import Link from "next/link";

import { LegalDraftNotice } from "@/components/legal/LegalDraftNotice";
import { PageContainer } from "@/components/layout/PageContainer";
import { pageMetadata } from "@/lib/site/metadata";

// Draft legal text stays out of search results until a lawyer approves it.
export const metadata = pageMetadata({
  title: "KVKK aydınlatma metni",
  description:
    "Cael AI Sales Agent sohbetlerinde ve formlarında kişisel verilerin nasıl işlendiği, ne kadar saklandığı ve haklarınızı nasıl kullanacağınız.",
  path: "/kvkk",
  noIndex: true,
});

export default function KvkkPage() {
  return (
    <PageContainer width="text" className="pt-10 pb-16 sm:pt-14 sm:pb-20">
      <p className="text-label text-accent">KVKK</p>
      <h1 className="display-md mt-2 font-normal">
        Kişisel verilerin işlenmesine ilişkin aydınlatma metni
      </h1>
      <p className="text-body mt-4">
        6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) m. 10 uyarınca,
        bir web sitesindeki Cael AI satış asistanıyla konuştuğunuzda veya bir
        Cael formunu doldurduğunuzda verilerinizin nasıl işlendiğini açıklar.
      </p>
      <div className="mt-8">
        <LegalDraftNotice version="kvkk-2026-12-05-taslak" />
      </div>
      <div className="prose-cael">
        <h2>Veri sorumlusu ve veri işleyen</h2>
        <p>
          Sohbet ettiğiniz web sitesinin sahibi işletme veri sorumlusudur. Cael,
          bu işletme adına ve onun talimatıyla veri işleyen olarak hizmet verir.
          Cael&apos;in kendi web sitesindeki formlar için veri sorumlusu
          Cael&apos;dir. Veri sorumlusunun unvanı, adresi ve iletişim bilgisi:
          [hukuki inceleme sırasında doldurulacak].
        </p>
        <h2>İşlenen veriler</h2>
        <ul>
          <li>Sohbet mesajlarınız ve sohbetin gerçekleştiği sayfa bilgisi.</li>
          <li>
            Formda kendi isteğinizle paylaştığınız ad, e-posta, telefon ve
            yanıtlar.
          </li>
          <li>
            Cihazınızda tutulan anonim ziyaretçi kimliği ve oturum kimliği.
          </li>
          <li>Verdiğiniz izinlerin amacı, metin sürümü, zamanı ve kaynağı.</li>
        </ul>
        <h2>Amaçlar ve hukuki sebepler</h2>
        <ul>
          <li>
            Sorunuzu yanıtlamak ve talep ettiğiniz teklif, randevu veya sonucu
            hazırlamak: bir sözleşmenin kurulması için gerekli olması (m.
            5/2-c).
          </li>
          <li>
            Hizmetin güvenliği, kötüye kullanımın önlenmesi ve denetim kaydı:
            veri sorumlusunun meşru menfaati (m. 5/2-f) ve hukuki yükümlülük (m.
            5/2-ç).
          </li>
          <li>
            Pazarlama iletişimi ve sohbet geçmişinin hatırlanması: yalnız açık
            rızanızla (m. 5/1). İzin kutuları işaretsiz başlar.
          </li>
        </ul>
        <h2>Aktarım</h2>
        <p>
          Yanıt üretmek için mesajlarınız yapay zeka hizmet sağlayıcılarına
          iletilebilir. Bu sağlayıcılardan bazıları yurt dışında bulunur;
          aktarım KVKK m. 9&apos;daki güvencelerden biriyle yapılır. İşletme bir
          CRM veya takvim bağlantısı kurduysa, talep ettiğiniz randevu veya
          iletişim kaydı o sisteme aktarılır. Alt işleyen listesi: [hukuki
          inceleme sırasında doldurulacak].
        </p>
        <h2>Saklama süreleri</h2>
        <p>
          İşletme daha kısa bir süre seçmediyse varsayılan süreler şunlardır.
          Süre dolunca veriler günlük bir işle silinir veya anonim hale
          getirilir.
        </p>
        <ul>
          <li>Sohbetler ve formlar: 365 gün.</li>
          <li>Aktif olmayan ziyaretçi kimlikleri: 365 gün.</li>
          <li>Widget oturumları: 30 gün.</li>
          <li>
            Kullanım istatistikleri: 400 gün; silme talebinizde kimliğinizle
            ilişkisi kaldırılarak anonim sayım olarak kalır.
          </li>
          <li>Denetim kayıtları: 730 gün; iletişim bilginizi içermez.</li>
          <li>
            Tamamlanan veri talebi kaydı: 1095 gün; iletişim bilginizi yalnız
            geri döndürülemez bir özet (hash) olarak içerir.
          </li>
        </ul>
        <h2>Haklarınız</h2>
        <p>
          KVKK m. 11 uyarınca verilerinizin işlenip işlenmediğini öğrenme, bilgi
          ve kopya talep etme, düzeltilmesini, silinmesini veya yok edilmesini
          isteme, aktarıldığı üçüncü kişileri öğrenme, münhasıran otomatik
          sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme ve
          zararınızın giderilmesini isteme haklarına sahipsiniz.
        </p>
        <h2>Başvuru</h2>
        <p>
          Talebinizi sohbet ettiğiniz işletmeye iletin. İşletme kimliğinizi
          doğruladıktan sonra talebinizi en geç 30 gün içinde sonuçlandırır.
          Erişim talebinde verileriniz makine tarafından okunabilir bir dosya
          olarak, en fazla 7 gün geçerli tek kullanımlık bir bağlantıyla
          verilir. Silme talebinde sohbetleriniz, formlarınız, yüklediğiniz
          dosyalar ve bağlı randevu kayıtları silinir.
        </p>
        <p>
          Yapay zeka kullanımımız hakkında bilgi için{" "}
          <Link href="/ai-disclosure">yapay zeka açıklamasını</Link> okuyun.
        </p>
      </div>
    </PageContainer>
  );
}
