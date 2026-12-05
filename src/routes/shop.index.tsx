import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ProductCard } from "@/components/product-card";
import { StyledSelect } from "@/components/ui/styled-select";

const searchSchema = z.object({
  category: z.string().optional(),
  sort: z.enum(["new", "price-asc", "price-desc"]).optional(),
  q: z.string().optional(),
});

type ProductsDeps = { category?: string; sort: "new" | "price-asc" | "price-desc"; q: string };

const productsQueryOptions = (deps: ProductsDeps) =>
  queryOptions({
    queryKey: ["products", "list", deps],
    queryFn: async () => {
      let categoryProductIds: string[] | null = null;
      if (deps.category) {
        const { data: cat } = await supabase
          .from("categories")
          .select("id")
          .eq("slug", deps.category)
          .maybeSingle();
        if (!cat) return [];

        const [{ data: junctionRows }, { data: directRows }] = await Promise.all([
          supabase.from("product_categories").select("product_id").eq("category_id", cat.id),
          supabase.from("products").select("id").eq("category_id", cat.id).eq("is_active", true),
        ]);

        const uniqueIds = Array.from(
          new Set([
            ...(junctionRows ?? []).map((r) => r.product_id),
            ...(directRows ?? []).map((r) => r.id),
          ]),
        );
        if (uniqueIds.length === 0) return [];
        categoryProductIds = uniqueIds;
      }

      let query = supabase
        .from("products")
        .select("id, slug, name, price, images, is_featured, stock")
        .eq("is_active", true);
      if (categoryProductIds) query = query.in("id", categoryProductIds);
      if (deps.q) query = query.ilike("name", `%${deps.q}%`);
      if (deps.sort === "price-asc") query = query.order("price", { ascending: true });
      else if (deps.sort === "price-desc") query = query.order("price", { ascending: false });
      else query = query.order("created_at", { ascending: false });
      const { data } = await query;
      return data ?? [];
    },
    staleTime: 30_000,
  });

const categoriesQueryOptions = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => {
    const { data } = await supabase.from("categories").select("id, name, slug").order("sort_order");
    return data ?? [];
  },
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/shop/")({
  head: () => ({
    meta: [
      { title: "Shop | Yarn Sisters" },
      {
        name: "description",
        content: "Browse hand-crocheted bags, wearables, home decor and accessories from Yarn Sisters.",
      },
    ],
  }),
  validateSearch: (search) => searchSchema.parse(search),
  loaderDeps: ({ search }) => ({
    category: search.category,
    sort: search.sort ?? "new",
    q: search.q ?? "",
  }),
  loader: async ({ context, deps }) => {
    const [categories, products] = await Promise.all([
      context.queryClient.ensureQueryData(categoriesQueryOptions),
      context.queryClient.ensureQueryData(productsQueryOptions(deps)),
    ]);
    return { categories, products };
  },
  component: ShopPage,
});

function ShopPage() {
  const { category, sort = "new", q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const reduce = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [qLocal, setQLocal] = useState(q);

  // Debounce q → URL
  useEffect(() => {
    if (qLocal === q) return;
    const t = setTimeout(() => {
      navigate({
        search: {
          ...(category ? { category } : {}),
          sort,
          ...(qLocal ? { q: qLocal } : {}),
        },
      });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qLocal]);

  // Sync when URL changes externally
  useEffect(() => {
    if (q !== qLocal) setQLocal(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);


  const initial = Route.useLoaderData();

  const { data: categories } = useQuery({ ...categoriesQueryOptions, initialData: initial.categories });

  const { data: products, isFetching } = useQuery({
    ...productsQueryOptions({ category, sort, q }),
    initialData: initial.products,
  });


  const pills = [{ id: "__all", slug: "", name: "All" }, ...(categories?.map((c: { id: string; slug: string; name: string }) => ({ id: c.id, slug: c.slug, name: c.name })) ?? [])];

  return (
    <div className="px-4 sm:px-6 max-w-7xl mx-auto pt-10">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 mb-8"
      >
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          The collection
        </span>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-6xl uppercase leading-[0.9]">The Shop</h1>
        <p className="text-muted-foreground text-sm max-w-xl">
          Every piece hand-crocheted by us. Small batches, real yarn, real hands.
        </p>
      </motion.div>

      {/* Filters */}
      <div className="mb-8 pb-4 border-b border-border space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={qLocal}
            onChange={(e) => setQLocal(e.target.value)}
            placeholder="Search products…"
            className="w-full bg-card ring-1 ring-border rounded-full pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:ring-primary"
            aria-label="Search products"
          />
          {qLocal && (
            <button
              type="button"
              onClick={() => setQLocal("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full hover:bg-muted"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Mobile toggle */}
        <div className="flex items-center justify-between gap-2 sm:hidden mb-3">
          <motion.button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest px-4 min-h-11 rounded-full ring-1 ring-border"
            aria-expanded={mobileOpen}
          >
            <SlidersHorizontal className="size-3.5" />
            Filters {category ? `· ${category}` : ""}
          </motion.button>
          <StyledSelect
            value={sort}
            onChange={(e) => navigate({ search: { ...(category ? { category } : {}), sort: e.target.value as "new" | "price-asc" | "price-desc", ...(q ? { q } : {}) } })}
            className="font-mono text-[10px] uppercase tracking-widest min-h-11"
            aria-label="Sort products"
          >
            <option value="new">Newest</option>
            <option value="price-asc">Price ↑</option>
            <option value="price-desc">Price ↓</option>
          </StyledSelect>
        </div>

        <AnimatePresence initial={false}>
          {mobileOpen && (
            <motion.div
              key="mobile-filters"
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="sm:hidden overflow-hidden"
            >
              <FilterPills
                pills={pills}
                category={category}
                sort={sort}
                onSelect={(slug) => {
                  navigate({ search: { ...(slug ? { category: slug } : {}), sort, ...(q ? { q } : {}) } });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>


        {/* Desktop */}
        <div className="hidden sm:flex flex-wrap items-center gap-2">
          <FilterPills
            pills={pills}
            category={category}
            sort={sort}
            onSelect={(slug) => {
              navigate({ search: { ...(slug ? { category: slug } : {}), sort, ...(q ? { q } : {}) } });
            }}
          />
          <div className="ml-auto flex items-center gap-2">
            {isFetching && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground"
              >
                Updating…
              </motion.span>
            )}
            <StyledSelect
              value={sort}
              onChange={(e) => navigate({ search: { ...(category ? { category } : {}), sort: e.target.value as "new" | "price-asc" | "price-desc", ...(q ? { q } : {}) } })}
              className="font-mono text-[10px] uppercase tracking-widest"
              aria-label="Sort products"
            >
              <option value="new">Newest</option>
              <option value="price-asc">Price ↑</option>
              <option value="price-desc">Price ↓</option>
            </StyledSelect>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {products && products.length > 0 ? (
          <motion.div
            key={`grid-${category ?? "all"}-${sort}`}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6"
          >
            {products.map((p, i) => (
              <ProductCard key={p.id} product={p} delay={i * 60} />
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-24 border border-dashed border-border rounded-2xl"
          >
            <p className="text-muted-foreground text-sm">
              {q
                ? `No results for "${q}".`
                : category
                  ? "No products in this category yet."
                  : "No products yet. Check back soon."}
            </p>
            <Link to="/custom-order" className="mt-4 inline-block font-mono text-xs uppercase tracking-widest text-primary">
              Try a custom order →
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FilterPills({
  pills,
  category,
  onSelect,
}: {
  pills: { id: string; slug: string; name: string }[];
  category?: string;
  sort: string;
  onSelect: (slug: string) => void;
}) {
  const reduce = useReducedMotion();
  const activeSlug = category ?? "";
  return (
    <LayoutGroup id="shop-filter">
      <div className="flex flex-wrap items-center gap-2">
        {pills.map((p) => {
          const active = p.slug === activeSlug;
          return (
            <motion.button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.slug)}
              whileHover={reduce ? undefined : { y: -1 }}
              whileTap={reduce ? undefined : { scale: 0.96 }}
              className={`relative font-mono text-[10px] uppercase tracking-widest px-4 min-h-11 inline-flex items-center rounded-full ring-1 transition-colors ${
                active ? "text-background ring-foreground" : "text-foreground ring-border hover:ring-primary"
              }`}
              aria-pressed={active}
            >
              {active && (
                <motion.span
                  layoutId="active-category-pill"
                  className="absolute inset-0 rounded-full bg-foreground -z-0"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
              <span className="relative z-10">{p.name}</span>
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
