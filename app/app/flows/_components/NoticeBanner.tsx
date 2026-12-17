import { noticeFor } from "../notices";

export function NoticeBanner({ code }: { code: string | null }) {
  const notice = noticeFor(code);
  if (!notice) return null;
  return (
    <p
      role={notice.tone === "error" ? "alert" : "status"}
      className={`rounded-xl border p-4 text-sm ${
        notice.tone === "error"
          ? "border-rose-ink bg-rose-soft text-rose-ink"
          : "border-mint bg-mint-soft text-mint-ink"
      }`}
    >
      {notice.text}
    </p>
  );
}
