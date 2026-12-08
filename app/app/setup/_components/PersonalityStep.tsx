"use client";

import { useActionState, useState } from "react";

import { savePersonality, type SetupFormState } from "../actions";
import { WidgetPreview } from "./WidgetPreview";
import { WizardFrame, primaryButtonClass } from "./WizardFrame";

const initial: SetupFormState = { error: null };
const field =
  "border-line focus-ring mt-2 w-full rounded-xl border px-4 py-3 text-sm";

export function PersonalityStep({
  siteId,
  accent,
  knowledgeNote,
  initialValues,
}: {
  siteId: string;
  accent: string;
  knowledgeNote: string;
  initialValues: {
    agentName: string;
    welcomeMessage: string;
    starters: string[];
    role: string;
  };
}) {
  const [name, setName] = useState(initialValues.agentName);
  const [welcome, setWelcome] = useState(initialValues.welcomeMessage);
  const [starters, setStarters] = useState(
    [0, 1, 2].map((index) => initialValues.starters[index] ?? ""),
  );
  const [state, action, pending] = useActionState(savePersonality, initial);

  return (
    <WizardFrame
      step="personality"
      progress={0.42}
      title="Temsilcinizle tanışın"
      subtitle="Her metni düzenleyebilirsiniz; kaydedene kadar hiçbir şey yayınlanmaz."
      footer={
        <>
          <span className="text-body text-sm">{knowledgeNote}</span>
          <button
            type="submit"
            form="personality-form"
            disabled={pending}
            className={primaryButtonClass}
          >
            {pending ? "Kaydediliyor…" : "Kaydet ve devam et"}
          </button>
        </>
      }
    >
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <form
          id="personality-form"
          action={action}
          aria-busy={pending}
          className="border-line divide-line divide-y rounded-[1.25rem] border"
        >
          <input type="hidden" name="siteId" value={siteId} />
          <div className="grid gap-2 p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <label htmlFor="agentName" className="pt-3 text-sm font-semibold">
              Ad
            </label>
            <input
              id="agentName"
              name="agentName"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={field}
            />
          </div>
          <div className="grid gap-2 p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <label
              htmlFor="welcomeMessage"
              className="pt-3 text-sm font-semibold"
            >
              Karşılama mesajı
            </label>
            <div>
              <textarea
                id="welcomeMessage"
                name="welcomeMessage"
                required
                minLength={10}
                maxLength={500}
                rows={3}
                value={welcome}
                onChange={(event) => setWelcome(event.target.value)}
                aria-describedby="welcome-help"
                className={field}
              />
              <p id="welcome-help" className="text-body mt-1.5 text-xs">
                Temsilci ilk mesajında yapay zeka olduğunu söyler.
              </p>
            </div>
          </div>
          <fieldset className="grid gap-2 p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <legend className="sr-only">Sohbet başlatıcılar</legend>
            <p aria-hidden="true" className="pt-3 text-sm font-semibold">
              Sohbet başlatıcılar
            </p>
            <div>
              {starters.map((starter, index) => (
                <input
                  key={index}
                  name="starter"
                  aria-label={`Başlatıcı ${index + 1}`}
                  maxLength={80}
                  value={starter}
                  onChange={(event) =>
                    setStarters((current) =>
                      current.map((item, position) =>
                        position === index ? event.target.value : item,
                      ),
                    )
                  }
                  className={`${field} first:mt-0`}
                />
              ))}
              <p className="text-body mt-1.5 text-xs">
                Yayın adımındaki denemede kullanılır.{" "}
                <span className="bg-mist rounded-full px-2 py-px font-semibold">
                  Planlanan
                </span>{" "}
                Canlı widget&apos;ta düğme olarak gösterimi.
              </p>
            </div>
          </fieldset>
          <div className="grid gap-2 p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <label htmlFor="role" className="pt-3 text-sm font-semibold">
              İşletme açıklaması
            </label>
            <div>
              <textarea
                id="role"
                name="role"
                maxLength={600}
                rows={4}
                defaultValue={initialValues.role}
                aria-describedby="role-help"
                className={field}
              />
              <p id="role-help" className="text-body mt-1.5 text-xs">
                Bilgi kaynağı olarak eklenir; Bilgi sayfasında onaylayınca
                temsilci kullanır.
              </p>
            </div>
          </div>
          {state.error ? (
            <p role="alert" className="text-rose-ink p-5 text-sm font-semibold">
              {state.error}
            </p>
          ) : null}
        </form>

        <div className="flex justify-center xl:justify-start">
          <WidgetPreview
            name={name}
            welcome={welcome}
            starters={starters.map((item) => item.trim()).filter(Boolean)}
            accent={accent}
          />
        </div>
      </div>
    </WizardFrame>
  );
}
