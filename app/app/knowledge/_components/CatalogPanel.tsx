import Link from "next/link";

import type { CatalogProduct } from "@/lib/commerce/types";

const card = "border-line bg-paper rounded-[1.25rem] border p-5";

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency }).format(
    minor / 100,
  );

/**
 * The store's catalog, read live from the connected store: price and stock
 * are never copied into training text.
 */
export function CatalogPanel({
  siteId,
  connected,
  query,
  products,
}: {
  siteId: string;
  connected: boolean;
  query: string;
  products: CatalogProduct[];
}) {
  if (!connected)
    return (
      <section className={card} aria-labelledby="catalog-title">
        <h2 id="catalog-title" className="text-lg font-semibold">
          E-ticaret kataloğu
        </h2>
        <p className="text-body mt-2">
          Bu sitenin bağlı bir mağazası yok. Mağaza bağlanınca ürünler, fiyat ve
          stok burada mağazadan canlı okunur.
        </p>
        <Link
          href="/app/connections"
          className="focus-ring border-line mt-4 inline-flex min-h-11 items-center rounded-full border bg-white px-5 text-sm font-semibold"
        >
          Bağlantıları aç
        </Link>
      </section>
    );

  return (
    <section className={card} aria-labelledby="catalog-title">
      <h2 id="catalog-title" className="text-lg font-semibold">
        E-ticaret kataloğu
      </h2>
      <p className="text-body mt-1 text-sm">
        Fiyat ve stok mağazadan canlı okunur; eğitim metnine kopyalanmaz.
      </p>
      <form method="get" className="mt-4 flex flex-wrap gap-2">
        <input type="hidden" name="site" value={siteId} />
        <input type="hidden" name="tab" value="catalog" />
        <label className="sr-only" htmlFor="catalog-q">
          Ürün ara
        </label>
        <input
          id="catalog-q"
          type="search"
          name="q"
          defaultValue={query}
          maxLength={120}
          placeholder="Ürün adı, kategori veya etiket"
          className="focus-ring border-line min-h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 text-sm"
        />
        <button
          type="submit"
          className="focus-ring bg-night min-h-11 rounded-lg px-4 text-sm font-semibold text-white"
        >
          Ara
        </button>
      </form>
      {query ? (
        products.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <caption className="sr-only">Bulunan ürünler</caption>
              <thead className="text-body text-xs uppercase">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Ürün</th>
                  <th className="py-2 pr-3 font-semibold">SKU</th>
                  <th className="py-2 pr-3 font-semibold">Kategori</th>
                  <th className="py-2 pr-3 text-right font-semibold">Fiyat</th>
                  <th className="py-2 text-right font-semibold">Stok</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {products.map((product) => (
                  <tr key={product.sku}>
                    <td className="py-2.5 pr-3 font-medium">
                      {product.url ? (
                        <a
                          href={product.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="focus-ring underline underline-offset-4"
                        >
                          {product.name}
                        </a>
                      ) : (
                        product.name
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">
                      {product.sku}
                    </td>
                    <td className="py-2.5 pr-3">{product.category}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {money(product.priceMinor, product.currency)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      {product.stock > 0 ? product.stock : "Tükendi"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-body mt-4">Bu aramayla eşleşen ürün yok.</p>
        )
      ) : (
        <p className="text-body mt-4">
          Ürünleri görmek için bir ürün adı, kategori veya etiket arayın.
        </p>
      )}
    </section>
  );
}
