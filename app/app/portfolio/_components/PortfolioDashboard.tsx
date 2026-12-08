import { SubmitButton } from "@/components/forms/SubmitButton";
import { Panel } from "@/components/ui/Panel";
import type { AgencyPortfolio } from "@/lib/agency-workspace/repository";

import { cloneTemplateAction } from "../actions";

export function PortfolioDashboard({ data }: { data: AgencyPortfolio }) {
  if (!data.agency) {
    return (
      <Panel>
        <div className="rounded-card border-line bg-paper border p-7">
          <h1 className="display-md font-normal">Ajans çalışma alanı yok</h1>
          <p className="text-body mt-3">
            Hesabınızı bir ajans veya müşteri çalışma alanına eklemesi için
            çalışma alanı sahibine başvurun.
          </p>
        </div>
      </Panel>
    );
  }
  const metrics = [
    ["Müşteriler", data.metrics.clients],
    ["Siteler", data.metrics.sites],
    ["Aktif müşteriler", data.metrics.activeClients],
    ["Onay bekleyenler", data.metrics.pendingApprovals],
  ] as const;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Ajans portföyü</p>
        <h1 className="display-md mt-2 font-normal">{data.agency.name}</h1>
        <p className="text-body mt-3 max-w-2xl">
          Tenant sınırlarını aşmadan müşteri çalışma alanlarını yönetin. Marka
          varlıkları ve bağlayıcı sırları yalnızca ilgili müşterinin kapsamında
          kalır.
        </p>
      </header>
      <section
        aria-label="Portföy özeti"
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
                <p className="text-label text-accent">
                  Müşteri çalışma alanları
                </p>
                <h2 id="clients-title" className="display-sm mt-2">
                  Ajans → müşteri → site
                </h2>
              </div>
              <span className="text-caption">
                Okuma kapsamı üyeliğe bağlıdır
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
                        {client.status === "active"
                          ? "Aktif"
                          : client.status === "paused"
                            ? "Duraklatıldı"
                            : client.status}
                      </span>
                    </div>
                    <p className="text-caption mt-2">
                      {client.sites.length} site
                    </p>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {client.sites.map((site) => (
                        <li
                          className="text-caption border-line rounded-full border px-3 py-1"
                          key={site.id}
                        >
                          {site.name} ·{" "}
                          {site.active ? "Yayında" : "Duraklatıldı"} ·{" "}
                          {site.domain ?? "Alan adı bekleniyor"}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-6">
                Henüz müşteri yok. Çalışma alanını kopyalamadan önce müşteri
                ekleyin.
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
              <p className="text-label text-accent">Hızlı kurulum</p>
              <h2 id="clone-title" className="display-sm mt-2">
                Şablonu kopyala
              </h2>
              <p className="text-body mt-2">
                Kopya kendi sürümünü korur ve kaynak şablon güncellendiğinde
                değişmez.
              </p>
              {data.clients.length && data.templates.length ? (
                <form action={cloneTemplateAction} className="mt-5 space-y-4">
                  <label className="block">
                    <span className="text-label">Müşteri</span>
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
                    <span className="text-label">Şablon</span>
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
                    <span className="text-label">Site adı</span>
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      name="siteName"
                      className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border px-3"
                      placeholder="Acme ana sitesi"
                    />
                  </label>
                  <SubmitButton
                    label="Çalışma alanını kopyala"
                    pendingLabel="Kopyalanıyor…"
                  />
                </form>
              ) : (
                <p className="text-body mt-4">
                  Bir müşteri ve şablon gereklidir.
                </p>
              )}
            </section>
          </Panel>
          <Panel>
            <section
              className="rounded-card border-line bg-paper border p-6"
              aria-labelledby="approvals-title"
            >
              <p className="text-label text-accent">Müşteri incelemesi</p>
              <h2 id="approvals-title" className="display-sm mt-2">
                Son onaylar
              </h2>
              {data.approvals.length ? (
                <ul className="mt-4 space-y-3">
                  {data.approvals.map((approval) => (
                    <li key={approval.id} className="border-line border-t pt-3">
                      <p className="font-medium">{approval.summary}</p>
                      <p className="text-caption mt-1">
                        {approval.status === "pending"
                          ? "Bekliyor"
                          : approval.status === "approved"
                            ? "Onaylandı"
                            : approval.status === "rejected"
                              ? "Reddedildi"
                              : approval.status.replace("_", " ")}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body mt-4">Henüz onay isteği yok.</p>
              )}
            </section>
          </Panel>
        </div>
      </div>
    </div>
  );
}
