import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { useIsAdmin } from "@/hooks/use-auth";
import { canSeeGuardPanel } from "@/lib/guard/access";

export const Route = createFileRoute("/guard")({
  head: () => ({
    meta: [
      { title: "Yarnie Guard | The assistant that protects the store" },
      {
        name: "description",
        content:
          "Yarnie doesn't just help you shop — she guards the store while she helps you. Security checks are admin-only.",
      },
    ],
  }),
  component: GuardPage,
});

/**
 * Public Guard status page. Scan controls, scores and findings live in
 * the admin Guard Center (/admin/guard); admins landing here are sent
 * straight there. Everyone else — including while admin status is still
 * loading — sees only that a guard is on duty. NOTE: hiding UI is
 * presentation, not the security boundary — every Guard server function
 * re-verifies the caller's admin role server-side.
 */
function GuardPage() {
  const { data: isAdmin } = useIsAdmin();
  const navigate = useNavigate();

  useEffect(() => {
    if (canSeeGuardPanel(isAdmin)) {
      void navigate({ to: "/admin/guard", replace: true });
    }
  }, [isAdmin, navigate]);

  return (
    <div className="relative">
      <section className="relative overflow-hidden bg-gradient-to-b from-accent/25 via-primary/10 to-transparent">
        <div className="absolute inset-0 bg-sunset opacity-80 pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-14 sm:pt-20 sm:pb-16">
          <div className="animate-reveal max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-foreground text-background px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-widest">
              <ShieldCheck className="size-3.5" /> Yarnie Guard
            </span>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[0.92] tracking-tight text-balance mt-5">
              SHE HELPS YOU SHOP.
              <br />
              <span className="text-primary">SHE GUARDS THE STORE.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base sm:text-lg font-medium leading-snug text-pretty text-muted-foreground">
              Yarnie guards this store. Security checks are admin-only.
            </p>
          </div>
        </div>
      </section>

      <section className="relative max-w-6xl mx-auto px-4 sm:px-6 pb-4">
        <Reveal>
          <div className="rounded-[2rem] bg-card ring-1 ring-border shadow-tactile p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center gap-6">
            <span className="inline-grid place-items-center size-14 shrink-0 rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="size-7" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-widest text-primary">
                Guard on duty
              </p>
              <p className="font-display text-2xl sm:text-3xl leading-tight mt-1.5">
                Soft yarn. Strong guard.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mt-2 max-w-xl">
                While Yarnie helps you find the perfect piece, she also watches
                over the store. Browse the handmade pieces she protects — the
                security checks themselves stay with the admin.
              </p>
              <Link
                to="/shop"
                className="group inline-flex items-center gap-2 mt-5 min-h-11 bg-foreground text-background rounded-full px-6 font-mono text-xs uppercase tracking-widest hover:bg-primary hover:-translate-y-0.5 hover:shadow-tactile transition-all"
              >
                Shop the archive
                <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
