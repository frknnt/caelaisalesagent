import type { Metadata } from "next";
import { UsersRound } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listStaff } from "@/lib/platform/repository";
import { isPlatformRole, platformRoleLabels } from "@/lib/platform/roles";

import {
  AdminHeader,
  DataTable,
  EmptyState,
  formatDate,
  td,
  th,
} from "../_components/ui";

export const metadata: Metadata = { title: "Personel" };
export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  await requirePlatformSection("staff", "/admin/staff");
  const staff = await listStaff();
  return (
    <>
      <AdminHeader
        icon={UsersRound}
        title="Personel"
        description="Yönetim paneline erişen Cael ekibi. Personel yalnız operatör script'iyle eklenir veya çıkarılır; panelden kimse kendine yetki veremez."
      />
      {staff.length === 0 ? (
        <EmptyState title="Personel yok" />
      ) : (
        <DataTable caption="Personel">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Ad
              </th>
              <th scope="col" className={th}>
                Rol
              </th>
              <th scope="col" className={th}>
                Eklenme
              </th>
              <th scope="col" className={th}>
                Durum
              </th>
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member.user_id}>
                <th scope="row" className={`${td} font-medium`}>
                  {member.display_name}
                </th>
                <td className={td}>
                  {isPlatformRole(member.role)
                    ? platformRoleLabels[member.role]
                    : member.role}
                </td>
                <td className={td}>{formatDate(member.created_at)}</td>
                <td className={td}>
                  {member.revoked_at ? (
                    <Badge>
                      {formatDate(member.revoked_at)} tarihinde kaldırıldı
                    </Badge>
                  ) : (
                    <Badge tone="mint">Etkin</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <p className="mt-6 text-sm text-body">
        Ekleme ve çıkarma:{" "}
        <code className="rounded bg-fog px-1.5 py-0.5 font-mono text-xs">
          node scripts/platform-staff.mjs grant|revoke …
        </code>
      </p>
    </>
  );
}
