import { Link, useRouterState } from "@tanstack/react-router";
import { ShoppingBag, User as UserIcon, Home, Sparkles, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useCart } from "@/hooks/use-cart";
import { useAuth, useIsAdmin } from "@/hooks/use-auth";
import { guardNavVisible } from "@/lib/guard/access";

export function MobileBottomNav() {
  const { totalItems } = useCart();
  const { user } = useAuth();
  const { data: isAdmin } = useIsAdmin();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isActive = (path: string) =>
    path === "/" ? pathname === "/" : pathname.startsWith(path);

  return (
    <nav
      className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-md z-40 bg-foreground/95 backdrop-blur-lg text-background rounded-full px-3 py-2.5 flex justify-around items-center shadow-tactile ring-1 ring-white/10 md:hidden"
      aria-label="Mobile navigation"
    >
      <NavBtn to="/" active={isActive("/")} label="Home" icon={<Home className="size-5" />} />
      <NavBtn to="/shop" active={isActive("/shop")} label="Shop" icon={<ShoppingBag className="size-5" />} />
      <NavBtn to="/custom-order" active={isActive("/custom-order")} label="Custom" icon={<Sparkles className="size-5" />} />
      {guardNavVisible(isAdmin) && (
        <NavBtn to="/admin/guard" active={isActive("/admin/guard")} label="Guard" icon={<ShieldCheck className="size-5" />} />
      )}
      <NavBtn
        to={user ? "/account" : "/auth"}
        active={isActive("/account") || isActive("/auth")}
        label={user ? "Account" : "Login"}
        icon={<UserIcon className="size-5" />}
      />
      <NavBtn
        to="/cart"
        active={isActive("/cart")}
        label="Cart"
        icon={
          <div className="relative">
            <ShoppingBag className="size-5" />
            <AnimatePresence mode="popLayout">
              {totalItems > 0 && (
                <motion.span
                  key={totalItems}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 22 }}
                  className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-[9px] font-mono font-bold rounded-full size-4 grid place-items-center ring-2 ring-foreground"
                >
                  {totalItems}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        }
      />
    </nav>
  );
}

function NavBtn({
  to,
  active,
  label,
  icon,
}: {
  to: string;
  active: boolean;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`relative flex flex-col items-center justify-center gap-0.5 min-w-11 min-h-11 px-3 py-2 rounded-full transition-colors ${
        active ? "text-primary-foreground" : "opacity-70 hover:opacity-100"
      }`}
    >
      {active && (
        <motion.span
          layoutId="mobileNavPill"
          className="absolute inset-0 bg-primary rounded-full -z-10"
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
        />
      )}
      <motion.span
        whileTap={{ scale: 0.85 }}
        transition={{ type: "spring", stiffness: 500, damping: 20 }}
        className="flex flex-col items-center gap-0.5"
      >
        {icon}
        <span className="text-[9px] font-mono uppercase tracking-tighter">{label}</span>
      </motion.span>
    </Link>
  );
}
