import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listReleaseGateReports } from "@/lib/platform/repository";

import {
  AdminHeader,
  DataTable,
  EmptyState,
  formatDateTime,
  td,
  th,
} from "../_components/ui";

export const metadata: Metadata = { title: "Yayın kapısı" };
export const dynamic = "force-dynamic";

const pct = (value: number) => `${(Number(value) * 100).toFixed(1)}%`;

export default async function AdminReleaseGatePage() {
  await requirePlatformSection("releaseGate", "/admin/release-gate");
  const reports = await listReleaseGateReports();
  const failed = reports.filter((report) => !report.passed).length;
  return (
    <>
      <AdminHeader
        icon={ShieldCheck}
        title="Yayın kapısı raporları"
        description="Asistan değişiklikleri canlıya çıkmadan önce değerlendirme setinden geçer. En yeni 200 rapor."
      >
        {reports.length ? (
          <p className="text-sm text-body">
            {reports.length} rapor · {failed} başarısız
          </p>
        ) : null}
      </AdminHeader>
      {reports.length === 0 ? (
        <EmptyState title="Henüz yayın kapısı raporu yok" />
      ) : (
        <DataTable caption="Yayın kapısı raporları">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Müşteri / site
              </th>
              <th scope="col" className={th}>
                Sonuç
              </th>
              <th scope="col" className={th}>
                Başarı
              </th>
              <th scope="col" className={th}>
                Kritik ihlal
              </th>
              <th scope="col" className={th}>
                Model
              </th>
              <th scope="col" className={th}>
                Veri seti
              </th>
              <th scope="col" className={th}>
                Tarih
              </th>
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr key={report.report_id}>
                <th scope="row" className={`${td} font-medium`}>
                  <Link
                    href={`/admin/customers/${report.organization_id}`}
                    className="focus-ring rounded underline decoration-edge underline-offset-4"
                  >
                    {report.organization_name}
                  </Link>
                  <span className="block text-xs font-normal text-body">
                    {report.site_name}
                  </span>
                </th>
                <td className={td}>
                  {report.passed ? (
                    <Badge tone="mint">Geçti</Badge>
                  ) : (
                    <Badge tone="amber">Kaldı</Badge>
                  )}
                  {report.failures.length ? (
                    <span className="mt-1 block text-xs text-body">
                      {report.failures.join(", ")}
                    </span>
                  ) : null}
                </td>
                <td className={td}>
                  {pct(report.pass_rate)}
                  <span className="block text-xs text-body">
                    eşik {pct(report.acceptance_threshold)}
                  </span>
                </td>
                <td className={td}>{report.critical_violations}</td>
                <td className={td}>
                  {report.provider} · {report.model}
                  {report.simulated ? (
                    <span className="block text-xs text-body">Simülasyon</span>
                  ) : null}
                </td>
                <td className={td}>
                  {report.dataset_version}
                  <span className="block text-xs text-body">
                    {report.total_cases} vaka · rubrik {report.rubric_version}
                  </span>
                </td>
                <td className={td}>{formatDateTime(report.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
