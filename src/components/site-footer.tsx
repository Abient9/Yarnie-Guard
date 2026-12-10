import { Link } from "@tanstack/react-router";
import { Instagram, Mail, MapPin, Heart } from "lucide-react";
import logoAsset from "@/assets/logo-round.jpeg";
import { useIsAdmin } from "@/hooks/use-auth";
import { guardNavVisible } from "@/lib/guard/access";

export function SiteFooter() {
  const { data: isAdmin } = useIsAdmin();
  return (
    <footer className="mt-20 border-t border-border bg-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 grid gap-10 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            <img
              src={logoAsset}
              alt="Yarn Sisters logo"
              className="size-14 rounded-full ring-1 ring-border shadow-soft object-cover"
            />
            <Link to="/" className="font-display text-3xl leading-none">
              YARN <span className="text-primary-deep">SISTERS</span>
            </Link>
          </div>
          <p className="font-script text-2xl text-primary-deep mt-3">crocheting our way, together.</p>
          <p className="text-sm text-muted-foreground mt-4 max-w-sm">
            Sister-made crochet from Pakistan. Every stitch is a small act of patience —
            and Yarnie, our assistant, guards the store while she helps you shop.
          </p>
        </div>

        <div>
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
            Explore
          </h2>
          <ul className="space-y-2 text-sm">
            <li><Link to="/shop" className="hover:text-primary transition-colors">Shop</Link></li>
            <li><Link to="/custom-order" className="hover:text-primary transition-colors">Custom orders</Link></li>
            {guardNavVisible(isAdmin) && (
              <li><Link to="/admin/guard" className="hover:text-primary transition-colors">Yarnie Guard</Link></li>
            )}
            <li><Link to="/cart" className="hover:text-primary transition-colors">Cart</Link></li>
            <li><Link to="/account" className="hover:text-primary transition-colors">My account</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
            Reach us
          </h2>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <MapPin className="size-3.5 text-primary" /> Pakistan-wide shipping
            </li>
            <li className="flex items-center gap-2">
              <Mail className="size-3.5 text-primary" /> EasyPaisa: 0310-5049842
            </li>
            <li className="flex items-center gap-2">
              <Instagram className="size-3.5 text-primary" /> @yarnsisters
            </li>
          </ul>
        </div>
      </div>

      <div className="thread-divider mx-4 sm:mx-6" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row justify-between items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
        <p>© {new Date().getFullYear()} Yarn Sisters</p>
        <p className="flex items-center gap-1.5">
          Woven with <Heart className="size-3 text-primary fill-primary" /> in Pakistan
        </p>
      </div>
    </footer>
  );
}
