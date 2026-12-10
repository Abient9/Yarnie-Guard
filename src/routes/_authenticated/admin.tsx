import { createFileRoute, Outlet, redirect, Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Package, ShoppingBag, Sparkles, Settings, Tags, Bot, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    // Reuse the user from the parent _authenticated gate — no second getUser() round-trip.
    const user = (context as { user?: { id: string } }).user;
    if (!user) throw redirect({ to: "/auth", search: { redirect: location.pathname } });

    // Cache the admin-role check for 5 min so tab-switching inside /admin is instant.
    const isAdmin = await context.queryClient.ensureQueryData({
      queryKey: ["is-admin", user.id],
      staleTime: 5 * 60_000,
      queryFn: async () => {
        const { data } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("role", "admin")
          .maybeSingle();
        return !!data;
      },
    });
    if (!isAdmin) throw redirect({ to: "/" });
  },
  component: AdminLayout,
});


const NAV: Array<{ to: string; label: string; icon: typeof LayoutDashboard; exact?: boolean }> = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/categories", label: "Categories", icon: Tags },
  { to: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { to: "/admin/custom-orders", label: "Custom", icon: Sparkles },
  { to: "/admin/ai-studio", label: "AI Studio", icon: Bot },
  { to: "/admin/guard", label: "Guard", icon: ShieldCheck },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

function AdminLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Admin</p>
          <h1 className="font-display text-4xl uppercase">Yarn Sisters Studio</h1>
        </div>
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto pt-2 pb-3 mb-6 border-b border-border no-scrollbar">
        {NAV.map((item) => {
          const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to as "/admin"}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-mono text-[10px] uppercase tracking-widest whitespace-nowrap transition-all ${
                active
                  ? "bg-foreground text-background"
                  : "ring-1 ring-border hover:ring-primary hover:text-primary"
              }`}
            >
              <Icon className="size-3.5" /> {item.label}
            </Link>
          );
        })}
      </nav>

      <Outlet />
    </div>
  );
}
