import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  AuthorizationError,
  requireAuthorization,
  type AuthorizedContext,
} from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { readSupabasePublicConfig } from "@/lib/env";
import { lineDefinitions, lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";
import { assistantSlots } from "@/lib/workspace/assistant-list";
import { loadAssistantList } from "@/lib/workspace/assistant-list-repository";
import { loadWorkspaceOverview } from "@/lib/workspace/overview";

import { LinePickerDialog } from "./_components/LinePickerDialog";
import { NoWorkspace } from "./_components/NoWorkspace";
import { WidgetHealthAlert } from "./_components/WidgetHealthAlert";
import { AssistantList } from "./_components/overview/AssistantList";
import {
  FirstAgentHero,
  SubscriptionCard,
} from "./_components/overview/FirstAgent";

export const metadata: Metadata = {
  title: "Temsilcilerim",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function loadContext(): Promise<AuthorizedContext | null> {
  if (!readSupabasePublicConfig(process.env)) redirect("/login");
  try {
    return await requireAuthorization();
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    if (error.status === 401) redirect("/login?next=/app");
    return null;
  }
}

function LineReminder() {
  return (
    <section
      aria-labelledby="line-reminder-title"
      className="bg-cael-soft mb-4 flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] px-6 py-5"
    >
      <div>
        <h2 id="line-reminder-title" className="font-semibold">
          Asistanınız ne için?
        </h2>
        <p className="text-body text-sm">
          İşletme türünü seçin; önerilen adımlar ve entegrasyonlar ona göre
          düzenlensin. Şimdilik Genel düzen gösteriliyor.
        </p>
      </div>
      <Link
        href="/app/business"
        className="bg-ink inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black"
      >
        Türü seç
      </Link>
    </section>
  );
}

export default async function WorkspacePage() {
  const context = await loadContext();
  const membership = context?.activeMembership;
  if (!context || !membership) return <NoWorkspace />;

  const [data, lineState, assistants] = await Promise.all([
    loadWorkspaceOverview(membership.organization_id),
    loadAssistantLine(membership.organization_id),
    loadAssistantList(membership.organization_id).catch(() => null),
  ]);
  const canChoose = hasPermission(membership.role, "organization:update");
  const line =
    lineDefinitions[
      lineOrDefault(lineState.status === "chosen" ? lineState.line : null)
    ];
  const askLine = lineState.status === "unset" && canChoose;
  const planBadge = `${line.label} · ${data.quota?.planName ?? "Plan"}`;

  // No agent yet: one clear way forward alongside the plan card.
  if (data.agent.status === "none" && !data.failed.includes("agent")) {
    return (
      <div className="pt-2">
        {askLine ? <LinePickerDialog /> : null}
        {askLine ? <LineReminder /> : null}
        <div className="mb-4 empty:hidden">
          <WidgetHealthAlert
            organizationId={membership.organization_id}
            role={membership.role}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <FirstAgentHero heading="h1" />
          <SubscriptionCard quota={data.quota} planBadge={planBadge} />
        </div>
      </div>
    );
  }

  return (
    <div className="pt-2">
      {askLine ? <LinePickerDialog /> : null}
      {askLine ? <LineReminder /> : null}
      <div className="mb-4 empty:hidden">
        <WidgetHealthAlert
          organizationId={membership.organization_id}
          role={membership.role}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <AssistantList
          assistants={assistants}
          slots={assistantSlots(data.quota?.meters ?? null)}
          planName={data.quota?.planName ?? null}
          canCreate={canChoose}
          canDelete={membership.role === "owner"}
          now={data.window.now}
        />
        <SubscriptionCard quota={data.quota} planBadge={planBadge} />
      </div>
    </div>
  );
}
