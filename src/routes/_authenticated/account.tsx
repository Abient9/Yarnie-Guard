import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { LogOut, Package, Sparkles, User as UserIcon, ChevronRight, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsAdmin } from "@/hooks/use-auth";
import { formatPKR, formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [{ title: "My Account | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: AccountPage,
});

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  in_progress: "In progress",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  quoted: "Quote ready",
  approved: "Approved",
  rejected: "Rejected",
  completed: "Completed",
};

function AccountPage() {
  const { user } = useAuth();
  const { data: isAdmin } = useIsAdmin();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();
      return data;
    },
  });

  const { data: orders } = useQuery({
    queryKey: ["orders", "mine", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("orders")
        .select("id, order_number, status, total, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: customOrders } = useQuery({
    queryKey: ["custom-orders", "mine", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("custom_orders")
        .select("id, request_number, status, quoted_price, description, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  async function signOut() {
    await supabase.auth.signOut();
    toast.success("Signed out");
    window.location.href = "/";
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-16">
      <div className="flex items-start justify-between gap-4 mb-8 animate-reveal">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary mb-2">Welcome</p>
          <h1 className="font-display text-4xl sm:text-5xl uppercase">
            {profile?.full_name || "Friend"}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">{user?.email}</p>
        </div>
        <button
          onClick={signOut}
          className="inline-flex items-center gap-2 ring-1 ring-border rounded-full px-4 py-2 font-mono text-xs uppercase tracking-widest hover:ring-destructive hover:text-destructive"
        >
          <LogOut className="size-4" /> Sign out
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-3 mb-10">
        <StatCard icon={<Package className="size-4" />} label="Orders" value={orders?.length ?? 0} />
        <StatCard icon={<Sparkles className="size-4" />} label="Custom requests" value={customOrders?.length ?? 0} />
        <StatCard icon={<UserIcon className="size-4" />} label="Member since" value={profile ? formatDate(profile.created_at) : "N/A"} />
      </div>

      {isAdmin && (
        <Link
          to="/admin"
          className="flex items-center justify-between gap-4 p-4 mb-10 bg-foreground text-background rounded-2xl hover:opacity-90 transition-opacity"
        >
          <div className="flex items-center gap-3">
            <ShieldCheck className="size-5 text-accent" />
            <div>
              <p className="font-display text-xl uppercase leading-none">Admin Dashboard</p>
              <p className="font-mono text-[10px] uppercase tracking-widest opacity-70 mt-1">Manage store</p>
            </div>
          </div>
          <ChevronRight className="size-4" />
        </Link>
      )}

      {/* Orders */}
      <section className="mb-10">
        <h2 className="font-display text-3xl uppercase mb-4 border-b border-border pb-2">
          Your Orders
        </h2>
        {orders && orders.length > 0 ? (
          <div className="space-y-2">
            {orders.map((o) => (
              <Link
                key={o.id}
                to="/orders/$orderId"
                params={{ orderId: o.id }}
                className="flex items-center justify-between gap-4 p-4 bg-card ring-1 ring-border rounded-2xl hover:ring-primary transition-all"
              >
                <div className="min-w-0">
                  <p className="font-display text-xl">{o.order_number}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(o.created_at)}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm text-primary">{formatPKR(o.total)}</p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    {STATUS_LABEL[o.status]}
                  </p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground shrink-0" />
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            text="No orders yet."
            cta={{ label: "Shop now", to: "/shop" }}
          />
        )}
      </section>

      {/* Custom orders */}
      <section>
        <div className="flex justify-between items-center border-b border-border pb-2 mb-4">
          <h2 className="font-display text-3xl uppercase">Custom Requests</h2>
          <Link
            to="/custom-order-new"
            className="font-mono text-xs uppercase tracking-widest text-primary hover:underline"
          >
            + New request
          </Link>
        </div>
        {customOrders && customOrders.length > 0 ? (
          <div className="space-y-2">
            {customOrders.map((co) => (
              <Link
                key={co.id}
                to="/custom-orders/$requestId"
                params={{ requestId: co.id }}
                className="block p-4 bg-card ring-1 ring-border rounded-2xl hover:ring-primary hover:shadow-soft transition-all"
              >
                <div className="flex justify-between items-start gap-4 mb-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xl">{co.request_number}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(co.created_at)}</p>
                  </div>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-widest px-2 py-1 rounded-full shrink-0 ${
                      co.status === "quoted"
                        ? "bg-accent text-accent-foreground"
                        : co.status === "completed"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {STATUS_LABEL[co.status]}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground line-clamp-2">{co.description}</p>
                {co.quoted_price && (
                  <p className="mt-2 font-mono text-sm text-primary">
                    Quote: {formatPKR(co.quoted_price)}
                  </p>
                )}
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            text="No custom requests yet."
            cta={{ label: "Start a custom order", to: "/custom-order-new" }}
          />
        )}
      </section>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="p-4 bg-card ring-1 ring-border rounded-2xl">
      <div className="flex items-center gap-2 text-primary mb-2">
        {icon}
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      </div>
      <p className="font-display text-2xl">{value}</p>
    </div>
  );
}

function EmptyState({ text, cta }: { text: string; cta: { label: string; to: string } }) {
  return (
    <div className="border border-dashed border-border rounded-2xl p-8 text-center">
      <p className="text-muted-foreground text-sm mb-4">{text}</p>
      <Link
        to={cta.to}
        className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-primary hover:underline"
      >
        {cta.label} →
      </Link>
    </div>
  );
}
