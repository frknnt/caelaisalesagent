import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ConversionRenderer } from "@/components/conversion/ConversionRenderer";
import {
  isConversionSurface,
  parseConversionTheme,
} from "@/lib/conversion-renderer/contract";
import { getPublishedConversion } from "@/lib/conversion-renderer/repository";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Secure form | Cael",
  robots: { index: false, follow: false },
};

export default async function PublicConversionPage({
  params,
  searchParams,
}: {
  params: Promise<{ schemaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { schemaId } = await params;
  const query = await searchParams;
  const requestedSurface = Array.isArray(query.surface)
    ? query.surface[0]
    : query.surface;
  const surface = isConversionSurface(requestedSurface)
    ? requestedSurface
    : "standalone";
  const search = new URLSearchParams();
  for (const key of ["accent", "surface", "ink", "muted", "radius"])
    if (typeof query[key] === "string") search.set(key, query[key]);
  const conversion = await getPublishedConversion(schemaId);
  if (!conversion) notFound();
  const embedded = query.embed === "1" || surface !== "standalone";
  return (
    <div
      data-conversion-public=""
      className={
        embedded
          ? "min-h-dvh bg-transparent p-2 sm:p-3"
          : "grid min-h-dvh place-items-center bg-mist p-4 sm:p-8"
      }
    >
      <ConversionRenderer
        schemaId={conversion.schemaId}
        versionId={conversion.versionId}
        definition={conversion.definition}
        surface={surface}
        theme={parseConversionTheme(search)}
        {...(typeof query.result === "string"
          ? { resultTemplateKey: query.result }
          : {})}
      />
    </div>
  );
}
