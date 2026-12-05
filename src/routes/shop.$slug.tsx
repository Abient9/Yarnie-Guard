import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShoppingBag, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { productImageUrl } from "@/lib/storage";
import { formatPKR } from "@/lib/format";
import { useCart } from "@/hooks/use-cart";

export const Route = createFileRoute("/shop/$slug")({
  loader: async ({ params }) => {
    // Fetch the product first (needed for id → variants). Keep this snappy:
    // one round trip for the product, then one for variants in parallel with
    // React render — avoids the previous product→then→variants waterfall on
    // the client.
    const { data: product } = await supabase
      .from("products")
      .select("id, slug, name, description, price, stock, images, is_featured, category_id, seo_title, seo_description")
      .eq("slug", params.slug)
      .eq("is_active", true)
      .maybeSingle();
    if (!product) throw notFound();

    const { data: variants } = await supabase
      .from("product_variants")
      .select("id, size, color, stock, price_adjustment")
      .eq("product_id", product.id)
      .returns<{ id: string; size: string | null; color: string | null; stock: number; price_adjustment: number }[]>();

    return { product, variants: variants ?? [] };
  },
  // Product detail is not real-time; keep it warm so back/forward and
  // repeat hovers don't refetch.
  staleTime: 60_000,
  gcTime: 5 * 60_000,
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: (loaderData.product as { seo_title?: string | null }).seo_title || `${loaderData.product.name} | Yarn Sisters` },
          {
            name: "description",
            content:
              (loaderData.product as { seo_description?: string | null }).seo_description ??
              loaderData.product.description ??
              loaderData.product.name,
          },
          {
            property: "og:title",
            content: (loaderData.product as { seo_title?: string | null }).seo_title || loaderData.product.name,
          },
          {
            property: "og:image",
            content: loaderData.product.images?.[0] ? productImageUrl(loaderData.product.images[0]) : "",
          },
        ]
      : [{ title: "Product not found | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: () => (
    <div className="max-w-md mx-auto text-center py-24 px-4">
      <h1 className="font-display text-5xl uppercase text-primary">Not found</h1>
      <p className="text-muted-foreground mt-4">This piece may have been sold or removed.</p>
      <Link to="/shop" className="mt-6 inline-block font-mono text-xs uppercase tracking-widest text-primary">
        ← Back to shop
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="max-w-md mx-auto text-center py-24 px-4">
      <h1 className="font-display text-3xl uppercase">Error</h1>
      <p className="text-muted-foreground mt-4">{error instanceof Error ? error.message : "Please try again."}</p>
    </div>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { product, variants } = Route.useLoaderData();
  const navigate = useNavigate();
  const { cart } = useCart();
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const selectedVariant = variants.find((v: { id: string }) => v.id === selectedVariantId) as
    | { id: string; size: string | null; color: string | null; stock: number; price_adjustment: number }
    | undefined;
  const finalPrice = Number(product.price) + Number(selectedVariant?.price_adjustment ?? 0);
  const availableStock = selectedVariant ? selectedVariant.stock : product.stock;
  const outOfStock = availableStock <= 0;


  const jsonLd = {
    "@context": "https://schema.org/",
    "@type": "Product",
    name: product.name,
    description: product.description ?? product.name,
    image: product.images?.map((i: string) => productImageUrl(i)) ?? [],
    offers: {
      "@type": "Offer",
      priceCurrency: "PKR",
      price: finalPrice,
      availability: outOfStock ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org/",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "/" },
      { "@type": "ListItem", position: 2, name: "Shop", item: "/shop" },
      { "@type": "ListItem", position: 3, name: product.name },
    ],
  };

  // Keyboard arrows change gallery image when multiple images exist
  useEffect(() => {
    const total = product.images?.length ?? 0;
    if (total < 2) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable) return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveImg((i) => (i - 1 + total) % total);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveImg((i) => (i + 1) % total);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product.images?.length]);

  function addToCart() {
    if (outOfStock) return;
    if (variants && variants.length > 0 && !selectedVariantId) {
      toast.error("Please select a variant");
      return;
    }
    cart.add({
      productId: product.id,
      variantId: selectedVariantId,
      name: product.name,
      variantLabel: selectedVariant
        ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(" · ")
        : null,
      price: finalPrice,
      image: product.images?.[0] ?? null,
      slug: product.slug,
      quantity: qty,
    });
    toast.success("Added to cart", {
      action: { label: "View cart", onClick: () => navigate({ to: "/cart" }) },
    });
  }


  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          <li>
            <Link to="/" className="hover:text-primary transition-colors">Home</Link>
          </li>
          <li aria-hidden="true" className="text-border">/</li>
          <li>
            <Link to="/shop" className="hover:text-primary transition-colors">Shop</Link>
          </li>
          <li aria-hidden="true" className="text-border">/</li>
          <li aria-current="page" className="text-foreground truncate max-w-[16ch] sm:max-w-none">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-8 lg:gap-16">
        {/* Gallery */}
        <div className="animate-reveal lg:flex lg:gap-4">
          {product.images && product.images.length > 1 && (
            <div className="hidden lg:flex flex-col gap-2 shrink-0">
              {product.images.map((img: string, i: number) => (
                <button
                  key={i}
                  onClick={() => setActiveImg(i)}
                  className={`size-20 rounded-xl overflow-hidden ring-2 transition-all ${
                    i === activeImg ? "ring-primary" : "ring-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  <img src={productImageUrl(img)} alt="" loading="lazy" decoding="async" width={80} height={80} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <div className="flex-1">
            <div className="aspect-[4/5] rounded-3xl overflow-hidden bg-muted ring-1 ring-border shadow-tactile">
              {product.images?.[activeImg] ? (
                <img
                  src={productImageUrl(product.images[activeImg])}
                  alt={product.name}
                  width={800}
                  height={1000}
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full grid place-items-center text-muted-foreground font-mono text-xs uppercase">
                  No image
                </div>
              )}
            </div>
            {product.images && product.images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto lg:hidden">
                {product.images.map((img: string, i: number) => (
                  <button
                    key={i}
                    onClick={() => setActiveImg(i)}
                    className={`size-16 rounded-lg overflow-hidden ring-2 shrink-0 transition-all ${
                      i === activeImg ? "ring-primary" : "ring-transparent opacity-70"
                    }`}
                  >
                    <img src={productImageUrl(img)} alt="" loading="lazy" decoding="async" width={64} height={64} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Info */}
        <div className="animate-reveal [animation-delay:100ms] lg:sticky lg:top-24 lg:self-start">

          <div className="flex items-baseline gap-3 mb-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-primary">
              Handmade
            </span>
            {product.is_featured && (
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-foreground bg-accent px-2 py-0.5 rounded">
                Featured
              </span>
            )}
          </div>
          <h1 className="font-display text-4xl sm:text-5xl uppercase leading-none">{product.name}</h1>
          <p className="font-mono text-xl text-primary mt-4">{formatPKR(finalPrice)}</p>

          {product.description && (
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground max-w-md">
              {product.description}
            </p>
          )}

          {/* Variants */}
          {variants && variants.length > 0 && (
            <div className="mt-8">
              <p className="font-mono text-[10px] uppercase tracking-widest mb-3">Select variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v: { id: string; size: string | null; color: string | null; stock: number }) => {
                  const label = [v.size, v.color].filter(Boolean).join(" · ");
                  const disabled = v.stock <= 0;
                  return (
                    <button
                      key={v.id}
                      disabled={disabled}
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`px-4 py-2 rounded-full ring-1 font-mono text-xs uppercase transition-all ${
                        selectedVariantId === v.id
                          ? "bg-foreground text-background ring-foreground"
                          : "ring-border hover:ring-primary"
                      } ${disabled ? "opacity-40 line-through cursor-not-allowed" : ""}`}
                    >
                      {label || "Standard"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Qty */}
          <div className="mt-8 flex items-center gap-3">
            <p className="font-mono text-[10px] uppercase tracking-widest">Qty</p>
            <div className="flex items-center ring-1 ring-border rounded-full overflow-hidden">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-4 py-2 hover:bg-muted"
                aria-label="Decrease"
              >
                −
              </button>
              <span className="w-10 text-center font-mono text-sm">{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
                className="px-4 py-2 hover:bg-muted"
                aria-label="Increase"
              >
                +
              </button>
            </div>
            <span className="font-mono text-xs text-muted-foreground">{availableStock} available</span>
          </div>

          <button
            onClick={addToCart}
            disabled={outOfStock}
            className="mt-8 w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-8 py-4 rounded-full hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {outOfStock ? (
              "Sold out"
            ) : (
              <>
                <ShoppingBag className="size-4" /> Add to cart
              </>
            )}
          </button>

          <div className="mt-10 pt-6 border-t border-border grid grid-cols-2 gap-4 text-xs font-mono text-muted-foreground">
            <div className="flex items-start gap-2">
              <Check className="size-4 text-primary shrink-0 mt-0.5" />
              <span>Flat PKR 250 shipping across Pakistan</span>
            </div>
            <div className="flex items-start gap-2">
              <Check className="size-4 text-primary shrink-0 mt-0.5" />
              <span>Cash on Delivery or EasyPaisa</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
