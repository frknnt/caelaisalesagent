"use client";

import { useState } from "react";
import {
  BrainCircuit,
  FileText,
  Sparkles,
  UserRoundSearch,
} from "lucide-react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { settingsCard } from "../../_components/SettingsPageHeader";
import { saveConversationMemorySettings } from "../actions";

const options = [
  {
    name: "summaries",
    title: "Konuşma özetleri",
    description:
      "Uzun konuşmaların eski bölümlerini kısa bir bağlama dönüştürür. Özetler ziyaretçi verisi olarak işaretlenir; doğrulanmış işletme bilgisi sayılmaz.",
    icon: FileText,
  },
  {
    name: "profileMemory",
    title: "Müşteri profili hafızası",
    description:
      "İzin veren ziyaretçilerin ihtiyaç, ilgi alanı ve hizmet tercihlerini müşteri bağlamından kullanır. İletişim bilgileri hafıza metnine eklenmez.",
    icon: UserRoundSearch,
  },
  {
    name: "crossConversation",
    title: "Konuşmalar arası kişiselleştirme",
    description:
      "Yeni bir sohbette önceki konuşmaların tarihli özetlerini ve güvenli profil alanlarını dikkate alır. Müşteri profili hafızası kapatılırsa bu seçenek de kapanır.",
    icon: Sparkles,
  },
] as const;

export function MemorySettingsForm({
  siteId,
  initial,
  canEdit,
}: {
  siteId: string;
  initial: {
    summaries: boolean;
    profileMemory: boolean;
    crossConversation: boolean;
  };
  canEdit: boolean;
}) {
  const [profileMemory, setProfileMemory] = useState(initial.profileMemory);
  const [crossConversation, setCrossConversation] = useState(
    initial.profileMemory && initial.crossConversation,
  );

  return (
    <form
      action={saveConversationMemorySettings}
      className={`${settingsCard} overflow-hidden`}
    >
      <input type="hidden" name="siteId" value={siteId} />
      <fieldset
        disabled={!canEdit}
        className="divide-line divide-y disabled:opacity-65"
      >
        <legend className="sr-only">Özet ve hafıza ayarları</legend>
        <div className="bg-cael-soft/45 flex items-start gap-4 p-5 sm:p-6">
          <span className="bg-cael-soft text-cael-ink grid size-11 shrink-0 place-items-center rounded-xl">
            <BrainCircuit aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold">Hafıza ve açık rıza</h2>
            <p className="text-body mt-1 max-w-3xl text-sm leading-6">
              Özet, açık konuşmanın bağlamını korur. Geçmiş sohbetlerin yeni bir
              konuşmada kullanılması ise yalnız “Bu cihazda konuşmamı hatırla”
              iznini veren ziyaretçilerde çalışır. İzin geri alındığında sonraki
              konuşmalarda kalıcı hafıza kullanılmaz.
            </p>
          </div>
        </div>

        {options.map((option) => {
          const Icon = option.icon;
          const checked =
            option.name === "profileMemory"
              ? profileMemory
              : option.name === "crossConversation"
                ? crossConversation
                : initial.summaries;
          const disabled =
            option.name === "crossConversation" && !profileMemory;
          return (
            <div
              key={option.name}
              className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6"
            >
              <div className="flex min-w-0 gap-4">
                <span className="border-line text-cael-ink grid size-11 shrink-0 place-items-center rounded-xl border bg-paper">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <label htmlFor={option.name} className="font-semibold">
                    {option.title}
                  </label>
                  <p className="text-body mt-1 max-w-3xl text-sm leading-6">
                    {option.description}
                  </p>
                </div>
              </div>
              <input
                id={option.name}
                name={option.name}
                type="checkbox"
                defaultChecked={
                  option.name === "summaries" ? initial.summaries : undefined
                }
                checked={option.name === "summaries" ? undefined : checked}
                disabled={disabled}
                onChange={
                  option.name === "profileMemory"
                    ? (event) => {
                        setProfileMemory(event.target.checked);
                        if (!event.target.checked) setCrossConversation(false);
                      }
                    : option.name === "crossConversation"
                      ? (event) => setCrossConversation(event.target.checked)
                      : undefined
                }
                className="accent-ink size-5 sm:mr-2"
              />
            </div>
          );
        })}

        {canEdit ? (
          <div className="flex justify-end p-5 sm:p-6">
            <SubmitButton
              label="Hafıza ayarlarını kaydet"
              pendingLabel="Kaydediliyor…"
              className="rounded-full sm:min-w-0"
            />
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}
