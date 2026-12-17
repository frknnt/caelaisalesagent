export const accountSections = [
  "reports",
  "alerts",
  "operator",
  "notifications",
  "team",
  "domain",
  "webhooks",
  "profile",
  "mfa",
] as const;

export type AccountSection = (typeof accountSections)[number];

export type AccountNavItem = {
  id: AccountSection;
  label: string;
  group: string;
  title: string;
  description: string;
};

export type AccountNavGroup = {
  label: string;
  items: AccountNavItem[];
};

export const accountNavGroups: AccountNavGroup[] = [
  {
    label: "Genel",
    items: [
      {
        id: "reports",
        label: "Raporlar",
        group: "Genel",
        title: "Raporlar",
        description:
          "Her temsilci için mesaj, potansiyel müşteri, devir ve konuşma özetlerini içeren günlük ve haftalık e-postalar.",
      },
      {
        id: "alerts",
        label: "Uyarılar",
        group: "Genel",
        title: "Uyarılar",
        description: "Paket kotası eşikleri ve dönem içi kullanım uyarıları.",
      },
    ],
  },
  {
    label: "Gelen kutusu ve canlı sohbet",
    items: [
      {
        id: "operator",
        label: "Operatör profili",
        group: "Gelen kutusu ve canlı sohbet",
        title: "Operatör profili",
        description:
          "Canlı sohbet devralındığında ve ekip içinde görünen adınız.",
      },
      {
        id: "notifications",
        label: "Bildirimler",
        group: "Gelen kutusu ve canlı sohbet",
        title: "Bildirimler",
        description:
          "Yeni konuşma ve insana devir olayları için bildirim tercihleri.",
      },
    ],
  },
  {
    label: "Ekip ve marka",
    items: [
      {
        id: "team",
        label: "Ekip",
        group: "Ekip ve marka",
        title: "Ekip",
        description: "Çalışma alanı üyeleri, roller ve bekleyen davetler.",
      },
      {
        id: "domain",
        label: "Özel alan adı",
        group: "Ekip ve marka",
        title: "Özel alan adı",
        description:
          "Widget kurulumu için doğrulanan alan adları ve marka bağlantısı.",
      },
    ],
  },
  {
    label: "Geliştiriciler",
    items: [
      {
        id: "webhooks",
        label: "Webhook'lar",
        group: "Geliştiriciler",
        title: "Webhook'lar",
        description:
          "Konuşma, potansiyel müşteri ve randevu olaylarını dış sistemlere ileten bağlantılar.",
      },
    ],
  },
  {
    label: "Hesap",
    items: [
      {
        id: "profile",
        label: "Kullanıcı hesap ayarları",
        group: "Hesap",
        title: "Kullanıcı hesap ayarları",
        description:
          "Hesap bilgileriniz, şifre yenileme, aktif çalışma alanınız ve işletme türü ayarları.",
      },
      {
        id: "mfa",
        label: "İki adımlı doğrulama",
        group: "Hesap",
        title: "İki adımlı doğrulama",
        description:
          "Doğrulama uygulaması (TOTP) ile hesabınıza ek güvenlik katmanı ekleyin.",
      },
    ],
  },
];

const itemsById = new Map<AccountSection, AccountNavItem>(
  accountNavGroups.flatMap((group) =>
    group.items.map((item) => [item.id, item] as const),
  ),
);

export function parseAccountSection(value: unknown): AccountSection {
  if (
    typeof value === "string" &&
    (accountSections as readonly string[]).includes(value)
  ) {
    return value as AccountSection;
  }
  return "reports";
}

export function accountSectionMeta(section: AccountSection): AccountNavItem {
  return itemsById.get(section) ?? accountNavGroups[0]!.items[0]!;
}
