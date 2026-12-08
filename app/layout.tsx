import type { Metadata, Viewport } from "next";
import { DM_Sans, Geist_Mono, Inter_Tight } from "next/font/google";
import type { ReactNode } from "react";

import { CaelWidget } from "@/components/layout/CaelWidget";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { getSiteOrigin, siteConfig } from "@/lib/site/config";

import "./globals.css";

const interTight = Inter_Tight({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display-face",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono-face",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteOrigin()),
  title: {
    default: "Cael AI Sales Agent — Konuşmaları Satışa Dönüştürün",
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="tr"
      className={`${interTight.variable} ${dmSans.variable} ${geistMono.variable}`}
    >
      <body>
        <a
          href="#main"
          className="bg-ink text-paper sr-only z-50 rounded-full px-6 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
        >
          Ana içeriğe geç
        </a>
        <Header />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
        <CaelWidget />
      </body>
    </html>
  );
}
