import type { Metadata } from "next";
import { LifeBuoy } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import {
  PlatformReadError,
  listSupportConversations,
  listSupportGrants,
  readSupportConversation,
  type SupportConversation,
} from "@/lib/platform/repository";
import { platformErrorMessage } from "@/lib/platform/validation";

import { endSupportGrantAction } from "../_actions";
import { ActionForm } from "../_components/ActionForm";
import { JustificationFields } from "../_components/JustificationFields";
import {
  AdminHeader,
  DataTable,
  EmptyState,
  Notice,
  Panel,
  formatDateTime,
  td,
  th,
} from "../_components/ui";

export const metadata: Metadata = { title: "Destek erişimi" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const reasons: Record<string, string> = {
  incident: "Olay",
  configuration_help: "Kurulum yardımı",
  data_request: "Veri talebi",
  billing_question: "Fatura sorusu",
};
const roleLabels: Record<string, string> = {
  visitor: "Ziyaretçi",
  assistant: "Asistan",
  agent: "Temsilci",
  system: "Sistem",
};

const one = (value: string | string[] | undefined) =>
  typeof value === "string" && UUID.test(value) ? value : null;

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{
    org?: string | string[];
    conversation?: string | string[];
  }>;
}) {
  const context = await requirePlatformSection("support", "/admin/support");
  const params = await searchParams;
  const grants = await listSupportGrants();
  const mine = grants.filter((grant) => grant.is_mine && grant.active);
  const orgId = one(params.org);
  const conversationId = one(params.conversation);
  const openGrant = orgId
    ? (mine.find((grant) => grant.organization_id === orgId) ?? null)
    : null;

  let conversations: Awaited<ReturnType<typeof listSupportConversations>> = [];
  let conversation: SupportConversation | null = null;
  let readError: string | null = null;
  if (orgId) {
    try {
      conversations = await listSupportConversations(orgId);
      if (conversationId)
        conversation = await readSupportConversation(orgId, conversationId);
    } catch (error) {
      readError = platformErrorMessage(
        error instanceof PlatformReadError ? error.code : null,
      );
    }
  }

  return (
    <>
      <AdminHeader
        icon={LifeBuoy}
        title="Destek erişimi"
        description="Konuşma içeriği yalnız müşterinin Gizlilik sayfasından verdiği, en fazla 72 saatlik erişimle açılır. Her konuşma okuması müşterinin denetim kaydına yazılır."
      />
      <Notice tone="info">
        Müşteriye vereceğiniz destek kimliği:{" "}
        <code className="rounded bg-paper px-1.5 py-0.5 font-mono">
          {context.userId}
        </code>
      </Notice>

      {orgId ? (
        <Panel
          title={
            openGrant
              ? `${openGrant.organization_name} konuşmaları`
              : "Konuşmalar"
          }
          description={
            openGrant
              ? `Erişim ${formatDateTime(openGrant.expires_at)} tarihinde biter.`
              : undefined
          }
          className="mb-6"
        >
          {readError ? (
            <Notice tone="error">{readError}</Notice>
          ) : conversations.length === 0 ? (
            <EmptyState title="Bu müşteride konuşma yok" />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[20rem_1fr]">
              <ul className="grid content-start gap-1" aria-label="Konuşmalar">
                {conversations.map((item) => (
                  <li key={item.conversation_id}>
                    <Link
                      href={`/admin/support?org=${orgId}&conversation=${item.conversation_id}`}
                      aria-current={
                        item.conversation_id === conversationId
                          ? "true"
                          : undefined
                      }
                      className="focus-ring block rounded-xl px-3 py-2 text-sm hover:bg-mist aria-[current=true]:bg-cael-soft"
                    >
                      <span className="font-medium text-ink">
                        {item.site_name}
                      </span>
                      <span className="block text-xs text-body">
                        {formatDateTime(item.last_message_at)} ·{" "}
                        {item.message_count} mesaj
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div>
                {conversation ? (
                  <ol className="grid gap-3" aria-label="Mesajlar">
                    {conversation.messages.map((message, index) => (
                      <li
                        key={index}
                        className="rounded-xl bg-mist px-4 py-3 text-sm"
                      >
                        <span className="text-xs font-medium text-body">
                          {roleLabels[message.role] ?? message.role} ·{" "}
                          {formatDateTime(message.created_at)}
                        </span>
                        <p className="mt-1 whitespace-pre-wrap text-ink">
                          {message.body}
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-body">
                    Okumak için bir konuşma seçin. Okuma denetim kaydına
                    yazılır.
                  </p>
                )}
              </div>
            </div>
          )}
        </Panel>
      ) : null}

      {grants.length === 0 ? (
        <EmptyState title="Son 30 günde destek erişimi yok">
          Müşteri, destek kimliğinizle Gizlilik sayfasından erişim verdiğinde
          burada görünür.
        </EmptyState>
      ) : (
        <DataTable caption="Destek erişimleri">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Müşteri
              </th>
              <th scope="col" className={th}>
                Personel
              </th>
              <th scope="col" className={th}>
                Neden
              </th>
              <th scope="col" className={th}>
                Süre
              </th>
              <th scope="col" className={th}>
                Durum
              </th>
            </tr>
          </thead>
          <tbody>
            {grants.map((grant) => (
              <tr key={grant.grant_id}>
                <th scope="row" className={`${td} font-medium`}>
                  {grant.is_mine && grant.active ? (
                    <Link
                      href={`/admin/support?org=${grant.organization_id}`}
                      className="focus-ring rounded underline decoration-edge underline-offset-4"
                    >
                      {grant.organization_name}
                    </Link>
                  ) : (
                    grant.organization_name
                  )}
                </th>
                <td className={td}>{grant.support_user}</td>
                <td className={td}>{reasons[grant.reason] ?? grant.reason}</td>
                <td className={td}>
                  {formatDateTime(grant.starts_at)} –{" "}
                  {formatDateTime(grant.revoked_at ?? grant.expires_at)}
                </td>
                <td className={td}>
                  {grant.active ? (
                    <Badge tone="cyan">Açık</Badge>
                  ) : grant.revoked_at ? (
                    <Badge>Kapatıldı</Badge>
                  ) : (
                    <Badge>Süresi doldu</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      {grants.some(
        (grant) =>
          grant.active && (grant.is_mine || context.role === "platform_admin"),
      ) ? (
        <Panel
          title="Erişimi erken kapat"
          description="İş bittiğinde erişimi süresinden önce kapatın."
          className="mt-6 max-w-3xl"
        >
          <ActionForm
            action={endSupportGrantAction}
            label="Erişimi erken kapat"
            submitLabel="Erişimi kapat"
            pendingLabel="Kapatılıyor…"
          >
            <div>
              <label
                htmlFor="grant-id"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Erişim
              </label>
              <select
                id="grant-id"
                name="grantId"
                required
                defaultValue=""
                className="focus-ring min-h-11 w-full rounded-xl border border-edge bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="" disabled>
                  Seçin
                </option>
                {grants
                  .filter(
                    (grant) =>
                      grant.active &&
                      (grant.is_mine || context.role === "platform_admin"),
                  )
                  .map((grant) => (
                    <option key={grant.grant_id} value={grant.grant_id}>
                      {grant.organization_name} · {grant.support_user}
                    </option>
                  ))}
              </select>
            </div>
            <JustificationFields
              idPrefix="grant"
              reasons={["WORK_COMPLETED", "INCIDENT", "CUSTOMER_REQUEST"]}
            />
          </ActionForm>
        </Panel>
      ) : null}
    </>
  );
}
