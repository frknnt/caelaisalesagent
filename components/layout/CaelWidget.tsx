import Script from "next/script";

/**
 * Cael's own widget on the marketing site, loaded exactly the way a customer
 * loads it. Without a key nothing is rendered; with one, the loader still shows
 * nothing unless the server allows that key on the current origin.
 */
export function CaelWidget() {
  const key = process.env.CAEL_WIDGET_SITE_KEY ?? "";
  if (!/^cael_pk_[0-9a-f]{32}$/.test(key)) return null;
  // The loader takes the app origin from its own URL, so it must come from
  // APP_BASE_URL even when the page is served under another local host name.
  let appOrigin: string;
  try {
    appOrigin = new URL(process.env.APP_BASE_URL ?? "").origin;
  } catch {
    return null;
  }
  return (
    <Script
      id="cael-widget-loader"
      src={`${appOrigin}/widget/v1/loader.js`}
      data-site-key={key}
      strategy="lazyOnload"
    />
  );
}
