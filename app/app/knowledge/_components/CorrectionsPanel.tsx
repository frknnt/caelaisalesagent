import Link from "next/link";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { QA_ANSWER_MAX } from "@/lib/knowledge/panel";

import { correctAnswerAction, setKnowledgeSourceLifecycle } from "../actions";

export type CorrectionRow = {
  id: string;
  createdAt: string;
  conversationId: string | null;
  sourceId: string;
  question: string;
  status: string;
  publication: string;
};

/** The answer being corrected, from a chat log's "Yanıtı düzelt". */
export type CorrectionDraft = {
  messageId: string;
  question: string;
  answer: string;
};

const card = "border-line bg-paper rounded-[1.25rem] border p-5";
const date = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const statusLabels: Record<string, string> = {
  pending: "Eğitim bekliyor",
  processing: "Eğitiliyor",
  ready: "Eğitim tamamlandı",
  failed: "Eğitim başarısız",
};
const publicationLabels: Record<string, string> = {
  draft: "Taslak",
  approved: "Yayında",
  disabled: "Devre dışı",
};

export function CorrectionsPanel({
  siteId,
  rows,
  draft,
  canManage,
}: {
  siteId: string;
  rows: CorrectionRow[];
  draft: CorrectionDraft | null;
  canManage: boolean;
}) {
  return (
    <div className="space-y-5">
      {draft && canManage ? (
        <section className={card} aria-labelledby="correct-title">
          <h2 id="correct-title" className="text-lg font-semibold">
            Yanıtı düzelt
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-body text-xs font-semibold uppercase">
                Ziyaretçinin sorusu
              </dt>
              <dd className="mt-1 whitespace-pre-wrap">{draft.question}</dd>
            </div>
            <div>
              <dt className="text-body text-xs font-semibold uppercase">
                Asistanın yanıtı
              </dt>
              <dd className="bg-mist mt-1 rounded-lg px-3 py-2 whitespace-pre-wrap">
                {draft.answer}
              </dd>
            </div>
          </dl>
          <form action={correctAnswerAction} className="mt-4 grid gap-3">
            <input type="hidden" name="messageId" value={draft.messageId} />
            <input type="hidden" name="site" value={siteId} />
            <label className="grid gap-1 text-sm font-semibold">
              Doğru yanıt
              <textarea
                name="answer"
                required
                maxLength={QA_ANSWER_MAX}
                className="focus-ring border-line min-h-32 rounded-lg border bg-white px-3 py-2 font-normal"
              />
            </label>
            <p className="text-body text-sm">
              Düzeltme Soru-cevap olarak eğitilir ve siz onaylayınca yayına
              girer.
            </p>
            <div>
              <SubmitButton
                label="Düzeltmeyi kaydet"
                pendingLabel="Kaydediliyor…"
              />
            </div>
          </form>
        </section>
      ) : null}

      <section className={card} aria-labelledby="corrections-title">
        <h2 id="corrections-title" className="text-lg font-semibold">
          Düzeltmeler ({rows.length})
        </h2>
        {rows.length ? (
          <ul className="divide-line mt-3 divide-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{row.question}</p>
                  <p className="text-body mt-1 text-sm">
                    {date.format(new Date(row.createdAt))} ·{" "}
                    {statusLabels[row.status] ?? row.status} ·{" "}
                    {publicationLabels[row.publication] ?? row.publication}
                    {row.conversationId ? (
                      <>
                        {" · "}
                        <Link
                          href={`/app/conversations?site=${siteId}&c=${row.conversationId}`}
                          className="focus-ring underline underline-offset-4"
                        >
                          Sohbeti gör
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                {canManage &&
                row.status === "ready" &&
                row.publication !== "approved" ? (
                  <form action={setKnowledgeSourceLifecycle}>
                    <input type="hidden" name="tab" value="corrections" />
                    <input type="hidden" name="site" value={siteId} />
                    <input type="hidden" name="sourceId" value={row.sourceId} />
                    <input
                      type="hidden"
                      name="publicationStatus"
                      value="approved"
                    />
                    <SubmitButton label="Onayla" pendingLabel="Kaydediliyor…" />
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body mt-3">
            Henüz düzeltme yok. Sohbet kayıtlarında bir asistan yanıtının
            altındaki “Yanıtı düzelt” ile ekleyebilirsiniz.
          </p>
        )}
      </section>
    </div>
  );
}
