import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Brain, Hand, ShieldCheck } from "lucide-react";
import { GuardScanPanel } from "@/components/guard/guard-scan-panel";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/reveal";

export const Route = createFileRoute("/guard")({
  head: () => ({
    meta: [
      { title: "Yarnie Guard | The assistant that protects the store" },
      {
        name: "description",
        content:
          "Yarnie doesn't just help you shop — she guards the store. Watch her safely try cheating tricks on a sandbox copy of the shop and report every weakness in simple words.",
      },
    ],
  }),
  component: GuardPage,
});

function GuardPage() {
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
              Every shop assistant helps you sell. Yarnie also stops people from
              robbing you — she thinks like a cheater, safely tries the tricks
              herself, and reports every weakness before a real attacker finds it.
            </p>
          </div>
        </div>
      </section>

      <section className="relative max-w-6xl mx-auto px-4 sm:px-6 pb-4">
        <Reveal>
          <GuardScanPanel initialMode="vulnerable" />
        </Reveal>
        <p className="text-xs text-muted-foreground mt-4 max-w-2xl leading-relaxed">
          This demo runs on a sandbox copy of the shop with test customers and
          fake orders — nothing real is touched. The unpatched sandbox has
          four deliberate flaws; apply the fixes and re-test to watch the
          score recover. Real scans are admin-only.
        </p>
      </section>

      <section className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-16">
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl uppercase">
            Brain, hands, <span className="text-primary">proof</span>
          </h2>
        </Reveal>
        <StaggerGroup className="grid sm:grid-cols-3 gap-4 sm:gap-6 mt-8">
          {[
            {
              icon: <Brain className="size-5" />,
              title: "Gemini thinks",
              text: "Gemini reads the shop's map — products, orders, roles, assistant tools — and dreams up cheating tricks: price tampering, reading another customer's order, sweet-talking the assistant into admin mode.",
            },
            {
              icon: <Hand className="size-5" />,
              title: "Guard tries",
              text: "The program safely attempts each trick as a test customer. Nothing destructive, test data only, and every flaw found is tried a second time to confirm it is real.",
            },
            {
              icon: <ShieldCheck className="size-5" />,
              title: "You get the fix",
              text: "Each finding comes with proof, a severity, and the exact fix in simple words. Patch it, re-test, and watch the score climb back to green.",
            },
          ].map((step) => (
            <StaggerItem key={step.title}>
              <article className="group h-full rounded-3xl bg-card ring-1 ring-border p-6 hover:shadow-tactile hover:-translate-y-1 transition-all">
                <span className="inline-grid place-items-center size-11 rounded-full bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  {step.icon}
                </span>
                <h3 className="font-display text-2xl uppercase leading-tight mt-5">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mt-2">{step.text}</p>
              </article>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      <section className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-16">
        <Reveal>
          <div className="bg-foreground text-background rounded-[2rem] p-8 sm:p-12 relative overflow-hidden shadow-tactile">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary/50 blur-3xl" />
            <div className="relative z-10 max-w-2xl">
              <p className="font-script text-3xl text-accent mb-3">soft yarn, strong guard.</p>
              <h2 className="font-display text-3xl sm:text-4xl leading-none uppercase">
                Shop with a guard
                <br />
                on duty
              </h2>
              <p className="text-sm opacity-80 leading-relaxed mt-4 max-w-md">
                Browse the handmade pieces Yarnie protects, or open her chat and
                ask what she does. Security checks themselves stay admin-only —
                that refusal is part of the protection.
              </p>
              <Link
                to="/shop"
                className="group inline-flex items-center gap-2 mt-7 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-4 rounded-full hover:bg-accent hover:text-accent-foreground hover:-translate-y-0.5 hover:shadow-glow transition-all"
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
