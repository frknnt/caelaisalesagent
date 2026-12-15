import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";

import { requirePlatformSection } from "@/lib/platform/guard";

import { ActionForm } from "../../_components/ActionForm";
import { JustificationFields } from "../../_components/JustificationFields";
import { AdminHeader, Panel } from "../../_components/ui";
import { createPlanAction } from "../_actions";
import { PlanFields } from "../_components/PlanFields";

export const metadata: Metadata = { title: "Yeni plan" };
export const dynamic = "force-dynamic";

export default async function NewPlanPage() {
  await requirePlatformSection("plans", "/admin/plans/new");
  return (
    <>
      <AdminHeader
        icon={Package}
        eyebrow={
          <Link
            href="/admin/plans"
            className="focus-ring rounded underline-offset-4 hover:underline"
          >
            Planlar ve fiyatlar
          </Link>
        }
        title="Yeni plan"
        description="Plan gizli ve sınırsız limitlerle açılır. Fiyatı ve limitleri girdikten sonra sitede yayınlayabilirsiniz."
      />
      <Panel title="Plan bilgileri">
        <ActionForm
          action={createPlanAction}
          label="Yeni plan"
          submitLabel="Planı oluştur"
          pendingLabel="Oluşturuluyor…"
        >
          <PlanFields idPrefix="new-plan" />
          <JustificationFields
            idPrefix="new-plan"
            reasons={[
              "POLICY_REVIEW",
              "SALES_AGREEMENT",
              "CAMPAIGN",
              "CUSTOMER_REQUEST",
            ]}
          />
        </ActionForm>
      </Panel>
    </>
  );
}
