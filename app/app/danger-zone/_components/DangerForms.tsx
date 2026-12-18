"use client";

import { useActionState } from "react";

import { saveRetentionAction } from "@/app/app/privacy/actions";
import { cn } from "@/lib/cn";
import type { RetentionPolicy } from "@/lib/privacy/types";

import {
  deleteSiteAction,
  purgeConversationsAction,
  type PurgeState,
} from "../actions";

const button =
  "focus-ring inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium disabled:opacity-60";
const field =
  "focus-ring border-line min-h-11 rounded-xl border bg-white px-3 text-sm";

function Status({ status, message }: { status: string; message: string }) {
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={cn(
        "text-sm",
        status === "error" ? "text-red-700" : "text-body",
      )}
    >
      {message}
    </p>
  );
}

export function RetentionForm({
  policy,
  canEdit,
}: {
  policy: RetentionPolicy;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(saveRetentionAction, {
    status: "idle",
    message: "",
  });
  return (
    <form action={action} className="mt-4">
      <fieldset disabled={!canEdit} className="space-y-4">
        {Object.entries(policy).map(([key, value]) =>
          key === "conversation_days" ? null : (
            <input key={key} type="hidden" name={key} value={value} />
          ),
        )}
        <label className="block text-sm font-medium">
          Konuşma geçmişi saklama süresi (gün)
          <input
            name="conversation_days"
            type="number"
            min={30}
            max={3650}
            required
            defaultValue={policy.conversation_days}
            className={cn(field, "mt-1.5 block w-40")}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className={cn(button, "bg-night text-white")}
          >
            Kaydet
          </button>
          <Status status={state.status} message={state.message} />
        </div>
      </fieldset>
    </form>
  );
}

const idle: PurgeState = { status: "idle", message: "" };

export function PurgeForm({
  siteId,
  siteName,
}: {
  siteId: string;
  siteName: string;
}) {
  const [state, action, pending] = useActionState(
    purgeConversationsAction,
    idle,
  );
  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="siteId" value={siteId} />
      <label className="block text-sm font-medium">
        Onaylamak için site adını yazın:{" "}
        <span className="font-semibold">{siteName}</span>
        <input
          name="confirmation"
          required
          autoComplete="off"
          className={cn(field, "mt-1.5 block w-full max-w-sm")}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={cn(button, "bg-red-700 text-white")}
        >
          {pending ? "Siliniyor…" : "Konuşma geçmişini şimdi sil"}
        </button>
        <Status status={state.status} message={state.message} />
      </div>
    </form>
  );
}

export function DeleteSiteForm({
  siteId,
  siteName,
}: {
  siteId: string;
  siteName: string;
}) {
  const [state, action, pending] = useActionState(deleteSiteAction, idle);
  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="siteId" value={siteId} />
      <label className="block text-sm font-medium">
        Silmeyi onaylamak için site adını yazın:{" "}
        <span className="font-semibold">{siteName}</span>
        <input
          name="confirmation"
          required
          autoComplete="off"
          className={cn(field, "mt-1.5 block w-full max-w-sm")}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={cn(button, "bg-red-700 text-white")}
        >
          {pending ? "Siliniyor…" : "Temsilciyi kalıcı olarak sil"}
        </button>
        <Status status={state.status} message={state.message} />
      </div>
    </form>
  );
}
