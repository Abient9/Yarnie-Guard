import { Link } from "@tanstack/react-router";
import { ShoppingBag, User as UserIcon, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useCart } from "@/hooks/use-cart";
import { useAuth, useIsAdmin } from "@/hooks/use-auth";
import { NotificationBell } from "@/components/notification-bell";
import { guardNavVisible } from "@/lib/guard/access";
import logoAsset from "@/assets/logo-round.jpeg";

export function SiteHeader() {
  const { totalItems } = useCart();
  const { user } = useAuth();
  const { data: isAdmin } = useIsAdmin();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 transition-all duration-300 ${
        scrolled
          ? "bg-background/90 backdrop-blur-xl border-b border-border shadow-soft"
          : "bg-background/60 backdrop-blur-md border-b border-transparent"
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <img
            src={logoAsset}
            alt="Yarn Sisters logo"
            width={40}
            height={40}
            decoding="async"
            className="size-10 rounded-full ring-1 ring-border shadow-soft object-cover"
          />
          <span className="font-display text-2xl leading-none tracking-tight text-foreground">
            YARN <span className="text-primary-deep">SISTERS</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 font-mono text-xs uppercase tracking-widest">
          <HeaderLink to="/" exact>Home</HeaderLink>
          <HeaderLink to="/shop">Shop</HeaderLink>
          <HeaderLink to="/custom-order">Custom</HeaderLink>
          {guardNavVisible(isAdmin) && <HeaderLink to="/admin/guard">Guard</HeaderLink>}
          {user && <HeaderLink to="/account">Account</HeaderLink>}
          {isAdmin && (
            <Link
              to="/admin"
              activeProps={{ className: "text-primary" }}
              className="hover:text-primary transition-colors flex items-center gap-1"
            >
              <ShieldCheck className="size-3.5" /> Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {!user && (
            <Link
              to="/auth"
              className="hidden md:inline-flex items-center gap-1.5 px-3 min-h-11 text-xs font-mono uppercase tracking-widest hover:text-primary transition-colors"
            >
              <UserIcon className="size-4" /> Login
            </Link>
          )}
          {user && <NotificationBell />}
          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Admin dashboard"
              className="md:hidden inline-flex items-center justify-center min-h-11 min-w-11 rounded-full ring-1 ring-border hover:ring-primary hover:text-primary hover:-translate-y-0.5 transition-all"
            >
              <ShieldCheck className="size-4" />
            </Link>
          )}
          <Link
            to="/cart"
            aria-label="Cart"
            className="relative inline-flex items-center gap-2 px-4 min-h-11 rounded-full ring-1 ring-border hover:ring-primary hover:shadow-soft hover:-translate-y-0.5 transition-all"
          >
            <ShoppingBag className="size-4" />
            <AnimatePresence mode="popLayout">
              {totalItems > 0 && (
                <motion.span
                  key={totalItems}
                  initial={{ scale: 0.4, opacity: 0, y: -2 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 22 }}
                  className="font-mono text-xs tabular-nums"
                >
                  {totalItems}
                </motion.span>
              )}
            </AnimatePresence>
          </Link>
        </div>
      </div>
    </header>
  );
}

function HeaderLink({
  to,
  exact,
  children,
}: {
  to: string;
  exact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      activeOptions={exact ? { exact: true } : undefined}
      activeProps={{ className: "text-primary" }}
      className="relative hover:text-primary transition-colors after:absolute after:left-0 after:-bottom-1.5 after:h-px after:w-0 after:bg-primary after:transition-all hover:after:w-full"
    >
      {children}
    </Link>
  );
}
