import Link from "next/link";

import {
  REJECTION_REASONS,
  RETENTION_FIELDS,
  SUPPORT_REASONS,
  VERIFICATION_METHODS,
  type ExportLink,
  type PrivacyOverview,
  type PrivacyRequest,
} from "@/lib/privacy/types";

import {
  completeErasureAction,
  createExportLinkAction,
  createRequestAction,
  grantSupportAction,
  rejectRequestAction,
  revokeExportLinkAction,
  revokeSupportAction,
  saveRetentionAction,
  verifyRequestAction,
} from "../actions";
import { ActionForm, PendingButton } from "./ActionForm";

const inputClass =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 text-sm";
const card = "rounded-card border-line bg-paper border p-5 sm:p-6";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const formatDate = (value: string) =>
  `${dateFormat.format(new Date(value))} UTC`;
const humanize = (value: string) =>
  value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());

const STATUS_STYLE: Record<PrivacyRequest["status"], string> = {
  received: "bg-amber-100 text-amber-900",
  verified: "bg-sky-100 text-sky-900",
  completed: "bg-mint-soft text-mint-ink",
  rejected: "bg-black/5 text-black",
};

function Counts({ counts }: { counts: Record<string, number | boolean> }) {
  const entries = Object.entries(counts).filter(
    ([, value]) => typeof value === "number",
  );
  if (entries.length === 0) return null;
  return (
    <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {entries.map(([key, value]) => (
        <div key={key} className="flex gap-1">
          <dt className="text-body">{humanize(key)}</dt>
          <dd className="font-medium tabular-nums">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function RequestActions({
  request,
  links,
}: {
  request: PrivacyRequest;
  links: ExportLink[];
}) {
  if (request.status === "received")
    return (
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <ActionForm
          action={verifyRequestAction}
          label={`Verify requester, request ${request.id.slice(0, 8)}`}
          className="grid gap-2"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <label className="grid gap-1 text-sm font-medium">
            Verification method
            <select name="method" className={inputClass} required>
              {VERIFICATION_METHODS.map((method) => (
                <option key={method} value={method}>
                  {humanize(method)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <PendingButton label="Mark verified" pendingLabel="Saving..." />
          </div>
        </ActionForm>
        <ActionForm
          action={rejectRequestAction}
          label={`Reject request ${request.id.slice(0, 8)}`}
          className="grid gap-2"
        >
          <input type="hidden" name="requestId" value={request.id} />
          <label className="grid gap-1 text-sm font-medium">
            Rejection reason
            <select name="reason" className={inputClass} required>
              {REJECTION_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {humanize(reason)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <PendingButton
              label="Reject"
              pendingLabel="Saving..."
              tone="quiet"
            />
          </div>
        </ActionForm>
      </div>
    );
  if (request.status === "verified" && request.kind === "erasure")
    return (
      <ActionForm
        action={completeErasureAction}
        label={`Erase subject data, request ${request.id.slice(0, 8)}`}
        className="mt-4 grid gap-2 sm:max-w-md"
      >
        <input type="hidden" name="requestId" value={request.id} />
        <p className="text-caption">
          Removes uploaded files first, then every visitor, conversation, form,
          result and connector record of this person. Analytics stay as
          anonymous counts. This cannot be undone.
        </p>
        <label className="grid gap-1 text-sm font-medium">
          Type ERASE to confirm
          <input
            name="confirm"
            className={inputClass}
            autoComplete="off"
            required
          />
        </label>
        <div>
          <PendingButton
            label="Erase permanently"
            pendingLabel="Erasing..."
            tone="danger"
          />
        </div>
      </ActionForm>
    );
  if (request.kind === "access_export" && request.status !== "rejected")
    return (
      <div className="mt-4 grid gap-4">
        <form
          method="post"
          action={`/app/privacy/requests/${request.id}/export`}
        >
          <button
            type="submit"
            className="focus-ring border-line min-h-11 rounded-full border bg-paper px-5 text-sm font-medium"
          >
            Download export (JSON)
          </button>
        </form>
        {request.status === "completed" ? (
          <ActionForm
            action={createExportLinkAction}
            label={`Create download link, request ${request.id.slice(0, 8)}`}
            className="grid gap-2 sm:grid-cols-[10rem_auto] sm:items-end"
          >
            <input type="hidden" name="requestId" value={request.id} />
            <label className="grid gap-1 text-sm font-medium">
              Valid for (days)
              <input
                name="days"
                type="number"
                min={1}
                max={7}
                defaultValue={7}
                className={inputClass}
                required
              />
            </label>
            <div>
              <PendingButton
                label="Create signed link"
                pendingLabel="Creating..."
              />
            </div>
          </ActionForm>
        ) : null}
        {links.length > 0 ? (
          <ul className="grid gap-2" aria-label="Download links">
            {links.map((link) => (
              <li
                key={link.id}
                className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-2 text-sm"
              >
                <span>
                  {link.revokedAt
                    ? "Revoked"
                    : `Expires ${formatDate(link.expiresAt)}`}{" "}
                  · {link.downloadCount}/{link.maxDownloads} downloads
                </span>
                {link.revokedAt ? null : (
                  <ActionForm
                    action={revokeExportLinkAction}
                    label={`Revoke download link ${link.id.slice(0, 8)}`}
                  >
                    <input type="hidden" name="linkId" value={link.id} />
                    <PendingButton
                      label="Revoke"
                      pendingLabel="Revoking..."
                      tone="quiet"
                    />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  return null;
}

export function PrivacyDashboard({ overview }: { overview: PrivacyOverview }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-label text-accent">KVKK and GDPR</p>
          <h1 className="display-md mt-2 font-normal">
            Privacy and data rights
          </h1>
          <p className="text-body mt-3 max-w-2xl">
            Access and erasure requests are verified, answered within 30 days
            and kept as evidence without the person&apos;s contact details.
          </p>
        </div>
        <Link className="focus-ring text-link min-h-11" href="/app">
          Back to workspace
        </Link>
      </header>

      <section className={card} aria-labelledby="new-request-title">
        <h2 id="new-request-title" className="text-xl font-medium">
          Record a request
        </h2>
        <p className="text-caption mt-1">
          The contact is matched against visitors and forms, then stored only as
          a hash.
        </p>
        <ActionForm
          action={createRequestAction}
          label="Record a data subject request"
          className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <label className="grid gap-1 text-sm font-medium">
            Request type
            <select name="kind" className={inputClass} required>
              <option value="access_export">Access and export</option>
              <option value="erasure">Erasure</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Email or phone
            <input
              name="contact"
              className={inputClass}
              autoComplete="off"
              maxLength={254}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Conversation ID (optional)
            <input
              name="conversationId"
              className={inputClass}
              autoComplete="off"
            />
          </label>
          <div className="sm:col-span-3">
            <PendingButton label="Record request" pendingLabel="Matching..." />
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="requests-title" className="space-y-3">
        <h2 id="requests-title" className="text-xl font-medium">
          Requests
        </h2>
        {overview.requests.length === 0 ? (
          <p className={`${card} text-body`}>No data subject requests yet.</p>
        ) : (
          <ul className="grid gap-3">
            {overview.requests.map((request) => (
              <li key={request.id} className={card}>
                <article aria-label={`${humanize(request.kind)} request`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-medium">
                      {request.kind === "erasure"
                        ? "Erasure"
                        : "Access and export"}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[request.status]}`}
                    >
                      {humanize(request.status)}
                    </span>
                  </div>
                  <p className="text-caption mt-2">
                    Received {formatDate(request.receivedAt)} · due{" "}
                    {formatDate(request.dueAt)} · {request.subjectCount} matched
                    record(s)
                    {request.verificationMethod
                      ? ` · verified by ${humanize(request.verificationMethod)}`
                      : ""}
                    {request.rejectionReason
                      ? ` · ${humanize(request.rejectionReason)}`
                      : ""}
                  </p>
                  <Counts counts={request.result} />
                  <RequestActions
                    request={request}
                    links={overview.exportLinks.filter(
                      (link) => link.requestId === request.id,
                    )}
                  />
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="retention-title">
        <h2 id="retention-title" className="text-xl font-medium">
          Retention policy
        </h2>
        <p className="text-caption mt-1">
          {overview.retentionCustomized
            ? "Custom policy."
            : "Platform defaults apply until you save a policy."}{" "}
          A daily job erases or anonymizes data older than these limits.
        </p>
        <ActionForm
          action={saveRetentionAction}
          label="Retention policy"
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {RETENTION_FIELDS.map((field) => (
            <label key={field.key} className="grid gap-1 text-sm font-medium">
              {field.label} (days)
              <input
                name={field.key}
                type="number"
                min={field.min}
                max={field.max}
                defaultValue={overview.retention[field.key]}
                className={inputClass}
                required
              />
            </label>
          ))}
          <div className="sm:col-span-full">
            <PendingButton label="Save policy" pendingLabel="Saving..." />
          </div>
        </ActionForm>
        <h3 className="mt-6 font-medium">Recent runs</h3>
        {overview.runs.length === 0 ? (
          <p className="text-body mt-2 text-sm">No retention run yet.</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {overview.runs.map((run) => (
              <li key={run.id} className="border-line border-t pt-2 text-sm">
                <span className="font-mono text-xs">{run.runKey}</span> ·{" "}
                {formatDate(run.completedAt)}
                <Counts counts={run.counts} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="support-title">
        <h2 id="support-title" className="text-xl font-medium">
          Support access
        </h2>
        <p className="text-caption mt-1">
          Cael support can read a conversation only during a window you grant.
          Every read is audited.
        </p>
        <ActionForm
          action={grantSupportAction}
          label="Grant support access"
          className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <label className="grid gap-1 text-sm font-medium">
            Support user ID
            <input
              name="supportUserId"
              className={inputClass}
              autoComplete="off"
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Reason
            <select name="reason" className={inputClass} required>
              {SUPPORT_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {humanize(reason)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Hours (1-72)
            <input
              name="hours"
              type="number"
              min={1}
              max={72}
              defaultValue={24}
              className={inputClass}
              required
            />
          </label>
          <div className="sm:col-span-3">
            <PendingButton label="Grant access" pendingLabel="Granting..." />
          </div>
        </ActionForm>
        {overview.supportGrants.length === 0 ? (
          <p className="text-body mt-4 text-sm">No support access granted.</p>
        ) : (
          <ul className="mt-4 grid gap-2" aria-label="Support grants">
            {overview.supportGrants.map((grant) => (
              <li
                key={grant.id}
                className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-2 text-sm"
              >
                <span>
                  {humanize(grant.reason)} ·{" "}
                  {grant.revokedAt
                    ? "revoked"
                    : `until ${formatDate(grant.expiresAt)}`}
                </span>
                {grant.revokedAt ? null : (
                  <ActionForm
                    action={revokeSupportAction}
                    label={`Revoke support access ${grant.id.slice(0, 8)}`}
                  >
                    <input type="hidden" name="grantId" value={grant.id} />
                    <PendingButton
                      label="Revoke"
                      pendingLabel="Revoking..."
                      tone="quiet"
                    />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="consent-title">
        <h2 id="consent-title" className="text-xl font-medium">
          Consent ledger
        </h2>
        <p className="text-caption mt-1">
          Purpose, text version, time and source of each consent, newest first.
        </p>
        {overview.consents.length === 0 ? (
          <p className="text-body mt-4 text-sm">No consent recorded yet.</p>
        ) : (
          <div
            className="focus-ring mt-4 overflow-x-auto"
            role="region"
            aria-label="Consent ledger table"
            tabIndex={0}
          >
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-line border-b">
                  <th className="py-2 pr-3 font-medium">Purpose</th>
                  <th className="py-2 pr-3 font-medium">Text</th>
                  <th className="py-2 pr-3 font-medium">Decision</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 font-medium">Recorded</th>
                </tr>
              </thead>
              <tbody>
                {overview.consents.map((consent, index) => (
                  <tr key={index} className="border-line border-b">
                    <td className="py-2 pr-3">{humanize(consent.purpose)}</td>
                    <td className="py-2 pr-3 font-mono text-xs">
                      {consent.textVersion}
                    </td>
                    <td className="py-2 pr-3">
                      {consent.granted ? "Granted" : "Refused"}
                    </td>
                    <td className="py-2 pr-3">{humanize(consent.source)}</td>
                    <td className="py-2">{formatDate(consent.recordedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
