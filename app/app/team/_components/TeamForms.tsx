"use client";

import { useActionState, useState } from "react";

import type { OrganizationRole } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { roleHints, roleLabels } from "@/lib/workspace/team";

import {
  changeRoleAction,
  inviteAction,
  removeMemberAction,
  revokeInvitationAction,
  type TeamState,
} from "../actions";

const idle: TeamState = { status: "idle", message: "" };

const button =
  "focus-ring inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium disabled:opacity-60";
const field =
  "focus-ring border-line min-h-11 w-full rounded-xl border bg-white px-3 text-sm";

function Status({ state }: { state: TeamState }) {
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={cn(
        "text-sm",
        state.status === "error" ? "text-red-700" : "text-body",
      )}
    >
      {state.message}
    </p>
  );
}

export function InviteForm({ roles }: { roles: OrganizationRole[] }) {
  const [state, action, pending] = useActionState(inviteAction, idle);
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <div>
          <label htmlFor="invite-email" className="block text-sm font-medium">
            E-posta
          </label>
          <input
            id="invite-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            className={cn(field, "mt-1.5")}
          />
        </div>
        <div>
          <label htmlFor="invite-role" className="block text-sm font-medium">
            Rol
          </label>
          <select
            id="invite-role"
            name="role"
            defaultValue={roles.at(-1)}
            className={cn(field, "mt-1.5")}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ul className="text-body grid gap-1 text-sm sm:grid-cols-2">
        {roles.map((role) => (
          <li key={role}>
            <span className="text-ink font-medium">{roleLabels[role]}:</span>{" "}
            {roleHints[role]}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={cn(button, "bg-night text-white")}
        >
          {pending ? "Gönderiliyor…" : "Davet gönder"}
        </button>
        <Status state={state} />
      </div>
      {state.link ? (
        <div className="bg-mist flex flex-wrap items-center gap-3 rounded-2xl p-3">
          <code className="min-w-0 flex-1 text-[0.8125rem] break-all">
            {state.link}
          </code>
          <button
            type="button"
            className={cn(button, "border-line border bg-white")}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(state.link ?? "");
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Kopyalandı" : "Bağlantıyı kopyala"}
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function RevokeInvitation({ id, email }: { id: string; email: string }) {
  const [state, action, pending] = useActionState(revokeInvitationAction, idle);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="invitationId" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`${email} davetini geri al`}
        className={cn(button, "border-line hover:border-edge border")}
      >
        Geri al
      </button>
      <Status state={state} />
    </form>
  );
}

export function MemberControls({
  userId,
  name,
  role,
  roles,
}: {
  userId: string;
  name: string;
  role: OrganizationRole;
  roles: OrganizationRole[];
}) {
  const [roleState, roleAction, rolePending] = useActionState(
    changeRoleAction,
    idle,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeMemberAction,
    idle,
  );
  return (
    <div className="flex flex-wrap items-start gap-3">
      <form action={roleAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="userId" value={userId} />
        <label className="sr-only" htmlFor={`role-${userId}`}>
          {name} rolü
        </label>
        <select
          id={`role-${userId}`}
          name="role"
          defaultValue={role}
          className={cn(field, "w-40")}
        >
          {roles.map((item) => (
            <option key={item} value={item}>
              {roleLabels[item]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={rolePending}
          className={cn(button, "border-line hover:border-edge border")}
        >
          Rolü kaydet
        </button>
        <Status state={roleState} />
      </form>
      <details className="group/remove">
        <summary
          className={cn(
            button,
            "list-none border border-red-200 text-red-700 hover:border-red-400 [&::-webkit-details-marker]:hidden",
          )}
        >
          Çıkar
        </summary>
        <form
          action={removeAction}
          className="border-line mt-2 space-y-3 rounded-2xl border p-3"
        >
          <input type="hidden" name="userId" value={userId} />
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="confirm"
              required
              className="mt-1 size-4"
            />
            {name} bu çalışma alanına erişimini kaybeder.
          </label>
          <button
            type="submit"
            disabled={removePending}
            className={cn(button, "bg-red-700 text-white")}
          >
            Ekipten çıkar
          </button>
          <Status state={removeState} />
        </form>
      </details>
    </div>
  );
}
