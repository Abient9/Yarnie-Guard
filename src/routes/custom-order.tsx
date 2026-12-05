import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, Ruler, Palette, Clock } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/custom-order")({
  head: () => ({
    meta: [
      { title: "Custom Orders | Yarn Sisters" },
      {
        name: "description",
        content:
          "Commission a made-to-order crochet piece from Yarn Sisters. Tell us your vision, we quote a price, then we hand-make it just for you.",
      },
    ],
  }),
  component: CustomOrderIntro,
});

function CustomOrderIntro() {
  const { user } = useAuth();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-16">
      <section className="animate-reveal">
        <span className="font-mono text-xs uppercase tracking-widest text-primary block mb-4">
          Made for you
        </span>
        <h1 className="font-display text-4xl sm:text-5xl uppercase leading-[0.9] max-w-3xl">
          Your <span className="text-primary">vision</span>,
          <br />
          our stitches.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground max-w-xl">
          Have a specific piece in mind? Share your idea (colors, size, reference
          photos), and we'll quote a price. Only pay when you approve.
        </p>
      </section>

      {/* How it works */}
      <section className="mt-16 grid sm:grid-cols-4 gap-4">
        <Step n="01" title="Send request" text="Fill the form with your idea, size, colors and reference photos." icon={<Sparkles className="size-5" />} />
        <Step n="02" title="Get a quote" text="We review and reply within 24-48 hrs with price + timeline." icon={<Ruler className="size-5" />} />
        <Step n="03" title="Approve & pay" text="Confirm the quote and pay via COD or EasyPaisa." icon={<Palette className="size-5" />} />
        <Step n="04" title="We make it" text="Handcrafted in our studio and shipped straight to you." icon={<Clock className="size-5" />} />
      </section>

      {/* CTA */}
      <section className="mt-20 bg-foreground text-background rounded-3xl p-8 sm:p-12 animate-reveal relative overflow-hidden">
        <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full bg-primary/40 blur-3xl" />
        <div className="relative z-10 max-w-2xl">
          <h2 className="font-display text-3xl sm:text-5xl uppercase leading-none mb-6">
            Ready to start?
          </h2>
          <p className="font-mono text-sm opacity-80 mb-8 max-w-md">
            Login to submit your custom order request. It only takes a minute.
          </p>
          <Link
            to={user ? "/custom-order-new" : "/auth"}
            search={user ? undefined : { redirect: "/custom-order-new" }}
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-4 rounded-full hover:opacity-90"
          >
            {user ? "Start your request" : "Login to start"} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function Step({ n, title, text, icon }: { n: string; title: string; text: string; icon: React.ReactNode }) {
  return (
    <div className="ring-1 ring-border rounded-2xl p-5 bg-card animate-reveal">
      <div className="flex items-center justify-between mb-4">
        <span className="font-mono text-xs uppercase tracking-widest text-primary">{n}</span>
        <span className="text-primary">{icon}</span>
      </div>
      <h2 className="font-display text-2xl uppercase leading-tight mb-2">{title}</h2>
      <p className="text-xs text-muted-foreground leading-relaxed">{text}</p>
    </div>
  );
}
