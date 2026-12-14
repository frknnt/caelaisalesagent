import type { Metadata } from "next";
import Link from "next/link";

import { requirePlatformSection } from "@/lib/platform/guard";
import { listActionLog } from "@/lib/platform/repository";
import { platformRoleLabels, isPlatformRole } from "@/lib/platform/roles";
import { reasonCodes, type ReasonCode } from "@/lib/platform/validation";

import {
  AdminHeader,
  DataTable,
  EmptyState,
  formatDateTime,
  td,
  th,
} from "../_components/ui";

export const metadata: Metadata = { title: "İşlem kaydı" };
export const dynamic = "force-dynamic";

const actionLabels: Record<string, string> = {
  "platform.plan_changed": "Plan değişti",
  "platform.entitlement_override_set": "Limit değişti",
  "platform.entitlement_override_revoked": "Özel limit kaldırıldı",
  "platform.pilot_status_changed": "Pilot durumu değişti",
  "platform.template_reviewed": "Şablon incelendi",
  "platform.support_grant_ended": "Destek erişimi kapatıldı",
  "platform.staff_granted": "Personel yetkisi verildi",
  "platform.staff_revoked": "Personel yetkisi kaldırıldı",
};

function Change({ value }: { value: unknown }) {
  if (!value || typeof value !== "object")
    return <span className="text-body">—</span>;
  return (
    <span className="font-mono text-xs break-all">
      {Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== null)
        .map(([key, item]) => `${key}: ${String(item)}`)
        .join(", ") || "—"}
    </span>
  );
}

export default async function AdminLogPage() {
  const context = await requirePlatformSection("actions", "/admin/log");
  const entries = await listActionLog(null);
  return (
    <>
      <AdminHeader
        title="İşlem kaydı"
        description={
          context.role === "platform_admin"
            ? "Tüm Cael personelinin yönetim işlemleri. Kayıtlar değiştirilemez ve silinemez."
            : "Sizin yaptığınız yönetim işlemleri. Kayıtlar değiştirilemez ve silinemez."
        }
      />
      {entries.length === 0 ? (
        <EmptyState title="Henüz yönetim işlemi yok" />
      ) : (
        <DataTable caption="Yönetim işlemleri">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Tarih
              </th>
              <th scope="col" className={th}>
                Personel
              </th>
              <th scope="col" className={th}>
                İşlem
              </th>
              <th scope="col" className={th}>
                Gerekçe
              </th>
              <th scope="col" className={th}>
                Önce
              </th>
              <th scope="col" className={th}>
                Sonra
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.action_id}>
                <td className={td}>{formatDateTime(entry.created_at)}</td>
                <td className={td}>
                  {entry.staff_name}
                  <span className="block text-xs text-body">
                    {isPlatformRole(entry.staff_role)
                      ? platformRoleLabels[entry.staff_role]
                      : "Operatör"}
                  </span>
                </td>
                <td className={td}>
                  {actionLabels[entry.action] ?? entry.action}
                  {entry.organization_id ? (
                    <Link
                      href={`/admin/customers/${entry.organization_id}`}
                      className="focus-ring block rounded text-xs text-body underline underline-offset-4"
                    >
                      {entry.organization_name}
                    </Link>
                  ) : null}
                </td>
                <td className={td}>
                  <span className="text-xs text-body">
                    {reasonCodes[entry.reason_code as ReasonCode] ??
                      entry.reason_code}
                  </span>
                  <span className="block">{entry.justification}</span>
                </td>
                <td className={td}>
                  <Change value={entry.before_value} />
                </td>
                <td className={td}>
                  <Change value={entry.after_value} />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
