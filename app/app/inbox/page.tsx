import {
  CheckCheck,
  ExternalLink,
  MessageSquare,
  Search,
  Settings,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { loadBillingOverview } from "@/lib/billing/repository";
import { cn } from "@/lib/cn";
import { loadIntegrationPanel } from "@/lib/connectors/runtime/panel";
import { ensureQualification } from "@/lib/qualification/repository";
import { createClient } from "@/lib/supabase/server";

import { initials } from "../_components/AppShell";
import { NoAccess } from "../_components/NoAccess";
import {
  addInternalNote,
  closeConversation,
  decideShadowReview,
  markConversationRead,
  releaseConversation,
  sendRepresentativeReply,
  takeOverConversation,
} from "./actions";
import {
  ConversationAssignee,
  type AssignableMember,
} from "./_components/ConversationAssignee";
import { ConversationPriority } from "./_components/ConversationPriority";
import { ConversationTags } from "./_components/ConversationTags";
import { InboxLiveRefresh } from "./_components/InboxLiveRefresh";
import { LeadDossier } from "./_components/LeadDossier";
import { normalizePriority, PriorityBars } from "./_components/priority";

export const metadata: Metadata = {
  title: "Gelen kutusu",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Params = Promise<Record<string, string | string[] | undefined>>;
type Conversation = {
  id: string;
  site_id: string;
  status: string;
  handoff_state: string;
  assigned_to: string | null;
  assignment_version: number;
  handoff_reason: string | null;
  sla_due_at: string | null;
  first_human_response_at: string | null;
  last_message_at: string;
  created_at: string;
  summary: string | null;
  lead_context: unknown;
  tags: string[];
  priority: string;
};

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const date = (value: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value));

const relative = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });
const currentTimeMs = () => Date.now();
function ago(value: string, now: number) {
  const minutes = Math.round((Date.parse(value) - now) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

function readContextField(context: unknown, keys: string[]): string | null {
  if (!context || typeof context !== "object" || Array.isArray(context))
    return null;
  const record = context as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim())
      return value.trim().slice(0, 80);
  }
  return null;
}

const hasObjectValues = (value: unknown) =>
  Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length,
  );

const noticeLabels: Record<string, string> = {
  "taken-over": "Konuşma devralındı",
  released: "Konuşma AI temsilcisine döndürüldü",
  closed: "Konuşma kapatıldı",
  "reply-sent": "Yanıt gönderildi",
  "shadow-send": "Taslak değişmeden gönderildi",
  "shadow-edit_send": "Taslak düzenlenip gönderildi",
  "shadow-reject": "Taslak reddedildi",
  "note-added": "İç not eklendi",
  read: "Okundu olarak işaretlendi",
  "route-human": "İnsan takibi yönlendirmesi kaydedildi",
  "route-booking": "Randevu yönlendirmesi kaydedildi",
  "route-quote_request": "Teklif yönlendirmesi kaydedildi",
  "route-nurture": "Takip yönlendirmesi kaydedildi",
  "route-self_service": "Self servis yönlendirmesi kaydedildi",
  "connector-retry-queued": "Bağlayıcı teslimatı yeniden kuyruğa alındı",
  "booking-queued": "Randevu isteği kuyruğa alındı",
};
const errorLabels: Record<string, string> = {
  INVALID_ACTION: "İşlem geçersiz.",
  ASSIGNMENT_CONFLICT: "Konuşma başka bir sekmede değişti. Sayfayı yenileyin.",
  TAKEOVER_FAILED: "Konuşma devralınamadı.",
  RELEASE_FAILED: "Konuşma AI temsilcisine döndürülemedi.",
  CLOSE_FAILED: "Konuşma kapatılamadı.",
  INVALID_REPLY: "Yanıt boş veya çok uzun.",
  REPLY_FAILED: "Yanıt gönderilemedi.",
  INVALID_SHADOW_DECISION: "Gölge taslak kararı geçersiz.",
  REVIEW_CONFLICT: "Taslak başka bir inceleyici tarafından değiştirildi.",
  REVIEW_DECISION_FAILED: "Taslak kararı kaydedilemedi.",
  INVALID_NOTE: "Not boş veya çok uzun.",
  NOTE_FAILED: "Not kaydedilemedi.",
  MARK_READ_FAILED: "Konuşma okundu olarak işaretlenemedi.",
  INVALID_ROUTE: "Yönlendirme seçimi geçersiz.",
  ROUTE_NOT_FOUND: "Yönlendirme kaydı bulunamadı.",
  ROUTE_NOT_ALLOWED: "Bu yönlendirmeye izin verilmiyor.",
  INVALID_CONNECTOR_RETRY: "Bağlayıcı yeniden deneme isteği geçersiz.",
  CONNECTOR_RETRY_FAILED: "Bağlayıcı teslimatı yeniden kuyruğa alınamadı.",
  INVALID_BOOKING: "Randevu seçimi geçersiz.",
  CALENDAR_NOT_CONFIGURED: "Takvim bağlayıcısı yapılandırılmamış.",
  CALENDAR_UNAVAILABLE: "Takvim şu anda kullanılamıyor.",
  SLOT_UNAVAILABLE: "Seçilen saat artık uygun değil.",
  BOOKING_QUEUE_FAILED: "Randevu isteği kuyruğa alınamadı.",
};

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  let context;
  try {
    context = await requireAuthorization("inbox:manage");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/inbox");
    // Viewers and editors have no inbox: say so instead of a load error.
    if (error instanceof AuthorizationError) return <NoAccess />;
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const userId = context.user.id;
  const params = await searchParams;
  const query = one(params.q).toLocaleLowerCase("tr").slice(0, 120);
  const filter = one(params.filter) || "all";
  const assignment = one(params.assignment) || "all";
  const selectedId = one(params.conversation);
  const client = await createClient();
  const now = currentTimeMs();

  const [
    { data: conversationRows },
    { data: profiles },
    { data: reads },
    { data: siteRows },
    { data: memberRows },
    billingOverview,
  ] = await Promise.all([
    client
      .from("conversations")
      .select(
        "id,site_id,status,handoff_state,assigned_to,assignment_version,handoff_reason,sla_due_at,first_human_response_at,last_message_at,created_at,summary,lead_context,tags,priority",
      )
      .eq("organization_id", organizationId)
      .order("last_message_at", { ascending: false })
      .limit(100),
    client.from("profiles").select("id,display_name").limit(200),
    client
      .from("conversation_reads")
      .select("conversation_id,last_read_at")
      .eq("organization_id", organizationId)
      .eq("user_id", userId),
    client
      .from("sites")
      .select("id,name")
      .eq("organization_id", organizationId),
    client
      .from("memberships")
      .select("user_id,role")
      .eq("organization_id", organizationId)
      .in("role", ["owner", "admin", "sales"]),
    loadBillingOverview(organizationId).catch(() => null),
  ]);

  const conversations = (conversationRows ?? []) as Conversation[];
  const sites = new Map((siteRows ?? []).map((site) => [site.id, site.name]));
  const ids = conversations.map(({ id }) => id);
  const { data: recentMessages } = ids.length
    ? await client
        .from("messages")
        .select("conversation_id,body,created_at,sender_type")
        .eq("organization_id", organizationId)
        .in("conversation_id", ids)
        .order("created_at", { ascending: false })
    : { data: [] };

  const latest = new Map<string, { body: string; created_at: string }>();
  const searchableTranscript = new Map<string, string>();
  for (const message of recentMessages ?? []) {
    searchableTranscript.set(
      message.conversation_id,
      `${searchableTranscript.get(message.conversation_id) ?? ""} ${message.body}`,
    );
    if (!latest.has(message.conversation_id))
      latest.set(message.conversation_id, message);
  }
  const readAt = new Map(
    (reads ?? []).map((item) => [item.conversation_id, item.last_read_at]),
  );
  const people = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile.display_name]),
  );
  const assignableMembers: AssignableMember[] = (memberRows ?? [])
    .map((member) => ({
      userId: member.user_id,
      name: people.get(member.user_id)?.trim() || "Ekip üyesi",
      role: member.role,
      isCurrentUser: member.user_id === userId,
    }))
    .sort((a, b) => {
      if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
      return a.name.localeCompare(b.name, "tr-TR");
    });
  const seatUsage = billingOverview?.usage.find(
    (item) => item.metric === "seat",
  );
  const seatQuota = seatUsage
    ? {
        used: seatUsage.used,
        limit:
          seatUsage.hardLimit === null
            ? null
            : seatUsage.hardLimit + seatUsage.graceAmount,
      }
    : null;

  const counts = {
    all: conversations.length,
    unassigned: conversations.filter(
      (c) => c.status === "open" && !c.assigned_to,
    ).length,
    mine: conversations.filter(
      (c) => c.status === "open" && c.assigned_to === userId,
    ).length,
    handoff: conversations.filter(
      (c) => c.status === "open" && c.handoff_state === "human",
    ).length,
    closed: conversations.filter((c) => c.status === "closed").length,
  };

  const visible = conversations.filter((conversation) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "handoff"
        ? conversation.handoff_state === "human" &&
          conversation.status === "open"
        : conversation.status === filter);
    const matchesAssignment =
      assignment === "all" ||
      (assignment === "mine"
        ? conversation.assigned_to === userId
        : assignment === "unassigned"
          ? !conversation.assigned_to
          : true);
    const haystack =
      `${searchableTranscript.get(conversation.id) ?? ""} ${conversation.summary ?? ""} ${conversation.handoff_reason ?? ""}`.toLocaleLowerCase(
        "tr",
      );
    return (
      matchesFilter && matchesAssignment && (!query || haystack.includes(query))
    );
  });

  const selected =
    conversations.find(({ id }) => id === selectedId) ?? visible[0] ?? null;

  const detail = selected
    ? await Promise.all([
        client
          .from("messages")
          .select(
            "id,body,created_at,sender_type,author_user_id,citations,handoff",
          )
          .eq("organization_id", organizationId)
          .eq("conversation_id", selected.id)
          .order("created_at"),
        client
          .from("conversation_notes")
          .select("id,body,created_at,author_user_id")
          .eq("organization_id", organizationId)
          .eq("conversation_id", selected.id)
          .order("created_at"),
        client
          .from("conversation_tool_events")
          .select("id,tool_name,outcome,summary,created_at")
          .eq("organization_id", organizationId)
          .eq("conversation_id", selected.id)
          .order("created_at"),
        client
          .from("shadow_reviews")
          .select(
            "id,draft_body,citations,tool_proposals,created_at,visitor_message_id",
          )
          .eq("organization_id", organizationId)
          .eq("conversation_id", selected.id)
          .eq("status", "pending")
          .order("created_at"),
      ])
    : null;

  const messages = detail?.[0].data ?? [];
  const notes = detail?.[1].data ?? [];
  const tools = detail?.[2].data ?? [];
  const reviews = detail?.[3].data ?? [];
  // Only a shadow-mode agent produces drafts, so only then is "none waiting" news.
  const { data: shadowAgent } = selected
    ? await client
        .from("agents")
        .select("operation_mode")
        .eq("organization_id", organizationId)
        .eq("site_id", selected.site_id)
        .maybeSingle()
    : { data: null };
  const qualification = selected
    ? await ensureQualification(selected.id)
    : null;
  const integrationPanel = qualification
    ? await loadIntegrationPanel(qualification.id, qualification.selectedRoute)
    : null;
  const notice = one(params.notice);
  const error = one(params.error);

  const selectedRequester = selected
    ? (readContextField(selected.lead_context, [
        "name",
        "full_name",
        "fullName",
        "company",
      ]) ?? "Anonim")
    : "Anonim";
  const selectedEmail = selected
    ? readContextField(selected.lead_context, ["email", "e_mail"])
    : null;
  const selectedTitle = selected
    ? selected.summary?.slice(0, 70) ||
      (selectedRequester !== "Anonim"
        ? selectedRequester
        : latest.get(selected.id)?.body.slice(0, 60)) ||
      `Konuşma #${selected.id.slice(0, 6)}`
    : "";

  const tabHref = (nextFilter: string, nextAssignment: string) =>
    `/app/inbox?filter=${nextFilter}&assignment=${nextAssignment}${query ? `&q=${encodeURIComponent(query)}` : ""}`;

  const tabs = [
    {
      label: "Hepsi",
      count: counts.all,
      href: tabHref("all", "all"),
      active: filter === "all" && assignment === "all",
    },
    {
      label: "Atanmamış",
      count: counts.unassigned,
      href: tabHref("open", "unassigned"),
      active: filter === "open" && assignment === "unassigned",
    },
    {
      label: "Bana ait",
      count: counts.mine,
      href: tabHref("open", "mine"),
      active: filter === "open" && assignment === "mine",
    },
    {
      label: "İnsan devri",
      count: counts.handoff,
      href: tabHref("handoff", "all"),
      active: filter === "handoff",
    },
    {
      label: "Kapalı",
      count: counts.closed,
      href: tabHref("closed", "all"),
      active: filter === "closed",
    },
  ];

  const inputClass =
    "border-line bg-paper focus-ring w-full rounded-xl border px-3 py-2 text-sm";

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
      {notice ? (
        <p
          role="status"
          className="border-mint bg-mint-soft mx-4 mt-2 shrink-0 rounded-xl border px-3.5 py-1.5 text-xs font-medium sm:mx-5"
        >
          {noticeLabels[notice] ?? "Konuşma güncellendi"}.
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="border-rose-ink bg-rose-soft text-rose-ink mx-4 mt-2 shrink-0 rounded-xl border px-3.5 py-1.5 text-xs font-medium sm:mx-5"
        >
          {errorLabels[error] ?? "İşlem başarısız oldu."} Yeniden denemeden önce
          sayfayı yenileyin.
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)_20rem] xl:grid-cols-[21.5rem_minmax(0,1fr)_21rem]">
        {/* Left column: Queue & Filters */}
        <section
          aria-label="Konuşmalar"
          className="border-line flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0"
        >
          <div className="border-line shrink-0 space-y-3 border-b p-4">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-display text-lg font-semibold tracking-tight">
                Gelen kutusu
              </h1>
              <InboxLiveRefresh />
            </div>

            <nav
              aria-label="Gelen kutusu sekmeleri"
              className="-mx-1 flex flex-wrap items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((tab) => (
                <Link
                  key={tab.label}
                  href={tab.href}
                  aria-current={tab.active ? "page" : undefined}
                  className={cn(
                    "focus-ring inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                    tab.active
                      ? "bg-night text-white font-semibold"
                      : "text-body hover:bg-mist hover:text-ink",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      tab.active ? "text-white/75" : "text-body",
                    )}
                  >
                    {tab.count}
                  </span>
                </Link>
              ))}
            </nav>

            <form aria-label="Gelen kutusu filtreleri" className="relative">
              <input type="hidden" name="filter" value={filter} />
              <input type="hidden" name="assignment" value={assignment} />
              <Search
                aria-hidden="true"
                className="text-body pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              />
              <input
                aria-label="Konuşmalarda ara"
                name="q"
                type="search"
                defaultValue={query}
                placeholder="Konuşmalarda ara..."
                className="border-line bg-mist/60 focus-ring w-full rounded-xl border py-2 pr-3 pl-9 text-sm"
              />
            </form>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 [scrollbar-width:thin]">
            {!visible.length ? (
              <p className="text-body p-6 text-center text-sm">
                Bu filtrelerle eşleşen konuşma yok.
              </p>
            ) : (
              <ul className="space-y-2">
                {visible.map((conversation) => {
                  const unread =
                    !readAt.get(conversation.id) ||
                    new Date(readAt.get(conversation.id)!) <
                      new Date(conversation.last_message_at);
                  const active = selected?.id === conversation.id;
                  const visitorName = readContextField(
                    conversation.lead_context,
                    ["name", "full_name", "fullName", "company"],
                  );
                  const title =
                    conversation.summary?.slice(0, 50) ||
                    visitorName ||
                    (conversation.handoff_state === "human"
                      ? "İnsan devri"
                      : "AI konuşması");
                  const assignee = conversation.assigned_to
                    ? (people.get(conversation.assigned_to) ?? "Atandı")
                    : null;

                  return (
                    <li key={conversation.id}>
                      <Link
                        href={`/app/inbox?conversation=${conversation.id}&filter=${filter}&assignment=${assignment}&q=${encodeURIComponent(query)}`}
                        className={cn(
                          "focus-ring block rounded-2xl border p-3.5 transition-colors",
                          active
                            ? "border-cael bg-cael-soft/35"
                            : "border-line bg-paper hover:border-edge hover:bg-mist/40",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 truncate text-sm font-semibold">
                            {title}
                          </span>
                          <span className="text-body shrink-0 text-[0.6875rem] tabular-nums">
                            {ago(conversation.last_message_at, now)}
                          </span>
                        </div>

                        <p className="text-body mt-1.5 line-clamp-2 text-xs leading-relaxed">
                          {latest.get(conversation.id)?.body ??
                            "Konuşma başladı"}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                                conversation.handoff_state === "human"
                                  ? "bg-rose-soft text-rose-ink"
                                  : "bg-mist text-body",
                              )}
                            >
                              {conversation.handoff_state === "human"
                                ? "İnsan devri"
                                : "AI"}
                            </span>
                            {unread ? (
                              <span
                                className="bg-cael-soft text-cael-ink rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold"
                                aria-label="Okunmadı"
                              >
                                Yeni
                              </span>
                            ) : null}
                            {normalizePriority(conversation.priority) ===
                            "urgent" ? (
                              <span className="text-rose-ink inline-flex items-center gap-1 text-[0.6875rem] font-semibold">
                                <PriorityBars activeBars={3} tone="rose" />
                                Acil öncelik
                              </span>
                            ) : normalizePriority(conversation.priority) ===
                              "high" ? (
                              <span className="text-ink inline-flex items-center gap-1 text-[0.6875rem] font-semibold">
                                <PriorityBars activeBars={3} tone="ink" />
                                Yüksek öncelik
                              </span>
                            ) : null}
                          </div>
                          {assignee ? (
                            <span
                              title={assignee}
                              className="bg-cael-soft text-cael-ink grid size-6 place-items-center rounded-full text-[0.625rem] font-semibold"
                            >
                              {initials(assignee)}
                            </span>
                          ) : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="border-line text-body shrink-0 border-t px-4 py-2.5 text-xs tabular-nums">
            Gösteriliyor {visible.length ? `1–${visible.length}` : "0"} /{" "}
            {conversations.length} konuşma
          </div>
        </section>

        {/* Center column: Conversation Thread */}
        <section
          aria-label="Konuşma dökümü"
          className="border-line flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0"
        >
          {!selected ? (
            <div className="grid flex-1 place-items-center p-10 text-center">
              <div className="max-w-xs">
                <span
                  aria-hidden="true"
                  className="bg-mist mx-auto grid size-12 place-items-center rounded-2xl"
                >
                  <MessageSquare className="text-body size-5" />
                </span>
                <h2 className="font-display mt-4 text-xl font-semibold">
                  Gelen kutusu temiz
                </h2>
                <p className="text-body mt-1.5 text-sm">
                  Yeni veya devredilmiş konuşmalar burada görünür.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="border-line flex shrink-0 items-center justify-between gap-3 border-b px-5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-body flex items-center gap-2 text-[0.6875rem]">
                    <span className="font-mono uppercase">
                      #{selected.id.slice(0, 6)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">
                      {sites.get(selected.site_id) ?? "Web widget"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <h2 className="font-display truncate text-base font-semibold tracking-tight">
                      {selectedTitle}
                    </h2>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        selected.handoff_state === "human"
                          ? "bg-amber-soft text-amber-ink"
                          : "bg-mist text-body",
                      )}
                    >
                      {selected.handoff_state === "human" ? "Canlı" : "AI"}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <form action={markConversationRead}>
                    <input
                      type="hidden"
                      name="conversationId"
                      value={selected.id}
                    />
                    <input
                      type="hidden"
                      name="version"
                      value={selected.assignment_version}
                    />
                    <button
                      type="submit"
                      className="border-line hover:border-edge focus-ring inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors"
                    >
                      <CheckCheck aria-hidden="true" className="size-3.5" />
                      Okundu işaretle
                    </button>
                  </form>
                  {selected.status === "open" ? (
                    <form action={closeConversation}>
                      <input
                        type="hidden"
                        name="conversationId"
                        value={selected.id}
                      />
                      <input
                        type="hidden"
                        name="version"
                        value={selected.assignment_version}
                      />
                      <button
                        type="submit"
                        className="bg-ink focus-ring inline-flex min-h-8 items-center rounded-full px-3.5 text-xs font-semibold text-white transition hover:bg-black"
                      >
                        Kapat
                      </button>
                    </form>
                  ) : null}
                </div>
              </div>

              {/* Metadata & quick-action pill strip */}
              <div className="border-line bg-paper flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b px-5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Status badge */}
                  <span
                    className={cn(
                      "border-line inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold",
                      selected.status === "open"
                        ? "bg-paper text-ink"
                        : "bg-mist text-body",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 rounded-full",
                        selected.status === "open" ? "bg-cael" : "bg-body/50",
                      )}
                    />
                    {selected.status === "open" ? "Açık" : "Kapalı"}
                  </span>

                  {/* Assignee selector */}
                  <ConversationAssignee
                    key={`assignee-${selected.id}-${selected.assigned_to ?? "none"}`}
                    conversationId={selected.id}
                    initialAssignedTo={selected.assigned_to}
                    initialAssignedName={
                      selected.assigned_to
                        ? (people.get(selected.assigned_to) ?? "Atandı")
                        : null
                    }
                    disabled={selected.status !== "open"}
                    members={assignableMembers}
                    seatQuota={seatQuota}
                  />

                  {/* Quick one-click "Bana ata" or "AI'ya bırak" */}
                  {selected.status === "open" &&
                  selected.assigned_to !== userId ? (
                    <form action={takeOverConversation}>
                      <input
                        type="hidden"
                        name="conversationId"
                        value={selected.id}
                      />
                      <input
                        type="hidden"
                        name="version"
                        value={selected.assignment_version}
                      />
                      <input
                        type="hidden"
                        name="reason"
                        value="sales_requested"
                      />
                      <button
                        type="submit"
                        className="text-cael-ink focus-ring font-semibold underline decoration-cael/50 underline-offset-4 hover:decoration-cael-ink"
                      >
                        Bana ata
                      </button>
                    </form>
                  ) : selected.status === "open" &&
                    selected.handoff_state === "human" ? (
                    <form action={releaseConversation}>
                      <input
                        type="hidden"
                        name="conversationId"
                        value={selected.id}
                      />
                      <input
                        type="hidden"
                        name="version"
                        value={selected.assignment_version}
                      />
                      <button
                        type="submit"
                        className="text-body hover:text-ink focus-ring font-medium underline underline-offset-4"
                      >
                        AI&apos;ya bırak
                      </button>
                    </form>
                  ) : null}

                  {/* Priority selector */}
                  <ConversationPriority
                    key={`priority-${selected.id}`}
                    conversationId={selected.id}
                    initialPriority={selected.priority}
                  />

                  <span
                    aria-hidden="true"
                    className="bg-line hidden h-4 w-px sm:inline-block"
                  />

                  {/* Conversation tags */}
                  <span className="text-body text-[0.6875rem] font-semibold tracking-wide uppercase">
                    Etiketler:
                  </span>
                  <ConversationTags
                    key={selected.id}
                    conversationId={selected.id}
                    initialTags={selected.tags ?? []}
                  />
                </div>

                <span className="text-body inline-flex items-center gap-1.5 text-[0.6875rem]">
                  Son görülme: {ago(selected.last_message_at, now)}
                </span>
              </div>

              {/* Chat messages */}
              <ol
                className="bg-mist/20 focus-ring min-h-[16rem] flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-5 [scrollbar-width:thin] sm:px-7"
                aria-label="Mesajlar"
                tabIndex={0}
              >
                {messages.map((message) => {
                  const isVisitor = message.sender_type === "visitor";
                  const isHuman = message.sender_type === "human";
                  return (
                    <li
                      key={message.id}
                      className={cn(
                        "flex flex-col",
                        isVisitor ? "items-start" : "items-end",
                      )}
                    >
                      <div
                        className={cn(
                          "w-fit max-w-[82%] rounded-[1.25rem] px-4 py-3 text-sm leading-relaxed",
                          isVisitor
                            ? "bg-cael text-white rounded-bl-md"
                            : isHuman
                              ? "bg-amber-soft text-ink rounded-br-md"
                              : "border-line bg-paper text-ink rounded-br-md border shadow-xs",
                        )}
                      >
                        <p className="mb-1 text-[0.6875rem] font-semibold tracking-wide uppercase">
                          {isVisitor
                            ? selectedRequester !== "Anonim"
                              ? selectedRequester
                              : "Ziyaretçi"
                            : isHuman
                              ? (people.get(message.author_user_id ?? "") ??
                                "Temsilci")
                              : "Cael AI"}
                        </p>
                        <p className="whitespace-pre-wrap">
                          {message.body || "Yanıt teslim edilemedi."}
                        </p>
                      </div>
                      <time className="text-body mt-1 px-1 text-[0.6875rem]">
                        {date(message.created_at)}
                      </time>
                    </li>
                  );
                })}
              </ol>

              {/* Shadow reviews */}
              {reviews.length ? (
                <section
                  className="border-amber-ink/30 bg-amber-soft/70 border-t p-4"
                  aria-labelledby="shadow-review-title"
                >
                  <h3
                    id="shadow-review-title"
                    className="text-sm font-semibold"
                  >
                    İnsan incelemesi bekleyen gölge taslaklar ({reviews.length})
                  </h3>
                  <div className="mt-3 grid gap-3">
                    {reviews.map((review) => (
                      <article
                        key={review.id}
                        className="border-line bg-paper grid gap-3 rounded-2xl border p-4 text-sm"
                      >
                        <div>
                          <p className="text-body text-xs font-semibold uppercase">
                            AI taslağı · {date(review.created_at)}
                          </p>
                          <p className="mt-1.5 whitespace-pre-wrap">
                            {review.draft_body}
                          </p>
                        </div>
                        {Array.isArray(review.tool_proposals) &&
                        review.tool_proposals.length ? (
                          <p className="border-line rounded-xl border p-2 text-sm font-medium">
                            {review.tool_proposals.length} araç önerisi ·
                            yalnızca deneme modu
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          <form action={decideShadowReview}>
                            <input
                              type="hidden"
                              name="reviewId"
                              value={review.id}
                            />
                            <input
                              type="hidden"
                              name="conversationId"
                              value={selected.id}
                            />
                            <input type="hidden" name="decision" value="send" />
                            <input
                              type="hidden"
                              name="finalBody"
                              value={review.draft_body}
                            />
                            <input
                              type="hidden"
                              name="reason"
                              value="accepted"
                            />
                            <SubmitButton
                              label="Değiştirmeden gönder"
                              pendingLabel="Gönderiliyor…"
                            />
                          </form>
                          <form
                            action={decideShadowReview}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input
                              type="hidden"
                              name="reviewId"
                              value={review.id}
                            />
                            <input
                              type="hidden"
                              name="conversationId"
                              value={selected.id}
                            />
                            <input
                              type="hidden"
                              name="decision"
                              value="reject"
                            />
                            <input type="hidden" name="finalBody" value="" />
                            <select
                              aria-label="Ret nedeni"
                              className="border-line bg-paper rounded-full border px-3 py-1.5 text-xs"
                              name="reason"
                              defaultValue="unsafe"
                            >
                              <option value="unsafe">Güvenli değil</option>
                              <option value="unsupported">
                                Desteksiz iddia
                              </option>
                              <option value="irrelevant">İlgisiz</option>
                              <option value="duplicate">Yinelenen</option>
                              <option value="other">Diğer</option>
                            </select>
                            <SubmitButton
                              label="Taslağı reddet"
                              pendingLabel="Reddediliyor…"
                            />
                          </form>
                        </div>
                        <details className="border-line border-t pt-2.5">
                          <summary className="cursor-pointer text-xs font-semibold">
                            Göndermeden önce düzenle
                          </summary>
                          <form
                            action={decideShadowReview}
                            className="mt-2.5 grid gap-2"
                          >
                            <input
                              type="hidden"
                              name="reviewId"
                              value={review.id}
                            />
                            <input
                              type="hidden"
                              name="conversationId"
                              value={selected.id}
                            />
                            <input
                              type="hidden"
                              name="decision"
                              value="edit_send"
                            />
                            <textarea
                              aria-label="Göndermeden önce düzenle"
                              className={`${inputClass} min-h-24`}
                              name="finalBody"
                              maxLength={4000}
                              defaultValue={review.draft_body}
                              required
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label="Düzenleme nedeni"
                                className="border-line bg-paper rounded-full border px-3 py-1.5 text-xs"
                                name="reason"
                                defaultValue="corrected"
                              >
                                <option value="corrected">
                                  Bilgiler düzeltildi
                                </option>
                                <option value="tone">Ton ayarlandı</option>
                                <option value="unsupported">
                                  Desteksiz iddia kaldırıldı
                                </option>
                                <option value="other">Diğer</option>
                              </select>
                              <SubmitButton
                                label="Düzenle ve gönder"
                                pendingLabel="Gönderiliyor…"
                              />
                            </div>
                          </form>
                        </details>
                      </article>
                    ))}
                  </div>
                </section>
              ) : shadowAgent?.operation_mode === "shadow" ? (
                <p className="border-line text-body border-t p-4 text-sm">
                  İnceleme bekleyen gölge taslak yok.
                </p>
              ) : null}

              {/* Reply composer */}
              {selected.status === "open" &&
              selected.handoff_state === "human" &&
              selected.assigned_to === userId ? (
                <form
                  action={sendRepresentativeReply}
                  className="border-line bg-paper relative shrink-0 border-t px-4 py-2.5 sm:px-5"
                >
                  <input
                    type="hidden"
                    name="conversationId"
                    value={selected.id}
                  />
                  <input
                    type="hidden"
                    name="version"
                    value={selected.assignment_version}
                  />
                  <label className="sr-only" htmlFor="inbox-reply-body">
                    Temsilci olarak yanıtla
                  </label>
                  <div className="border-line bg-mist/35 focus-within:border-edge focus-within:bg-paper flex items-end gap-2.5 rounded-2xl border px-3.5 py-2 transition-colors">
                    <textarea
                      id="inbox-reply-body"
                      rows={2}
                      className="max-h-32 min-h-[2.5rem] flex-1 resize-y bg-transparent py-1 text-sm leading-relaxed focus:outline-none"
                      name="body"
                      maxLength={4000}
                      placeholder="Ziyaretçiye yanıtınızı yazın..."
                      required
                    />
                    <SubmitButton
                      label="Yanıtı gönder"
                      pendingLabel="Gönderiliyor…"
                      className="!min-h-9 shrink-0 !rounded-full !px-4 !py-1.5 !text-xs"
                    />
                  </div>
                </form>
              ) : null}

              {/* Collapsible tool history footer */}
              {tools.length > 0 ? (
                <details className="border-line bg-mist/40 shrink-0 border-t px-5 py-2 text-xs">
                  <summary className="text-body flex cursor-pointer items-center gap-2 font-medium">
                    <Wrench aria-hidden="true" className="size-3.5" />
                    Araç güncellemeleri: {tools.length} kayıt
                  </summary>
                  <ul className="mt-2 space-y-1.5 pb-1">
                    {tools.map((tool) => (
                      <li
                        key={tool.id}
                        className="border-line bg-paper rounded-xl border p-2.5"
                      >
                        <span className="font-semibold">{tool.tool_name}</span>{" "}
                        · {tool.outcome} · {date(tool.created_at)}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          )}
        </section>

        {/* Right column: Details & Controls */}
        <aside
          aria-label="Konuşma bağlamı"
          className="bg-paper flex min-h-0 min-w-0 flex-col"
        >
          <div className="border-line shrink-0 border-b px-5 py-3.5">
            <h2 className="text-sm font-semibold">Detaylar</h2>
          </div>

          {!selected ? (
            <p className="text-body p-5 text-sm">
              Ayrıntıları görmek için soldan bir konuşma seçin.
            </p>
          ) : (
            <div className="divide-line relative min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain text-sm [scrollbar-width:thin]">
              {/* Requester */}
              <section className="p-5">
                <p className="text-body text-xs font-semibold uppercase">
                  Talep eden
                </p>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">İsim</dt>
                    <dd className="font-semibold">{selectedRequester}</dd>
                  </div>
                  {selectedEmail ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-body">E-posta</dt>
                      <dd className="truncate font-semibold">
                        {selectedEmail}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              {/* Conversation details */}
              <section className="p-5">
                <p className="text-body text-xs font-semibold uppercase">
                  Detaylar
                </p>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">Kanal</dt>
                    <dd className="font-semibold">
                      {sites.get(selected.site_id) ?? "Web widget"}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">Atanan kişi</dt>
                    <dd className="font-semibold">
                      {selected.assigned_to
                        ? (people.get(selected.assigned_to) ?? "Temsilci")
                        : "Ekip kuyruğu"}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">SLA</dt>
                    <dd className="font-semibold">
                      {selected.first_human_response_at
                        ? "Yanıtlandı"
                        : selected.sla_due_at
                          ? date(selected.sla_due_at)
                          : "Başlamadı"}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">Oluşturuldu</dt>
                    <dd className="font-semibold">
                      {date(selected.created_at)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-body">Son etkinlik</dt>
                    <dd className="font-semibold">
                      {ago(selected.last_message_at, now)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 space-y-1.5 border-t border-line pt-3">
                  <Link
                    href="/app/conversations"
                    className="text-body hover:text-ink flex items-center gap-2 py-1 text-xs font-medium"
                  >
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                    Sohbet kayıtlarında aç
                  </Link>
                  <Link
                    href="/app/live-chat"
                    className="text-body hover:text-ink flex items-center gap-2 py-1 text-xs font-medium"
                  >
                    <Settings aria-hidden="true" className="size-3.5" />
                    Gelen kutusu ayarları
                  </Link>
                </div>
              </section>

              {/* Takeover / Release actions */}
              {selected.status === "open" ? (
                <section className="p-5">
                  <p className="text-body text-xs font-semibold uppercase">
                    Kontrol ve devir
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {selected.handoff_state === "bot" ? (
                      <form action={takeOverConversation} className="space-y-2">
                        <input
                          type="hidden"
                          name="conversationId"
                          value={selected.id}
                        />
                        <input
                          type="hidden"
                          name="version"
                          value={selected.assignment_version}
                        />
                        <label className="block text-xs font-medium">
                          Devir nedeni
                          <select
                            className={`${inputClass} mt-1`}
                            name="reason"
                            defaultValue="sales_requested"
                          >
                            <option value="sales_requested">
                              Satış ekibi istedi
                            </option>
                            <option value="visitor_requested">
                              Ziyaretçi istedi
                            </option>
                            <option value="high_intent">Yüksek niyet</option>
                            <option value="risk_detected">
                              Risk tespit edildi
                            </option>
                          </select>
                        </label>
                        <SubmitButton
                          label="Konuşmayı devral"
                          pendingLabel="Devralınıyor…"
                        />
                      </form>
                    ) : (
                      <form action={releaseConversation}>
                        <input
                          type="hidden"
                          name="conversationId"
                          value={selected.id}
                        />
                        <input
                          type="hidden"
                          name="version"
                          value={selected.assignment_version}
                        />
                        <SubmitButton
                          label="AI temsilcisine döndür"
                          pendingLabel="Bırakılıyor…"
                        />
                      </form>
                    )}
                  </div>
                </section>
              ) : null}

              {/* Lead Dossier */}
              {qualification ? (
                <div className="p-5">
                  <LeadDossier
                    qualification={qualification}
                    integration={integrationPanel}
                    conversationId={selected.id}
                  />
                </div>
              ) : null}

              {/* Extra lead context */}
              {hasObjectValues(selected.lead_context) || selected.summary ? (
                <section className="p-5">
                  <p className="text-body text-xs font-semibold uppercase">
                    Müşteri bağlamı
                  </p>
                  {selected.summary ? (
                    <p className="mt-2 text-xs leading-relaxed">
                      {selected.summary}
                    </p>
                  ) : null}
                  {hasObjectValues(selected.lead_context) ? (
                    <pre className="bg-mist mt-2 overflow-auto rounded-xl p-2.5 text-[0.6875rem] whitespace-pre-wrap text-body">
                      {JSON.stringify(selected.lead_context, null, 2)}
                    </pre>
                  ) : null}
                </section>
              ) : null}

              {/* Internal notes */}
              <section className="p-5">
                <p className="text-body text-xs font-semibold uppercase">
                  İç notlar ({notes.length})
                </p>
                {notes.length ? (
                  <ul className="mt-3 space-y-2.5 text-xs">
                    {notes.map((note) => (
                      <li
                        key={note.id}
                        className="border-cael/50 bg-mist/60 rounded-r-xl border-l-2 px-3 py-2"
                      >
                        <p>{note.body}</p>
                        <span className="text-body mt-1 block text-[0.6875rem]">
                          {people.get(note.author_user_id ?? "") ??
                            "Ekip üyesi"}{" "}
                          · {date(note.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-body mt-2 text-xs">Henüz iç not yok.</p>
                )}
                <form
                  action={addInternalNote}
                  className="relative mt-3 space-y-2"
                >
                  <input
                    type="hidden"
                    name="conversationId"
                    value={selected.id}
                  />
                  <input
                    type="hidden"
                    name="version"
                    value={selected.assignment_version}
                  />
                  <label className="sr-only" htmlFor="inbox-note-body">
                    Not ekle
                  </label>
                  <textarea
                    id="inbox-note-body"
                    className={`${inputClass} min-h-16`}
                    name="body"
                    maxLength={2000}
                    placeholder="Ekip içi not ekleyin..."
                    required
                  />
                  <SubmitButton
                    label="Notu kaydet"
                    pendingLabel="Kaydediliyor…"
                  />
                </form>
              </section>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
