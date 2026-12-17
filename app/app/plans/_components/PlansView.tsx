"use client";

import Link from "next/link";

import { PlanCatalog } from "@/components/pricing/PlanCatalog";
import { publishedPlans, type PlanCatalogData } from "@/lib/billing/catalog";
import type { PlanRequest } from "@/lib/billing/plan-requests";
import type { LineDefinition } from "@/lib/workspace/assistant-line";

import { PlanRequestButton, WithdrawPlanRequest } from "./PlanRequest";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Istanbul",
});

/**
 * Panel plan catalog. Customers do not buy a plan here: an owner or admin
 * asks for one and Cael staff assign it. Usage, the period and add-ons live
 * on the subscription page (/app/billing).
 */
export function PlansView({
  line,
  catalog = null,
  currentPlanId,
  planName = null,
  pending = false,
  request = null,
  canRequest = false,
}: {
  line: LineDefinition;
  catalog?: PlanCatalogData | null;
  /** The subscription's plan; not marked while the account is pending. */
  currentPlanId?: string | undefined;
  /** Customer-facing plan name ("Özel plan" for the internal plan). */
  planName?: string | null;
  pending?: boolean;
  request?: PlanRequest | null;
  canRequest?: boolean;
}) {
  const plans = publishedPlans(catalog);
  return (
    <PlanCatalog
      initialLine={line.key}
      changeLineHref="/app/business"
      catalog={plans}
      unavailable={catalog === null}
      {...(currentPlanId && !pending ? { currentPlanId } : {})}
      planAction={(plan) => (
        <PlanRequestButton
          planId={plan.id}
          requested={request?.planId === plan.id}
          canRequest={canRequest}
          dark={plan.recommended}
        />
      )}
      addonsSection={
        <p className="text-body mt-10 text-sm">
          Ek paketler ve bu dönemki kullanımınız{" "}
          <Link
            href="/app/billing"
            className="text-ink font-semibold underline underline-offset-4"
          >
            Abonelik
          </Link>{" "}
          sayfasında.{" "}
          <Link className="underline" href="/app/overview">
            Genel bakışa dön
          </Link>
        </p>
      }
      heading={
        <>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Planlar
          </h1>
          <p className="text-body mt-1 max-w-2xl">
            {!plans
              ? pending
                ? "Hesabınız plan bekliyor."
                : planName
                  ? `Şu an ${planName} kullanıyorsunuz.`
                  : null
              : pending
                ? "Hesabınız plan bekliyor. Size uyan planı talep edin; Cael ekibi onaylayınca temsilciniz sitenizde canlı yanıt verir."
                : `${planName ? `Şu an ${planName} kullanıyorsunuz. ` : ""}Kartlarda güncel liste fiyatları ve standart limitler yer alır. Size özel fiyatı ve kullanım haklarınızı Abonelik sayfasında görebilirsiniz.`}
          </p>
          {request ? (
            <div
              role="status"
              className="bg-cael-soft mt-4 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
            >
              <p className="text-sm">
                <span className="font-semibold">{request.planName}</span> planı
                için talebiniz {dateFormat.format(new Date(request.createdAt))}{" "}
                tarihinde gönderildi. Cael ekibi inceliyor.
              </p>
              {canRequest ? <WithdrawPlanRequest /> : null}
            </div>
          ) : null}
        </>
      }
    />
  );
}
