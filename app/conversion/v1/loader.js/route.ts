const script = String.raw`(() => {
  "use strict";
  const current = document.currentScript;
  if (!(current instanceof HTMLScriptElement)) return;
  const schemaId = current.dataset.schemaId || "";
  const surface = current.dataset.surface === "modal" ? "modal" : "inline";
  if (!/^[0-9a-f-]{36}$/i.test(schemaId)) return;
  const origin = new URL(current.src).origin;
  const query = new URLSearchParams({ surface, embed: "1" });
  for (const token of ["accent", "surface", "ink", "muted", "radius"])
    if (current.dataset[token]) query.set(token, current.dataset[token]);
  const src = origin + "/forms/" + encodeURIComponent(schemaId) + "?" + query;
  const frame = document.createElement("iframe");
  frame.src = src;
  frame.title = current.dataset.title || "Secure form";
  frame.loading = "lazy";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.style.cssText = "width:100%;height:680px;max-height:85vh;border:0;border-radius:20px;background:transparent";
  const appendToPage = (node) => {
    const append = () => document.body.append(node);
    if (document.body) append();
    else document.addEventListener("DOMContentLoaded", append, { once: true });
  };

  if (surface === "inline") {
    const host = document.createElement("div");
    host.dataset.caelConversion = schemaId;
    host.style.cssText = "width:100%;max-width:720px;margin-inline:auto;contain:layout style";
    host.append(frame);
    appendToPage(host);
    return;
  }

  const accent = /^#[0-9a-f]{6}$/i.test(current.dataset.accent || "") ? current.dataset.accent : "#6657e2";
  const rgb = [1, 3, 5].map((offset) => parseInt(accent.slice(offset, offset + 2), 16) / 255);
  const luminance = rgb.map((value) => value <= .04045 ? value / 12.92 : Math.pow((value + .055) / 1.055, 2.4)).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
  const triggerInk = luminance > .35 ? "#0b0c0f" : "#ffffff";
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.textContent = current.dataset.label || "Open form";
  trigger.style.cssText = "min-height:44px;padding:10px 18px;border:0;border-radius:12px;background:" + accent + ";color:" + triggerInk + ";font:600 16px/1.4 system-ui;cursor:pointer";
  const overlay = document.createElement("div");
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", frame.title);
  overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:none;place-items:center;padding:16px;background:rgba(11,12,15,.68)";
  const panel = document.createElement("div");
  panel.style.cssText = "position:relative;width:min(720px,100%);max-height:92dvh;overflow:auto;border-radius:20px;background:#fff;box-shadow:0 24px 80px rgba(0,0,0,.3)";
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "Close form");
  close.textContent = "×";
  close.style.cssText = "position:absolute;z-index:2;right:8px;top:8px;width:44px;height:44px;border:0;border-radius:999px;background:#fff;color:#0b0c0f;font:28px/1 system-ui;cursor:pointer;box-shadow:0 2px 12px rgba(0,0,0,.18)";
  panel.append(close, frame);
  overlay.append(panel);
  appendToPage(overlay);
  appendToPage(trigger);
  let previous = null;
  const open = () => {
    previous = document.activeElement;
    overlay.hidden = false;
    overlay.style.display = "grid";
    document.documentElement.style.overflow = "hidden";
    close.focus();
  };
  const shut = () => {
    overlay.hidden = true;
    overlay.style.display = "none";
    document.documentElement.style.overflow = "";
    if (previous instanceof HTMLElement) previous.focus();
  };
  trigger.addEventListener("click", open);
  close.addEventListener("click", shut);
  overlay.addEventListener("click", (event) => { if (event.target === overlay) shut(); });
  overlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.preventDefault(); shut(); }
    if (event.key === "Tab") {
      const stops = [close, frame];
      const first = stops[0], last = stops[stops.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener("message", (event) => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (message && message.cael === 1 && message.type === "conversion-complete" && message.schemaId === schemaId) {
      window.dispatchEvent(new CustomEvent("cael:conversion-complete", { detail: message }));
      shut();
    }
  });
})();`;

export function GET() {
  return new Response(script, {
    headers: {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "Content-Type": "application/javascript; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
