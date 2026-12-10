import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { ArrowRight, Sparkles, Heart, Truck, MessageCircle, FileText, Package, Quote, Star, ShieldCheck, Play } from "lucide-react";
import { useMemo } from "react";
import { ScoreRing } from "@/components/guard/score-ring";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/reveal";
import { runGuardScan } from "@/lib/guard/engine";
import { GUARD_TEST_CASES } from "@/lib/guard/cases";
import { canSeeGuardPanel, guardHomeVariant } from "@/lib/guard/access";
import { useIsAdmin } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { ProductCard } from "@/components/product-card";
import { CategoryMarquee } from "@/components/category-marquee";

import bannerAsset from "@/assets/logo-banner.jpg";

const featuredQueryOptions = queryOptions({
  queryKey: ["products", "featured"],
  queryFn: async () => {
    const { data } = await supabase
      .from("products")
      .select("id, slug, name, price, images, is_featured, stock")
      .eq("is_active", true)
      .eq("is_featured", true)
      .order("created_at", { ascending: false })
      .limit(4);
    return data ?? [];
  },
  staleTime: 60_000,
});

const homeCategoriesQueryOptions = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => {
    const { data } = await supabase
      .from("categories")
      .select("id, name, slug")
      .order("sort_order");
    return data ?? [];
  },
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Yarn Sisters | Handmade Crochet from Pakistan" },
      {
        name: "description",
        content:
          "Hand-crocheted bags, wearables & home decor made with love. Ready-to-ship pieces plus custom commissions across Pakistan.",
      },
    ],
  }),
  loader: async ({ context }) => {
    const [featured, categories] = await Promise.all([
      context.queryClient.ensureQueryData(featuredQueryOptions),
      context.queryClient.ensureQueryData(homeCategoriesQueryOptions),
    ]);
    return { featured, categories };
  },
  component: HomePage,
});

function HomePage() {
  // Guard controls/scores are admin-only; everyone else sees a plain
  // "guard on duty" status. Hiding UI is presentation only, not the
  // security boundary — Guard server functions re-verify the admin role.
  // While admin status is loading (undefined) this defaults to the
  // status strip, so the panel never flashes for non-admins.
  const { data: isAdmin } = useIsAdmin();
  const guardReport = useMemo(() => runGuardScan("fixed"), []);
  const initial = Route.useLoaderData();
  const { data: featured } = useQuery({ ...featuredQueryOptions, initialData: initial.featured });
  const { data: categories } = useQuery({ ...homeCategoriesQueryOptions, initialData: initial.categories });

  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-accent/25 via-primary/10 to-transparent">
        <div className="absolute inset-0 bg-sunset opacity-80 pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20 sm:pt-24 sm:pb-28 md:grid md:grid-cols-[minmax(0,1fr)_clamp(18rem,38vw,32rem)] md:items-center md:gap-8 lg:grid-cols-[minmax(0,1fr)_clamp(20rem,32vw,34rem)] lg:gap-14">
          <div className="relative z-10 animate-reveal max-w-3xl min-w-0">
            <span className="font-mono text-xs uppercase tracking-widest text-primary mb-4 inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-primary animate-pulse" />
              Collection · 2026
            </span>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl leading-[0.9] tracking-tight text-balance">
              HAND-KNITTED
              <br />
              <span className="text-primary">WITH LOVE.</span>
            </h1>
            <p className="font-script text-2xl sm:text-3xl text-primary/80 mt-4">
              every stitch, a small patience.
            </p>
            <p className="mt-5 max-w-xl text-base font-medium leading-snug text-pretty text-muted-foreground">
              Sister-made crochet from our Pakistan studio. Ready-to-ship pieces,
              or dream up a custom commission just for you.
            </p>

            {/* Mobile banner — above buttons */}
            <div className="md:hidden mt-8">
              <img
                src={bannerAsset}
                alt="Yarn Sisters: two sisters crocheting together"
                width={1200}
                height={900}
                className="w-full h-auto rounded-3xl drop-shadow-soft"
              />
            </div>



            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/shop"
                className="group inline-flex items-center gap-2 bg-foreground text-background rounded-full px-6 py-3.5 font-mono text-xs uppercase tracking-widest hover:bg-primary hover:-translate-y-0.5 hover:shadow-tactile transition-all"
              >
                Shop the archive
                <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                to="/custom-order"
                className="inline-flex items-center gap-2 bg-background/60 backdrop-blur ring-1 ring-border rounded-full px-6 py-3.5 font-mono text-xs uppercase tracking-widest hover:ring-primary hover:text-primary hover:-translate-y-0.5 transition-all"
              >
                <Sparkles className="size-4" /> Custom order
              </Link>
            </div>

            {/* Yarnie Guard spotlight: full panel for admins only;
                everyone else just sees that a guard is on duty. */}
            {guardHomeVariant(isAdmin) === "admin-panel" ? (
              <div className="mt-8 max-w-xl rounded-3xl bg-card/90 ring-1 ring-border shadow-tactile p-5 flex items-center gap-5">
                <ScoreRing score={guardReport.score} size={92} label="Yarnie Guard score" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-primary">
                    <ShieldCheck className="size-3.5" /> Yarnie Guard on duty
                  </p>
                  <p className="font-display text-2xl leading-tight mt-1.5">
                    Yarnie doesn't just help you shop. She guards the store.
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-1.5">
                    {guardReport.passedCount} cheating tricks tried safely with
                    test accounts — {guardReport.passedCount} blocked.
                  </p>
                  <Link
                    to="/admin/guard"
                    className="group inline-flex items-center gap-2 mt-3 min-h-11 bg-foreground text-background rounded-full px-5 font-mono text-[10px] uppercase tracking-widest hover:bg-primary hover:-translate-y-0.5 hover:shadow-tactile transition-all"
                  >
                    <Play className="size-3.5" /> Open Guard Center
                    <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-8 max-w-xl rounded-full bg-card/90 ring-1 ring-border shadow-soft px-5 py-3.5 flex items-center gap-3">
                <span className="inline-grid place-items-center size-9 shrink-0 rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="size-4.5" />
                </span>
                <p className="text-sm font-medium leading-snug">
                  Guard on duty — Yarnie protects this store while she helps you shop.
                </p>
              </div>
            )}
          </div>

          {/* Yarn Sisters banner */}
          <div className="hidden md:block w-full pointer-events-none">
            <img
              src={bannerAsset}
              alt="Yarn Sisters: two sisters crocheting together"
              width={1200}
              height={900}
              className="animate-float w-full h-auto rounded-3xl drop-shadow-soft"
            />
          </div>



        </div>
      </section>

      {/* Value strip */}
      <section className="relative border-y border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-4 text-center sm:text-left">
          <ValueItem icon={<Heart className="size-4" />} title="Handmade" text="Every piece is unique" />
          <ValueItem icon={<Truck className="size-4" />} title="Pakistan-wide" text="Flat PKR 250 shipping" />
          <ValueItem icon={<Sparkles className="size-4" />} title="Custom orders" text="Made to your specs" />
          <ValueItem icon={<ShieldCheck className="size-4" />} title="Guard on duty" text="Yarnie protects the store" />
        </div>
      </section>

      {/* Featured products */}
      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-16">
        <div className="flex justify-between items-end border-b border-border pb-3 mb-8 animate-reveal">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Freshly stitched
            </span>
            <h2 className="font-display text-3xl sm:text-4xl uppercase mt-1">The Archive</h2>
          </div>
          <Link
            to="/shop"
            className="font-mono text-xs uppercase tracking-widest hover:text-primary transition-colors"
          >
            View all →
          </Link>
        </div>

        {featured && featured.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {featured.map((p, i) => (
              <ProductCard key={p.id} product={p} delay={i * 80} />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 border border-dashed border-border rounded-3xl bg-card">
            <p className="text-muted-foreground text-sm">
              New pieces coming soon. Meanwhile, browse the full shop →
            </p>
            <Link
              to="/shop"
              className="mt-4 inline-block font-mono text-xs uppercase tracking-widest text-primary hover:underline"
            >
              Visit shop
            </Link>
          </div>
        )}
      </section>

      {/* Categories */}
      {categories && categories.length > 0 && (
        <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-16">
          <h2 className="font-display text-3xl sm:text-4xl uppercase mb-6 border-b border-border pb-3 animate-reveal">
            Shop by Category
          </h2>
          <CategoryMarquee categories={categories} />
        </section>
      )}


      {/* Yarnie Guard */}
      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-20">
        <Reveal>
          <div className="bg-foreground text-background rounded-[2rem] p-8 sm:p-12 relative overflow-hidden shadow-tactile">
            <div className="absolute -top-28 -left-28 w-80 h-80 rounded-full bg-accent/25 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-28 -right-20 w-80 h-80 rounded-full bg-primary/40 blur-3xl pointer-events-none" />
            <div className="relative z-10">
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-accent">
                    <ShieldCheck className="size-4" /> Yarnie Guard
                  </p>
                  <h2 className="font-display text-4xl sm:text-5xl uppercase leading-[0.95] mt-3">
                    Soft yarn.
                    <br />
                    <span className="text-accent">Strong guard.</span>
                  </h2>
                  <p className="text-sm sm:text-base opacity-85 leading-relaxed mt-4 max-w-xl">
                    Our assistant Yarnie has a second job. She thinks like a
                    cheater, safely tries the tricks with test accounts, and
                    reports every weakness to the admin in simple words —
                    before a real attacker finds it. Security checks are
                    admin-only.
                  </p>
                </div>
                {canSeeGuardPanel(isAdmin) && (
                  <Link
                    to="/admin/guard"
                    className="group inline-flex items-center gap-2 min-h-11 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-3.5 rounded-full hover:bg-accent hover:text-accent-foreground hover:-translate-y-0.5 hover:shadow-glow transition-all"
                  >
                    <Play className="size-4" /> Watch her work
                    <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                )}
              </div>

              <StaggerGroup className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
                {GUARD_TEST_CASES.slice(0, 4).map((test) => (
                  <StaggerItem key={test.id}>
                    <article className="group h-full rounded-3xl bg-background/[0.07] ring-1 ring-background/15 p-5 hover:bg-background/[0.12] hover:-translate-y-1 transition-all">
                      <ShieldCheck className="size-5 text-accent" />
                      <h3 className="font-display text-xl uppercase leading-tight mt-4">
                        {test.title}
                      </h3>
                      <p className="text-xs opacity-75 leading-relaxed mt-2">{test.trick}</p>
                      <p className="font-mono text-[9px] uppercase tracking-widest text-accent mt-4">
                        Watched by Guard
                      </p>
                    </article>
                  </StaggerItem>
                ))}
              </StaggerGroup>
            </div>
          </div>
        </Reveal>
      </section>

      {/* How custom orders work */}
      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-20">
        <div className="text-center mb-10 animate-reveal">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            The process
          </span>
          <h2 className="font-display text-3xl sm:text-4xl uppercase mt-1">
            How custom orders work
          </h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 sm:gap-6">
          {[
            { icon: <MessageCircle className="size-5" />, step: "01", title: "Share your idea", text: "Send a photo, sketch, colors, whatever inspires you." },
            { icon: <FileText className="size-5" />, step: "02", title: "Get a quote", text: "We reply with a price, timeline & payment details." },
            { icon: <Package className="size-5" />, step: "03", title: "We hand-craft it", text: "Once confirmed, we stitch it and ship it to your door." },
          ].map((s, i) => (
            <div
              key={s.step}
              className="animate-reveal group relative rounded-3xl bg-card ring-1 ring-border p-6 hover:shadow-tactile hover:-translate-y-1 transition-all"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className="flex items-center justify-between mb-6">
                <span className="inline-grid place-items-center size-11 rounded-full bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  {s.icon}
                </span>
                <span aria-hidden="true" className="font-display text-5xl text-primary/70 group-hover:text-primary transition-colors">
                  {s.step}
                </span>
              </div>
              <h3 className="font-display text-2xl uppercase leading-tight">{s.title}</h3>
              <p className="text-sm text-muted-foreground mt-2">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Story */}
      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-20">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <div className="animate-reveal relative aspect-[4/5] rounded-3xl overflow-hidden ring-1 ring-border shadow-tactile">
            <img
              src="https://images.unsplash.com/photo-1604176354204-9268737828e4?w=1200&q=80"
              alt="Sisters at work, hand-crocheting yarn"
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/40 via-transparent to-transparent" />
            <span className="absolute bottom-5 left-5 font-script text-3xl text-background">
              from our hands to yours
            </span>
          </div>
          <div className="animate-reveal [animation-delay:120ms]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Our story
            </span>
            <h2 className="font-display text-3xl sm:text-4xl uppercase mt-1 leading-[0.95]">
              Two sisters,
              <br />
              <span className="text-primary">one basket of yarn.</span>
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground max-w-md">
              What started as a lockdown pastime turned into a small studio in
              our home. Every knot is tied by hand. No factories, no shortcuts.
              Just wool, cotton, and a lot of tea.
            </p>
            <div className="thread-divider my-6 max-w-xs" />
            <div className="grid grid-cols-3 gap-4 max-w-sm">
              <StoryStat n="500+" label="Pieces made" />
              <StoryStat n="4.9" label="Customer rating" />
              <StoryStat n="3 yrs" label="Stitching" />
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-20">
        <div className="text-center mb-10 animate-reveal">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Kind words
          </span>
          <h2 className="font-display text-3xl sm:text-4xl uppercase mt-1">Loved by our people</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 sm:gap-6">
          {[
            { name: "Ayesha K.", city: "Karachi", text: "The tote is even prettier in person. You can feel the care in every stitch." },
            { name: "Fatima R.", city: "Lahore", text: "Ordered a custom baby blanket. They matched the colors perfectly. Worth every rupee." },
            { name: "Hira M.", city: "Islamabad", text: "My beanie is the softest thing I own. Fast delivery too, arrived in 3 days." },
          ].map((t, i) => (
            <div
              key={t.name}
              className="animate-reveal relative rounded-3xl bg-card ring-1 ring-border p-6 hover:shadow-tactile hover:-translate-y-1 transition-all"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <Quote className="size-6 text-primary/40 absolute top-5 right-5" />
              <div className="flex gap-0.5 mb-3">
                {[...Array(5)].map((_, s) => (
                  <Star key={s} className="size-3.5 fill-accent text-accent" />
                ))}
              </div>
              <p className="text-sm leading-relaxed">{t.text}</p>
              <div className="mt-5 pt-4 border-t border-border">
                <p className="font-mono text-xs uppercase tracking-widest">{t.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t.city}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="relative px-4 sm:px-6 max-w-6xl mx-auto pt-16">
        <div className="bg-foreground text-background rounded-[2rem] p-8 sm:p-12 animate-reveal relative overflow-hidden shadow-tactile">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary/50 blur-3xl animate-float" />
          <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-accent/30 blur-3xl" />
          <div className="relative z-10 max-w-2xl">
            <div className="flex justify-between items-start mb-8">
              <h2 className="font-display text-3xl sm:text-4xl leading-none uppercase">
                Custom
                <br />
                <span className="text-accent">Weaving</span>
              </h2>
              <Sparkles className="size-8 text-accent animate-pulse" />
            </div>
            <p className="font-script text-3xl text-accent mb-3">tell us your dream.</p>
            <p className="font-mono text-sm opacity-80 mb-8 max-w-md">
              Have something specific in mind? Send us your vision (size, color,
              inspiration), and we'll quote a made-just-for-you piece.
            </p>
            <Link
              to="/custom-order"
              className="group inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-4 rounded-full hover:bg-accent hover:text-accent-foreground hover:-translate-y-0.5 hover:shadow-glow transition-all"
            >
              Start your project
              <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function ValueItem({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-3">
      <span className="text-primary shrink-0 mt-0.5">{icon}</span>
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-widest">{title}</p>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function StoryStat({ n, label }: { n: string; label: string }) {
  return (
    <div>
      <p className="font-display text-3xl text-primary leading-none">{n}</p>
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-1">{label}</p>
    </div>
  );
}
