import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { productImageUrl } from "@/lib/storage";
import { formatPKR } from "@/lib/format";

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  price: number | string;
  images: string[];
  is_featured?: boolean;
  stock?: number;
};

export function ProductCard({ product, delay = 0 }: { product: ProductCardData; delay?: number }) {
  const img = product.images?.[0];
  const soldOut = product.stock === 0;
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay: delay / 1000 }}
      whileHover={reduce ? undefined : { y: -4 }}
    >
      <Link
        to="/shop/$slug"
        params={{ slug: product.slug }}
        className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="relative aspect-[3/4] mb-3 overflow-hidden rounded-2xl bg-muted ring-1 ring-border transition-all duration-300 group-hover:shadow-tactile group-hover:ring-primary/40">
          {img ? (
            <motion.img
              src={productImageUrl(img)}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={600}
              height={800}
              className="w-full h-full object-cover"
              whileHover={reduce ? undefined : { scale: 1.06 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            />
          ) : (
            <div className="w-full h-full grid place-items-center skeleton-shimmer">
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                No image
              </span>
            </div>
          )}
          {product.is_featured && !soldOut && (
            <div className="absolute top-2.5 right-2.5 bg-background/95 backdrop-blur px-2.5 py-1 rounded-full shadow-soft">
              <span className="font-mono text-[10px] uppercase tracking-widest text-primary">
                ★ New
              </span>
            </div>
          )}
          {soldOut && (
            <div className="absolute inset-0 bg-foreground/60 backdrop-blur-[2px] grid place-items-center">
              <span className="font-mono text-[10px] uppercase tracking-widest text-background bg-foreground px-3 py-1.5 rounded-full">
                Sold out
              </span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-foreground/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          {!soldOut && (
            <span className="absolute left-1/2 -translate-x-1/2 bottom-3 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 font-mono text-[10px] uppercase tracking-widest bg-background text-foreground px-3.5 py-1.5 rounded-full shadow-tactile whitespace-nowrap">
              View piece →
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-3 px-0.5">
          <p className="font-display text-xl leading-none group-hover:text-primary transition-colors truncate">
            {product.name}
          </p>
          <p className="font-mono text-xs font-medium text-primary-deep tabular-nums shrink-0">
            {formatPKR(product.price)}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}
