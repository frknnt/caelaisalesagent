import { noticeFor } from "../notices";

export function NoticeBanner({ code }: { code: string | null }) {
  const notice = noticeFor(code);
  if (!notice) return null;
  return (
    <p
      role={notice.tone === "error" ? "alert" : "status"}
      className={`rounded-card border p-4 text-sm ${
        notice.tone === "error"
          ? "border-red-300 bg-red-50"
          : "border-emerald-300 bg-emerald-50"
      }`}
    >
      {notice.text}
    </p>
  );
}
