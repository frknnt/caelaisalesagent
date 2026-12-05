import { SubmitButton } from "@/components/forms/SubmitButton";
import { Panel } from "@/components/ui/Panel";
import type { AgencyPortfolio } from "@/lib/agency-workspace/repository";

import { cloneTemplateAction } from "../actions";

export function PortfolioDashboard({ data }: { data: AgencyPortfolio }) {
  if (!data.agency) {
    return (
      <Panel>
        <div className="rounded-card border-line bg-paper border p-7">
          <h1 className="display-md font-normal">No agency workspace</h1>
          <p className="text-body mt-3">
            Ask an owner to add your account to an agency or client workspace.
          </p>
        </div>
      </Panel>
    );
  }
  const metrics = [
    ["Clients", data.metrics.clients],
    ["Sites", data.metrics.sites],
    ["Active clients", data.metrics.activeClients],
    ["Awaiting approval", data.metrics.pendingApprovals],
  ] as const;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Agency portfolio</p>
        <h1 className="display-md mt-2 font-normal">{data.agency.name}</h1>
        <p className="text-body mt-3 max-w-2xl">
          Manage client workspaces without crossing tenant boundaries. Brand
          assets and connector secrets stay scoped to their client.
        </p>
      </header>
      <section
        aria-label="Portfolio summary"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {metrics.map(([label, value]) => (
          <Panel key={label}>
            <div className="rounded-card border-line bg-paper border p-5">
              <p className="text-label">{label}</p>
              <p className="display-sm mt-3 tabular-nums">{value}</p>
            </div>
          </Panel>
        ))}
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="clients-title"
          >
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-label text-accent">Client workspaces</p>
                <h2 id="clients-title" className="display-sm mt-2">
                  Agency → client → site
                </h2>
              </div>
              <span className="text-caption">
                Read scope follows membership
              </span>
            </div>
            {data.clients.length ? (
              <ul className="mt-6 space-y-3">
                {data.clients.map((client) => (
                  <li
                    key={client.organizationId}
                    className="border-line rounded-card border p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{client.name}</h3>
                      <span className="text-caption rounded-full bg-black/5 px-3 py-1">
                        {client.status}
                      </span>
                    </div>
                    <p className="text-caption mt-2">
                      {client.sites.length} site
                      {client.sites.length === 1 ? "" : "s"}
                    </p>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {client.sites.map((site) => (
                        <li
                          className="text-caption border-line rounded-full border px-3 py-1"
                          key={site.id}
                        >
                          {site.name} · {site.active ? "Live" : "Paused"} ·{" "}
                          {site.domain ?? "Domain pending"}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-6">
                No clients yet. Add a client before cloning a workspace.
              </p>
            )}
          </section>
        </Panel>
        <div className="space-y-6">
          <Panel>
            <section
              className="rounded-card border-line bg-paper border p-6"
              aria-labelledby="clone-title"
            >
              <p className="text-label text-accent">Fast setup</p>
              <h2 id="clone-title" className="display-sm mt-2">
                Clone a template
              </h2>
              <p className="text-body mt-2">
                The clone keeps its own version and will not change when the
                source template is updated.
              </p>
              {data.clients.length && data.templates.length ? (
                <form action={cloneTemplateAction} className="mt-5 space-y-4">
                  <label className="block">
                    <span className="text-label">Client</span>
                    <select
                      name="organizationId"
                      className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                    >
                      {data.clients.map((client) => (
                        <option
                          value={client.organizationId}
                          key={client.organizationId}
                        >
                          {client.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-label">Template</span>
                    <select
                      name="templateId"
                      className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                    >
                      {data.templates.map((template) => (
                        <option value={template.id} key={template.id}>
                          {template.name} · v{template.version}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-label">Site name</span>
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      name="siteName"
                      className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border px-3"
                      placeholder="Acme main site"
                    />
                  </label>
                  <SubmitButton
                    label="Clone workspace"
                    pendingLabel="Cloning…"
                  />
                </form>
              ) : (
                <p className="text-body mt-4">
                  A client and template are required.
                </p>
              )}
            </section>
          </Panel>
          <Panel>
            <section
              className="rounded-card border-line bg-paper border p-6"
              aria-labelledby="approvals-title"
            >
              <p className="text-label text-accent">Client review</p>
              <h2 id="approvals-title" className="display-sm mt-2">
                Recent approvals
              </h2>
              {data.approvals.length ? (
                <ul className="mt-4 space-y-3">
                  {data.approvals.map((approval) => (
                    <li key={approval.id} className="border-line border-t pt-3">
                      <p className="font-medium">{approval.summary}</p>
                      <p className="text-caption mt-1">
                        {approval.status.replace("_", " ")}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body mt-4">No approval requests yet.</p>
              )}
            </section>
          </Panel>
        </div>
      </div>
    </div>
  );
}
