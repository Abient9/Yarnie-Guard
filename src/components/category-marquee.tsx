import { Link } from "@tanstack/react-router";

type Category = { id: string; name: string; slug: string };

export function CategoryMarquee({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  // Duplicate for seamless loop
  const loop = [...categories, ...categories];

  return (
    <div className="relative marquee-mask overflow-hidden">
      <div
        className="group flex w-max animate-marquee gap-3 sm:gap-4"
        style={
          {
            ["--marquee-duration" as string]:
              categories.length > 6 ? "50s" : "35s",
          } as React.CSSProperties
        }
        onMouseEnter={(e) =>
          (e.currentTarget.style.animationPlayState = "paused")
        }
        onMouseLeave={(e) =>
          (e.currentTarget.style.animationPlayState = "running")
        }
      >
        {loop.map((cat, i) => (
          <Link
            key={`${cat.id}-${i}`}
            to="/shop"
            search={{ category: cat.slug }}
            aria-label={`Shop ${cat.name}`}
            className="group/card shrink-0 w-[160px] sm:w-[200px] md:w-[220px] aspect-[4/5] rounded-2xl ring-1 ring-border bg-card grid place-items-center relative overflow-hidden hover:ring-primary hover:-translate-y-1 hover:shadow-tactile transition-all"
          >
            <div className="absolute inset-0 bg-gradient-warm opacity-0 group-hover/card:opacity-100 transition-opacity" />
            <span className="absolute top-3 left-3 size-1.5 rounded-full bg-primary/60 group-hover/card:bg-primary-foreground" />
            <span className="relative font-display text-xl sm:text-2xl md:text-3xl uppercase text-center px-3 leading-tight group-hover/card:text-primary-foreground">
              {cat.name}
            </span>
            <span className="absolute bottom-3 right-3 font-mono text-[9px] uppercase tracking-widest text-muted-foreground group-hover/card:text-primary-foreground/80">
              Shop →
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
