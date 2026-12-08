import Link from "next/link";

import { Panel } from "@/components/ui/Panel";
import type { Bottleneck } from "@/lib/improvements/suggestions";
import type { ImprovementProposal } from "@/lib/improvements/types";

import {
  createSuggestionDraft,
  generatePromptDraft,
  publishProposal,
  rejectProposal,
  rollbackProposal,
} from "../actions";

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const primary =
  "focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white";
const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3 py-2";

const notices: Record<string, { tone: "ok" | "error"; text: string }> = {
  draft_created: {
    tone: "ok",
    text: "Taslak oluşturuldu. Ziyaretçiler için hiçbir şey değişmedi; aşağıdan inceleyin.",
  },
  published: {
    tone: "ok",
    text: "Yeni form sürümü olarak yayınlandı. Açık oturumlar kendi sürümünü korur.",
  },
  rejected: { tone: "ok", text: "Taslak reddedildi. Hiçbir şey yayınlanmadı." },
  rolled_back: {
    tone: "ok",
    text: "Önceki yayınlanmış sürüme geri dönüldü.",
  },
  draft_invalid: {
    tone: "error",
    text: "Oluşturulan taslak doğrulamadan geçemedi ve atıldı. Hiçbir şey kaydedilmedi. Daha açık bir istek deneyin.",
  },
  draft_unavailable: {
    tone: "error",
    text: "AI taslak oluşturucu kullanılamıyor (durduruldu, bütçe aşıldı veya hata verdi). Hiçbir şey kaydedilmedi ya da yayınlanmadı.",
  },
  prompt_invalid: {
    tone: "error",
    text: "Formu 10–2000 karakter arasında açıklayın.",
  },
  suggestion_unavailable: {
    tone: "error",
    text: "Bu öneri artık yeterli kanıta sahip değil. Hiçbir şey kaydedilmedi.",
  },
  name_taken: {
    tone: "error",
    text: "Bu sitede aynı adda bir form zaten var. Başka bir ad seçin.",
  },
  improvement_high_risk_requires_admin: {
    tone: "error",
    text: "Yüksek riskli değişiklikleri çalışma alanı sahibi veya yöneticisi yayınlar.",
  },
  improvement_risk_unacknowledged: {
    tone: "error",
    text: "Yayınlamadan önce her risk işaretini onaylayın.",
  },
  improvement_quality_failed: {
    tone: "error",
    text: "Bu taslak kalite değerlendirmesinden geçemedi ve yayınlanamaz.",
  },
  improvement_proposal_stale: {
    tone: "error",
    text: "Bu taslak oluşturulduktan sonra form değişti. Mevcut sürümden yeni taslak oluşturun.",
  },
  improvement_draft_in_progress: {
    tone: "error",
    text: "Formun yayınlanmamış manuel taslağı var. Önce bunu yayınlayın veya atın.",
  },
  improvement_note_required: {
    tone: "error",
    text: "Kısa bir inceleme notu ekleyin (en az 5 karakter).",
  },
  improvement_rollback_unavailable: {
    tone: "error",
    text: "Yeni formun geri alınacak önceki sürümü yok.",
  },
  improvement_transition_invalid: {
    tone: "error",
    text: "Bu öneri hakkında daha önce karar verildi.",
  },
  improvement_permission_denied: {
    tone: "error",
    text: "Rolünüz bu değişikliği yapamaz.",
  },
  invalid_input: { tone: "error", text: "Formu kontrol edip tekrar deneyin." },
  action_failed: {
    tone: "error",
    text: "İşlem başarısız oldu. Hiçbir şey yayınlanmadı.",
  },
};

const statusLabel: Record<ImprovementProposal["status"], string> = {
  draft: "Taslak – inceleme bekliyor",
  rejected: "Reddedildi",
  published: "Yayınlandı",
  rolled_back: "Geri alındı",
};
const severityClass = {
  high: "border-red-300 bg-red-50",
  medium: "border-amber-300 bg-amber-50",
  low: "border-line bg-white",
} as const;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const metricLabels: Record<string, string> = {
  question_drop_off: "soru ayrılma oranı",
  funnel_step_drop: "huni adımı kaybı",
};
const riskLabels: Record<string, string> = {
  consent_changed: "onay değişti",
  sensitive_field: "hassas alan",
  file_upload: "dosya yükleme",
  redirect_changed: "yönlendirme değişti",
  forced_marketing_consent: "zorunlu pazarlama onayı",
  contact_removed: "iletişim alanı kaldırıldı",
  required_added: "zorunlu alan eklendi",
};
const severityLabels: Record<string, string> = {
  high: "yüksek",
  medium: "orta",
  low: "düşük",
};
const diffLabels: Record<string, string> = {
  add: "Eklendi",
  remove: "Kaldırıldı",
  replace: "Değiştirildi",
};
const criterionLabels: Record<string, string> = {
  need: "ihtiyaç",
  budget: "bütçe",
  timeline: "zaman çizelgesi",
  authority: "yetki",
  engagement: "etkileşim",
};
const verticalLabels: Record<string, string> = {
  agency_consulting: "ajans ve danışmanlık",
  b2b_manufacturer: "B2B üretici",
  education: "eğitim",
};

export function ImprovementsDashboard({
  site,
  sites,
  notice,
  proposals,
  suggestions,
  windowLabel,
  canManage,
  canApproveHighRisk,
}: {
  site: { id: string; name: string };
  sites: Array<{ id: string; name: string }>;
  notice: string | null;
  proposals: ImprovementProposal[];
  suggestions: Array<{
    schemaId: string;
    schemaName: string;
    bottlenecks: Bottleneck[];
  }>;
  windowLabel: string;
  canManage: boolean;
  canApproveHighRisk: boolean;
}) {
  const message = notice ? notices[notice] : null;
  const bottleneckCount = suggestions.reduce(
    (total, item) => total + item.bottlenecks.length,
    0,
  );
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">İnsan onaylı iyileştirme</p>
        <h1 className="display-md mt-2 font-normal">İyileştirmeler</h1>
        <p className="text-body mt-3 max-w-2xl">
          AI ve analizler yalnızca değişiklik taslağı oluşturur. Bir kişi farkı
          inceleyip her riski onaylayarak geri alınabilir yeni form sürümü
          olarak yayınlayana kadar ziyaretçilere hiçbir değişiklik ulaşmaz.
        </p>
        {sites.length > 1 ? (
          <nav aria-label="Siteler" className="mt-4 flex flex-wrap gap-2">
            {sites.map((item) => (
              <Link
                key={item.id}
                href={`/app/improvements?site=${item.id}`}
                aria-current={item.id === site.id ? "page" : undefined}
                className="focus-ring border-line inline-flex min-h-11 items-center rounded-full border px-4 text-sm aria-[current=page]:font-semibold"
              >
                {item.name}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`rounded-card border p-4 text-sm ${
            message.tone === "error"
              ? "border-red-300 bg-red-50"
              : "border-emerald-300 bg-emerald-50"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {canManage ? <PromptForm siteId={site.id} /> : null}

      <Panel>
        <section
          aria-labelledby="bottlenecks-heading"
          className="rounded-card border-line bg-paper space-y-4 border p-6"
        >
          <div>
            <h2 id="bottlenecks-heading" className="display-sm">
              Darboğazlar ve öneriler
            </h2>
            <p className="text-caption mt-1">
              Analiz olaylarından, {windowLabel} (UTC). Değişiklik önerilmesi
              için bir soruyu en az 30 ziyaretçinin görmesi gerekir.
            </p>
          </div>
          {bottleneckCount ? (
            suggestions.map((group) =>
              group.bottlenecks.length ? (
                <div
                  key={group.schemaId}
                  role="group"
                  aria-label={`${group.schemaName} için öneriler`}
                  className="space-y-3"
                >
                  <h3 className="font-semibold">{group.schemaName}</h3>
                  <ul className="space-y-3">
                    {group.bottlenecks.map((item) => (
                      <BottleneckItem
                        key={`${item.kind}-${"fieldKey" in item ? item.fieldKey : item.stage}`}
                        item={item}
                        siteId={site.id}
                        schemaId={group.schemaId}
                        canManage={canManage}
                      />
                    ))}
                  </ul>
                </div>
              ) : null,
            )
          ) : (
            <p className="text-body">
              Henüz yeterli kanıta sahip darboğaz yok. Yayındaki formlar soru
              olayları topladığında öneriler görünür.
            </p>
          )}
        </section>
      </Panel>

      <section aria-labelledby="proposals-heading" className="space-y-4">
        <h2 id="proposals-heading" className="display-sm">
          Öneriler
        </h2>
        {proposals.length ? (
          proposals.map((proposal) => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              siteId={site.id}
              canManage={canManage}
              canApproveHighRisk={canApproveHighRisk}
            />
          ))
        ) : (
          <Panel>
            <div className="rounded-card border-line bg-paper border p-6">
              <p className="text-body">
                Henüz öneri yok. İstekten form taslağı üretin veya bir öneriden
                taslak oluşturun.
              </p>
            </div>
          </Panel>
        )}
      </section>
    </div>
  );
}

function PromptForm({ siteId }: { siteId: string }) {
  return (
    <Panel>
      <form
        action={generatePromptDraft}
        aria-labelledby="prompt-heading"
        className="rounded-card border-line bg-paper space-y-4 border p-6"
      >
        <h2 id="prompt-heading" className="display-sm">
          İstekten form taslağı üret
        </h2>
        <p className="text-caption">
          AI; form taslağı, nitelendirme ölçütleri ve sonuç şablonu döndürür.
          Geçersiz çıktı atılır; hiçbir şey yayınlanmaz.
        </p>
        <input type="hidden" name="siteId" value={siteId} />
        <label className="block text-sm font-semibold">
          Form hangi bilgileri toplamalı?
          <textarea
            name="prompt"
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            className={input}
          />
        </label>
        <label className="block text-sm font-semibold">
          Yeni form adı
          <input
            name="schemaName"
            required
            minLength={2}
            maxLength={120}
            className={input}
          />
        </label>
        <button type="submit" className={primary}>
          Taslak oluştur
        </button>
      </form>
    </Panel>
  );
}

function EvidenceLine({ evidence }: { evidence: Bottleneck["evidence"] }) {
  return (
    <p className="text-caption tabular-nums">
      Kanıt:{" "}
      {metricLabels[evidence.metric] ?? evidence.metric.replaceAll("_", " ")}{" "}
      {percent(evidence.value)} ({evidence.denominator} olayın{" "}
      {evidence.numerator} tanesi), örneklem {evidence.sampleSize}, aralık{" "}
      {evidence.window}
    </p>
  );
}

function BottleneckItem({
  item,
  siteId,
  schemaId,
  canManage,
}: {
  item: Bottleneck;
  siteId: string;
  schemaId: string;
  canManage: boolean;
}) {
  return (
    <li className="border-line rounded-lg border bg-white p-4">
      <p className="text-sm font-semibold">
        {item.kind === "funnel"
          ? `Huni adımı ${item.stage}`
          : `${item.label} (${item.fieldKey})`}
        {item.kind === "insufficient_sample" ? " – düşük örneklem" : ""}
      </p>
      <p className="text-sm">{item.summary}</p>
      <EvidenceLine evidence={item.evidence} />
      {canManage && item.kind === "question" && item.proposedDefinition ? (
        <form action={createSuggestionDraft} className="mt-3">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="schemaId" value={schemaId} />
          <input type="hidden" name="fieldKey" value={item.fieldKey} />
          <button type="submit" className={button}>
            {item.fieldKey} için taslak oluştur
          </button>
        </form>
      ) : null}
    </li>
  );
}

function ProposalCard({
  proposal,
  siteId,
  canManage,
  canApproveHighRisk,
}: {
  proposal: ImprovementProposal;
  siteId: string;
  canManage: boolean;
  canApproveHighRisk: boolean;
}) {
  const headingId = `proposal-${proposal.id}`;
  const captionId = `${headingId}-caption`;
  const drafted = `${proposal.createdAt.slice(0, 19).replace("T", " ")} UTC`;
  // Unique landmark names: titles repeat across drafts of the same form.
  const label = `${proposal.title} (${proposal.schemaName}, ${drafted})`;
  const highRisk = proposal.riskFlags.some((flag) => flag.severity === "high");
  return (
    <Panel>
      <section
        aria-labelledby={`${headingId} ${captionId}`}
        className="rounded-card border-line bg-paper space-y-5 border p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p id={captionId} className="text-caption">
              {proposal.origin === "prompt_to_form"
                ? "İstekten forma"
                : "Analiz önerisi"}{" "}
              · {proposal.schemaName} · {proposal.generator.provider} tarafından
              oluşturuldu
              {proposal.generator.simulated ? " (simülasyon)" : ""} · {drafted}
            </p>
            <h3 id={headingId} className="display-sm mt-1">
              {proposal.title}
            </h3>
            {proposal.promptText ? (
              <p className="text-body mt-1">“{proposal.promptText}”</p>
            ) : null}
          </div>
          <p className="border-line rounded-full border px-3 py-1 text-sm font-semibold">
            {statusLabel[proposal.status]}
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold">Risk işaretleri</h4>
          {proposal.riskFlags.length ? (
            <ul className="mt-2 space-y-2">
              {proposal.riskFlags.map((flag) => (
                <li
                  key={flag.code}
                  className={`rounded-lg border p-3 text-sm ${severityClass[flag.severity]}`}
                >
                  <strong>
                    {severityLabels[flag.severity]} ·{" "}
                    {riskLabels[flag.code] ?? flag.code}
                  </strong>
                  : {flag.message}
                  {flag.fieldIds?.length
                    ? ` (${flag.fieldIds.join(", ")})`
                    : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Risk işareti yok.</p>
          )}
        </div>

        <div>
          <h4 className="text-sm font-semibold">
            Kalite {proposal.quality.score}/100 –{" "}
            {proposal.quality.passed ? "geçti" : "başarısız"}
          </h4>
          <ul className="mt-2 space-y-1 text-sm">
            {proposal.quality.checks.map((check) => (
              <li key={check.id}>
                {check.status === "pass"
                  ? "Geçti"
                  : check.status === "warn"
                    ? "Uyarı"
                    : "Başarısız"}
                : {check.message}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="overflow-x-auto"
          role="region"
          aria-label={`${label} farkı`}
          tabIndex={0}
        >
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="text-left text-sm font-semibold">
              Yayındaki sürüme göre fark
            </caption>
            <thead>
              <tr className="border-line border-b">
                <th scope="col" className="py-2 pr-3">
                  Değişiklik
                </th>
                <th scope="col" className="py-2 pr-3">
                  Yol
                </th>
                <th scope="col" className="py-2 pr-3">
                  Önce
                </th>
                <th scope="col" className="py-2">
                  Sonra
                </th>
              </tr>
            </thead>
            <tbody>
              {proposal.diff.map((entry, index) => (
                <tr
                  key={`${entry.path}-${index}`}
                  className="border-line border-b"
                >
                  <td className="py-2 pr-3">
                    {diffLabels[entry.kind] ?? entry.kind}
                  </td>
                  <td className="py-2 pr-3">
                    <code>{entry.path}</code>
                  </td>
                  <td className="py-2 pr-3 break-all">{entry.before ?? "–"}</td>
                  <td className="py-2 break-all">{entry.after ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {proposal.rubric || proposal.resultTemplate ? (
          <details>
            <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              Taslak ölçütleri ve sonuç şablonu
            </summary>
            {proposal.rubric ? (
              <ul className="mt-2 text-sm">
                {proposal.rubric.criteria.map((criterion) => (
                  <li key={criterion.key}>
                    {criterionLabels[criterion.key] ?? criterion.key}: ağırlık{" "}
                    {criterion.weight}, okunan alanlar{" "}
                    {criterion.fields.join(", ") || "yok"}
                  </li>
                ))}
                <li>
                  Nitelikli eşiği {proposal.rubric.thresholds.qualified}, umut
                  verici eşiği {proposal.rubric.thresholds.promising}
                </li>
              </ul>
            ) : null}
            {proposal.resultTemplate ? (
              <p className="mt-2 text-sm">
                “{proposal.resultTemplate.title}” sonucu (
                {verticalLabels[proposal.resultTemplate.vertical] ??
                  proposal.resultTemplate.vertical}
                ) şu girdileri kullanır:{" "}
                {proposal.resultTemplate.inputs
                  .map((item) => item.key)
                  .join(", ")}
                . Bunlar inceleme için taslak olarak kalır; yayınlama formu
                uygular.
              </p>
            ) : null}
          </details>
        ) : null}

        {proposal.evidence.length ? (
          <div>
            <h4 className="text-sm font-semibold">Kanıt</h4>
            {proposal.evidence.map((item, index) => (
              <EvidenceLine key={index} evidence={item} />
            ))}
          </div>
        ) : null}

        {proposal.decisionNote ? (
          <p className="text-sm">İnceleme notu: {proposal.decisionNote}</p>
        ) : null}

        {canManage && proposal.status === "draft" ? (
          highRisk && !canApproveHighRisk ? (
            <p role="note" className="text-sm">
              Yüksek riskli değişiklik: çalışma alanı sahibi veya yöneticisi
              yayınlamalıdır.
            </p>
          ) : !proposal.quality.passed ? (
            <p role="note" className="text-sm">
              Kalite değerlendirmesinden geçemediği için yayınlanamaz.
            </p>
          ) : (
            <form
              action={publishProposal}
              aria-label={`${label} yayınla`}
              className="border-line space-y-3 rounded-lg border bg-white p-4"
            >
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="proposalId" value={proposal.id} />
              {proposal.riskFlags.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    Her riski onaylayın
                  </legend>
                  {proposal.riskFlags.map((flag) => (
                    <label
                      key={flag.code}
                      className="flex min-h-11 items-center gap-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="acknowledge"
                        value={flag.code}
                        required
                        className="focus-ring h-5 w-5"
                      />
                      {riskLabels[flag.code] ?? flag.code.replaceAll("_", " ")}{" "}
                      riskini inceledim
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="block text-sm font-semibold">
                İnceleme notu
                <input
                  name="note"
                  required
                  minLength={5}
                  maxLength={500}
                  className={input}
                />
              </label>
              <button type="submit" className={primary}>
                Onayla ve yayınla
              </button>
            </form>
          )
        ) : null}
        {canManage && proposal.status === "draft" ? (
          <form action={rejectProposal}>
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="proposalId" value={proposal.id} />
            <button type="submit" className={button}>
              Taslağı reddet
            </button>
          </form>
        ) : null}
        {canManage &&
        proposal.status === "published" &&
        proposal.previousPublishedVersionId ? (
          <form
            action={rollbackProposal}
            aria-label={`${label} geri al`}
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="proposalId" value={proposal.id} />
            <label className="block grow text-sm font-semibold">
              Geri alma nedeni
              <input
                name="note"
                required
                minLength={5}
                maxLength={500}
                className={input}
              />
            </label>
            <button type="submit" className={button}>
              Geri al
            </button>
          </form>
        ) : null}
      </section>
    </Panel>
  );
}
