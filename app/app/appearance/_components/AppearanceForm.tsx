"use client";

import {
  CalendarDays,
  Check,
  CircleHelp,
  Laptop,
  MessageSquare,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { cn } from "@/lib/cn";
import {
  accentPresets,
  isAccent,
  type WidgetPosition,
} from "@/lib/workspace/assistant-setup";
import type { WidgetAppearanceInput } from "@/lib/workspace/widget-appearance";
import {
  LAUNCHER_LABEL_LENGTH,
  OFFSET_MAX,
  STARTER_LENGTH,
  SUBTITLE_LENGTH,
} from "@/widget/appearance";

import {
  WidgetPreview,
  contrastText,
} from "../../setup/_components/WidgetPreview";
import { primaryButtonClass } from "../../setup/_components/WizardFrame";
import { saveAppearance, type AppearanceFormState } from "../actions";

const initial: AppearanceFormState = { error: null, savedAt: null };
const field =
  "border-line focus-ring mt-2 w-full rounded-xl border px-4 py-3 text-sm disabled:bg-mist";
const row = "grid gap-2 p-5 sm:grid-cols-[11rem_minmax(0,1fr)]";
const time = new Intl.DateTimeFormat("tr-TR", { timeStyle: "short" });
const starterIcons = [Laptop, CalendarDays, Phone];

export function AppearanceForm({
  siteId,
  agentName,
  welcome,
  initial: start,
  canEdit,
}: {
  siteId: string;
  agentName: string;
  welcome: string;
  initial: WidgetAppearanceInput;
  canEdit: boolean;
}) {
  const [accent, setAccent] = useState(start.accent);
  const [position, setPosition] = useState<WidgetPosition>(start.position);
  const [subtitle, setSubtitle] = useState(start.subtitle);
  const [starters, setStarters] = useState(() => {
    const saved = start.starters.slice(0, 3);
    return saved.length ? saved : [""];
  });
  const [label, setLabel] = useState(start.launcherLabel);
  const [offsetX, setOffsetX] = useState(String(start.offsetX));
  const [offsetY, setOffsetY] = useState(String(start.offsetY));
  const [state, action, pending] = useActionState(saveAppearance, initial);
  const ink = contrastText(accent);
  const side = position === "bottom-left" ? "Soldan" : "Sağdan";
  const pixels = (value: string) => 16 + (Number(value) || 0);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <form action={action} aria-busy={pending}>
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="accent" value={accent} />
        <fieldset
          disabled={!canEdit || pending}
          className="border-line divide-line divide-y rounded-[1.25rem] border"
        >
          <legend className="sr-only">Widget görünümü</legend>

          <div className="p-4 sm:p-5">
            <fieldset className="border-line rounded-[1.25rem] border p-4 sm:p-5">
              <legend className="px-2 text-sm font-semibold">
                Karşılama ve öneriler
              </legend>

              <div>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="welcome-preview"
                    className="text-sm font-semibold"
                  >
                    Hoş geldiniz mesajı
                  </label>
                  <span
                    title="Bu mesaj, Rol ve davranış ayarlarındaki aktif taslaktan gelir."
                    className="text-body"
                  >
                    <CircleHelp aria-hidden="true" className="size-4" />
                    <span className="sr-only">
                      Bu mesaj Rol ve davranış ayarlarından düzenlenir.
                    </span>
                  </span>
                </div>
                <textarea
                  id="welcome-preview"
                  value={welcome}
                  readOnly
                  rows={3}
                  aria-describedby="welcome-preview-help"
                  className={`${field} resize-y bg-mist/60 whitespace-pre-wrap`}
                />
                <p
                  id="welcome-preview-help"
                  className="text-body mt-1.5 text-xs"
                >
                  Burada önizlenir. Metni değiştirmek için{" "}
                  <Link
                    href="/app/agent#configuration-title"
                    className="text-ink font-semibold underline underline-offset-4"
                  >
                    Rol ve davranış
                  </Link>{" "}
                  ayarlarını kullanın.
                </p>
              </div>

              <div className="border-line mt-6 border-t pt-5">
                <div className="flex items-center gap-2">
                  <p id="starters-title" className="text-sm font-semibold">
                    Önerilen sorular ve konuşma başlatıcılar
                  </p>
                  <span
                    title="Bu seçenekler ziyaretçinin sohbete hızlı başlamasını sağlar."
                    className="text-body"
                  >
                    <CircleHelp aria-hidden="true" className="size-4" />
                    <span className="sr-only">
                      Bu seçenekler ziyaretçinin sohbete hızlı başlamasını
                      sağlar.
                    </span>
                  </span>
                </div>
                <p className="text-body mt-1 text-xs">
                  Bu sürümde düğme etiketi ile gönderilen mesaj birlikte
                  güncellenir.
                </p>

                <div
                  role="group"
                  aria-labelledby="starters-title"
                  className="mt-4 space-y-3"
                >
                  <div
                    aria-hidden="true"
                    className="text-body hidden grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2 px-1 text-xs font-medium lg:grid"
                  >
                    <span>Simge</span>
                    <span>Düğme etiketi</span>
                    <span>Tıklanınca gönderilen mesaj</span>
                    <span />
                  </div>
                  {starters.map((starter, index) => {
                    const Icon = starterIcons[index] ?? MessageSquare;
                    const update = (value: string) =>
                      setStarters((items) =>
                        items.map((item, at) => (at === index ? value : item)),
                      );
                    return (
                      <div
                        key={index}
                        className="border-line grid gap-3 rounded-2xl border p-3 lg:grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] lg:items-center lg:border-0 lg:p-0"
                      >
                        <div className="bg-mist text-cael-ink grid size-11 place-items-center rounded-full">
                          <Icon aria-hidden="true" className="size-5" />
                          <span className="sr-only">Öneri simgesi</span>
                        </div>
                        <label className="grid gap-1 text-xs font-medium lg:block">
                          <span className="lg:sr-only">Düğme etiketi</span>
                          <input
                            name={`starter${index + 1}`}
                            aria-label={`Başlatıcı ${index + 1} düğme etiketi`}
                            maxLength={STARTER_LENGTH}
                            value={starter}
                            onChange={(event) => update(event.target.value)}
                            className="border-line focus-ring w-full rounded-xl border px-3 py-2.5 text-sm disabled:bg-mist"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-medium lg:block">
                          <span className="lg:sr-only">
                            Tıklanınca gönderilen mesaj
                          </span>
                          <input
                            aria-label={`Başlatıcı ${index + 1} gönderilen mesaj`}
                            maxLength={STARTER_LENGTH}
                            value={starter}
                            onChange={(event) => update(event.target.value)}
                            className="border-line focus-ring w-full rounded-xl border px-3 py-2.5 text-sm disabled:bg-mist"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setStarters((items) =>
                              items.length === 1
                                ? [""]
                                : items.filter((_, at) => at !== index),
                            )
                          }
                          aria-label={`Önerilen soru ${index + 1}'i sil`}
                          className="text-body hover:bg-rose-soft hover:text-rose-ink focus-ring grid size-11 place-items-center rounded-full transition-colors"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={starters.length >= 3}
                  onClick={() => setStarters((items) => [...items, ""])}
                  className="border-line hover:border-edge focus-ring mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Önerilen soru ekle
                </button>
              </div>
            </fieldset>
          </div>

          <div role="group" aria-labelledby="accent-title" className={row}>
            <p id="accent-title" className="pt-3 text-sm font-semibold">
              Ana renk
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {accentPresets.map((color) => (
                <label
                  key={color}
                  className="focus-within:ring-ink relative grid size-12 cursor-pointer place-items-center rounded-full focus-within:ring-2 focus-within:ring-offset-2"
                  style={{ background: color }}
                >
                  <input
                    type="radio"
                    name="accentPreset"
                    value={color}
                    checked={accent === color}
                    onChange={() => setAccent(color)}
                    aria-label={`Renk ${color}`}
                    className="sr-only"
                  />
                  {accent === color ? (
                    <Check
                      aria-hidden="true"
                      className="size-5"
                      style={{ color: contrastText(color) }}
                    />
                  ) : null}
                </label>
              ))}
              <label className="border-line flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold">
                Özel
                <input
                  type="color"
                  value={accent}
                  onChange={(event) => {
                    const value = event.target.value.toLowerCase();
                    if (isAccent(value)) setAccent(value);
                  }}
                  aria-label="Özel renk seç"
                  className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          <div className={row}>
            <label htmlFor="subtitle" className="pt-3 text-sm font-semibold">
              Alt başlık
            </label>
            <div>
              <input
                id="subtitle"
                name="subtitle"
                maxLength={SUBTITLE_LENGTH}
                value={subtitle}
                onChange={(event) => setSubtitle(event.target.value)}
                aria-describedby="subtitle-help"
                placeholder="Örneğin: Genelde birkaç saniyede yanıt verir"
                className={field}
              />
              <p id="subtitle-help" className="text-body mt-1.5 text-xs">
                Widget başlığının altında görünür. Boş bırakabilirsiniz.
              </p>
            </div>
          </div>

          <div className={row}>
            <label
              htmlFor="launcherLabel"
              className="pt-3 text-sm font-semibold"
            >
              Sohbet düğmesi yazısı
            </label>
            <div>
              <input
                id="launcherLabel"
                name="launcherLabel"
                maxLength={LAUNCHER_LABEL_LENGTH}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                aria-describedby="label-help"
                placeholder="Örneğin: Sorunuz mu var?"
                className={field}
              />
              <p id="label-help" className="text-body mt-1.5 text-xs">
                Boş bırakırsanız yalnız yuvarlak sohbet simgesi görünür.
              </p>
            </div>
          </div>

          <div role="group" aria-labelledby="position-title" className={row}>
            <p id="position-title" className="pt-3 text-sm font-semibold">
              Konum
            </p>
            <div className="sm:col-start-2">
              <div className="grid max-w-md grid-cols-2 gap-3">
                {(
                  [
                    ["bottom-left", "Sol alt"],
                    ["bottom-right", "Sağ alt"],
                  ] as const
                ).map(([value, text]) => (
                  <label
                    key={value}
                    className={cn(
                      "focus-within:ring-ink flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 text-sm font-semibold focus-within:ring-2",
                      position === value ? "border-ink" : "border-line",
                    )}
                  >
                    <input
                      type="radio"
                      name="position"
                      value={value}
                      checked={position === value}
                      onChange={() => setPosition(value)}
                      className="accent-ink size-4"
                    />
                    {text}
                  </label>
                ))}
              </div>
              <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
                <label className="text-sm font-semibold">
                  Yandan ek boşluk (px)
                  <input
                    name="offsetX"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={OFFSET_MAX}
                    step={1}
                    value={offsetX}
                    onChange={(event) => setOffsetX(event.target.value)}
                    className={field}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Alttan ek boşluk (px)
                  <input
                    name="offsetY"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={OFFSET_MAX}
                    step={1}
                    value={offsetY}
                    onChange={(event) => setOffsetY(event.target.value)}
                    className={field}
                  />
                </label>
              </div>
              <p className="text-body mt-1.5 text-xs">
                Sayfanızdaki başka bir düğmenin üstüne gelmesin diye kullanılır.
                Telefonda sohbet açıkken tam ekran görünür.
              </p>
            </div>
          </div>

          <div className="p-5">
            <p className="text-body text-xs">
              <span className="bg-mist text-ink rounded-full px-2 py-px font-semibold">
                Planlanan
              </span>{" "}
              Otomatik açılma ve karşılama balonu.
            </p>
          </div>
        </fieldset>

        {canEdit ? (
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={pending}
              className={primaryButtonClass}
            >
              {pending ? "Kaydediliyor…" : "Görünümü kaydet"}
            </button>
            {state.error ? (
              <p role="alert" className="text-rose-ink text-sm font-semibold">
                {state.error}
              </p>
            ) : state.savedAt ? (
              <p role="status" className="text-sm font-semibold">
                {time.format(new Date(state.savedAt))} itibarıyla kaydedildi.
                Widget yeni görünümü bir sonraki sayfa açılışında kullanır.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-body mt-5 text-sm">
            Görünümü yalnız sahip, yönetici veya editör değiştirebilir.
          </p>
        )}
      </form>

      <div className="space-y-4">
        <WidgetPreview
          name={agentName}
          subtitle={subtitle.trim()}
          welcome={welcome}
          starters={starters.map((item) => item.trim()).filter(Boolean)}
          accent={accent}
          compact
        />
        <div
          className={cn(
            "flex",
            position === "bottom-left" ? "justify-start" : "justify-end",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex h-14 items-center gap-2 border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_6px_18px_rgba(0,0,0,0.22)]",
              label.trim()
                ? "max-w-full rounded-full pr-5 pl-4 text-base font-semibold"
                : "w-14 justify-center rounded-full",
            )}
            style={{ background: accent, color: ink }}
          >
            <MessageSquare className="size-6 shrink-0" />
            {label.trim() ? (
              <span className="truncate">{label.trim()}</span>
            ) : null}
          </span>
        </div>
        <p className="text-body text-xs">
          Sohbet düğmesi: {side.toLowerCase()} {pixels(offsetX)} px, alttan{" "}
          {pixels(offsetY)} px.
        </p>
      </div>
    </div>
  );
}
