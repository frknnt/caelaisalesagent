import { LockKeyhole } from "lucide-react";
import Link from "next/link";

import {
  planFeatureLabels,
  type PlanFeature,
} from "@/lib/billing/plan-features";

/**
 * Shown in place of a page whose feature the tenant's plan does not include.
 * Owners and admins get the way to upgrade; other roles are told who can.
 */
export function PlanFeatureLocked({
  feature,
  description,
  canUpgrade,
}: {
  feature: PlanFeature;
  description: string;
  canUpgrade: boolean;
}) {
  const label = planFeatureLabels[feature];
  return (
    <section
      aria-labelledby="plan-feature-locked-title"
      data-plan-feature-locked={feature}
      className="border-line bg-paper mx-auto max-w-2xl rounded-2xl border p-6 text-center sm:p-10"
    >
      <span className="bg-mist text-ink mx-auto grid size-12 place-items-center rounded-xl">
        <LockKeyhole aria-hidden="true" className="size-5" />
      </span>
      <h1
        id="plan-feature-locked-title"
        className="mt-5 text-2xl font-semibold tracking-tight"
      >
        {label} planınızda yok
      </h1>
      <p className="text-body mx-auto mt-3 max-w-lg leading-7">{description}</p>
      {canUpgrade ? (
        <Link
          href="/app/plans"
          className="focus-ring bg-night mt-6 inline-flex min-h-11 items-center justify-center rounded-full px-6 font-semibold text-white"
        >
          Planı yükselt
        </Link>
      ) : (
        <p className="text-body mt-6 text-sm">
          Planı yükseltmek için hesap sahibine veya yöneticisine başvurun.
        </p>
      )}
    </section>
  );
}
