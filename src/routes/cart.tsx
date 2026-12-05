import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2, ArrowRight, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useCart } from "@/hooks/use-cart";
import { productImageUrl } from "@/lib/storage";
import { formatPKR } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [{ title: "Cart | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: CartPage,
});

function CartPage() {
  const { items, subtotal, cart, hydrated } = useCart();
  const { user } = useAuth();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10">
      <h1 className="font-display text-4xl sm:text-5xl uppercase mb-8 animate-reveal">Your Cart</h1>

      <AnimatePresence mode="wait" initial={false}>
        {!hydrated ? (
          <motion.div
            key="cart-skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="grid lg:grid-cols-[1fr_320px] gap-8"
            aria-hidden="true"
          >
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div key={i} className="flex gap-4 p-3 sm:p-4 bg-card ring-1 ring-border rounded-2xl">
                  <div className="size-20 sm:size-24 rounded-xl skeleton-shimmer" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                    <div className="h-3 w-1/3 rounded skeleton-shimmer" />
                    <div className="h-8 w-24 rounded-full skeleton-shimmer mt-3" />
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-foreground/90 p-6 rounded-2xl h-fit space-y-3">
              <div className="h-6 w-24 rounded skeleton-shimmer opacity-40" />
              <div className="h-4 w-full rounded skeleton-shimmer opacity-30" />
              <div className="h-4 w-full rounded skeleton-shimmer opacity-30" />
              <div className="h-8 w-1/2 rounded skeleton-shimmer opacity-40 mt-4" />
              <div className="h-12 w-full rounded-full skeleton-shimmer opacity-40 mt-4" />
            </div>
          </motion.div>
        ) : items.length === 0 ? (
          <motion.div
            key="cart-empty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="text-center py-24 border border-dashed border-border rounded-2xl"
          >
            <ShoppingBag className="size-10 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground text-sm mb-6">Your cart is empty.</p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-3 rounded-full hover:opacity-90"
            >
              Browse shop <ArrowRight className="size-4" />
            </Link>
          </motion.div>
        ) : (
          <motion.div
            key="cart-full"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="grid lg:grid-cols-[1fr_320px] gap-8"
          >
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.div
                  key={`${item.productId}-${item.variantId ?? ""}`}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20, scale: 0.96 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="flex gap-4 p-3 sm:p-4 bg-card ring-1 ring-border rounded-2xl"
                >
                  <div className="size-20 sm:size-24 rounded-xl overflow-hidden bg-muted shrink-0">
                    {item.image ? (
                      <img src={productImageUrl(item.image)} alt="" loading="lazy" decoding="async" width={96} height={96} className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link
                      to="/shop/$slug"
                      params={{ slug: item.slug }}
                      className="font-display text-lg leading-tight block truncate hover:text-primary"
                    >
                      {item.name}
                    </Link>
                    {item.variantLabel && (
                      <p className="font-mono text-[10px] uppercase text-muted-foreground mt-1">
                        {item.variantLabel}
                      </p>
                    )}
                    <p className="font-mono text-sm text-primary mt-1">{formatPKR(item.price)}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center ring-1 ring-border rounded-full">
                        <button
                          onClick={() =>
                            cart.updateQty(item.productId, item.variantId, item.quantity - 1)
                          }
                          className="h-11 w-11 grid place-items-center rounded-l-full hover:bg-muted transition-colors text-base"
                          aria-label="Decrease"
                        >
                          −
                        </button>
                        <span className="w-10 text-center font-mono text-xs tabular-nums">{item.quantity}</span>
                        <button
                          onClick={() =>
                            cart.updateQty(item.productId, item.variantId, item.quantity + 1)
                          }
                          className="h-11 w-11 grid place-items-center rounded-r-full hover:bg-muted transition-colors text-base"
                          aria-label="Increase"
                        >
                          +
                        </button>
                      </div>
                      <motion.button
                        whileTap={{ scale: 0.9 }}
                        onClick={() => cart.remove(item.productId, item.variantId)}
                        className="h-11 w-11 grid place-items-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
                        aria-label="Remove"
                      >
                        <Trash2 className="size-4" />
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <aside className="bg-foreground text-background p-6 rounded-2xl h-fit sticky top-20 animate-reveal">
            <h2 className="font-display text-2xl uppercase mb-4">Summary</h2>
            <div className="space-y-2 font-mono text-sm mb-4">
              <div className="flex justify-between">
                <span className="opacity-70">Subtotal</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={subtotal}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="tabular-nums"
                  >
                    {formatPKR(subtotal)}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="flex justify-between opacity-70 text-xs">
                <span>Shipping</span>
                <span>Calculated at checkout</span>
              </div>
            </div>
            <div className="flex justify-between font-display text-2xl mb-6 pt-4 border-t border-background/20">
              <span>Total</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={subtotal}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="text-primary tabular-nums"
                >
                  {formatPKR(subtotal)}
                </motion.span>
              </AnimatePresence>
            </div>
            {user ? (
              <Link
                to="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-4 rounded-full hover:opacity-90"
              >
                Checkout <ArrowRight className="size-4" />
              </Link>
            ) : (
              <Link
                to="/auth"
                search={{ redirect: "/checkout" }}
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-4 rounded-full hover:opacity-90"
              >
                Login to checkout <ArrowRight className="size-4" />
              </Link>
            )}
          </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
