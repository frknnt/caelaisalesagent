import { PageContainer } from "@/components/layout/PageContainer";
import { pageMetadata } from "@/lib/site/metadata";

import { ExportDownload } from "./ExportDownload";

export const metadata = pageMetadata({
  title: "Kişisel verilerinizi indirin",
  description: "Doğrulanmış veri erişim talebinizin dosyasını indirin.",
  path: "/privacy-export",
  noIndex: true,
});

export default function PrivacyExportPage() {
  return (
    <PageContainer width="text" className="pt-10 pb-16 sm:pt-14 sm:pb-20">
      <p className="text-label text-accent">KVKK veri erişimi</p>
      <h1 className="display-md mt-2 font-normal">
        Kişisel verilerinizi indirin
      </h1>
      <p className="text-body mt-4">
        Bu bağlantı, doğrulanmış erişim talebiniz için oluşturuldu. Dosya
        sınırlı sayıda indirilebilir ve süresi dolduğunda çalışmaz.
      </p>
      <ExportDownload />
    </PageContainer>
  );
}
