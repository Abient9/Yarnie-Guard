import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Clock, Package, ShoppingBag, Sparkles, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatPKR, formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: Dashboard,
});

type CustomStatus = "pending" | "quoted" | "accepted" | "in_progress" | "completed" | "declined" | "cancelled";
type OrderStatus = "pending" | "confirmed" | "in_progress" | "shipped" | "delivered" | "cancelled";

function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => {
      const [orders, products, customPending, customRecent, revenue, totalCount, pendingCount, deliveredCount] = await Promise.all([
        supabase.from("orders").select("id, status, total, created_at, order_number, shipping_name").order("created_at", { ascending: false }).limit(8),
        supabase.from("products").select("id", { count: "exact", head: true }),
        supabase.from("custom_orders").select("id").eq("status", "pending"),
        supabase.from("custom_orders").select("id, request_number, contact_name, status, created_at, budget, quoted_price").order("created_at", { ascending: false }).limit(8),
        supabase.from("orders").select("total").in("status", ["confirmed", "in_progress", "shipped", "delivered"]),
        supabase.from("orders").select("id", { count: "exact", head: true }),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "delivered"),
      ]);
      const totalRevenue = (revenue.data ?? []).reduce((s, o) => s + Number(o.total), 0);
      return {
        orders: orders.data ?? [],
        customs: customRecent.data ?? [],
        totalOrders: totalCount.count ?? 0,
        pendingOrders: pendingCount.count ?? 0,
        deliveredOrders: deliveredCount.count ?? 0,
        productCount: products.count ?? 0,
        pendingCustomOrders: (customPending.data ?? []).length,
        totalRevenue,
      };
    },
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat icon={<ShoppingBag className="size-4" />} label="Total orders" value={stats?.totalOrders ?? 0} to="/admin/orders" />
        <Stat icon={<Clock className="size-4" />} label="Pending" value={stats?.pendingOrders ?? 0} to="/admin/orders" search={{ status: "pending" }} />
        <Stat icon={<CheckCircle2 className="size-4" />} label="Delivered" value={stats?.deliveredOrders ?? 0} to="/admin/orders" search={{ status: "delivered" }} />
        <Stat icon={<Sparkles className="size-4" />} label="New requests" value={stats?.pendingCustomOrders ?? 0} to="/admin/custom-orders" search={{ status: "pending" }} />
        <Stat icon={<Package className="size-4" />} label="Products" value={stats?.productCount ?? 0} to="/admin/products" />
        <Stat icon={<TrendingUp className="size-4" />} label="Revenue" value={stats ? formatPKR(stats.totalRevenue) : "N/A"} to="/admin/orders" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent orders */}
        <section className="bg-card ring-1 ring-border rounded-2xl p-6 flex flex-col">
          <PanelHeader title="Recent orders" to="/admin/orders" />
          {stats && stats.orders.length > 0 ? (
            <div className="divide-y divide-border">
              {stats.orders.map((o) => (
                <Link
                  key={o.id}
                  to="/admin/orders"
                  search={{ open: o.id }}
                  className="py-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 -mx-2 rounded-lg hover:bg-accent/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="font-mono text-sm truncate">{o.order_number}</p>
                      <OrderStatusPill status={o.status as OrderStatus} />
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {o.shipping_name} · {formatDate(o.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm text-primary">{formatPKR(o.total)}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No orders yet.</p>
          )}
        </section>

        {/* Recent custom requests */}
        <section className="bg-card ring-1 ring-border rounded-2xl p-6 flex flex-col">
          <PanelHeader title="Recent custom requests" to="/admin/custom-orders" />
          {stats && stats.customs.length > 0 ? (
            <div className="divide-y divide-border">
              {stats.customs.map((c) => {
                const priceLabel = c.quoted_price
                  ? formatPKR(c.quoted_price)
                  : c.budget
                    ? `~${formatPKR(c.budget)}`
                    : "N/A";
                return (
                  <Link
                    key={c.id}
                    to="/admin/custom-orders"
                    className="py-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 -mx-2 rounded-lg hover:bg-accent/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="font-mono text-sm truncate">{c.request_number}</p>
                        <CustomStatusPill status={c.status as CustomStatus} />
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {c.contact_name} · {formatDate(c.created_at)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm text-primary">{priceLabel}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No custom requests yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function PanelHeader({ title, to }: { title: string; to: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="font-display text-2xl uppercase">{title}</h2>
      <Link
        to={to}
        className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-primary inline-flex items-center gap-1"
      >
        View all <ArrowRight className="size-3" />
      </Link>
    </div>
  );
}

function CustomStatusPill({ status }: { status: CustomStatus }) {
  const tones: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    quoted: "bg-blue-100 text-blue-800",
    accepted: "bg-emerald-100 text-emerald-800",
    in_progress: "bg-indigo-100 text-indigo-800",
    completed: "bg-emerald-100 text-emerald-800",
    declined: "bg-muted text-muted-foreground",
    cancelled: "bg-muted text-muted-foreground",
  };
  const cls = tones[status] ?? "bg-muted text-muted-foreground";
  return (
    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

function OrderStatusPill({ status }: { status: OrderStatus }) {
  const tones: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    confirmed: "bg-blue-100 text-blue-800",
    in_progress: "bg-indigo-100 text-indigo-800",
    shipped: "bg-sky-100 text-sky-800",
    delivered: "bg-emerald-100 text-emerald-800",
    cancelled: "bg-muted text-muted-foreground",
  };
  const cls = tones[status] ?? "bg-muted text-muted-foreground";
  return (
    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

function Stat({
  icon,
  label,
  value,
  to,
  search,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  to?: string;
  search?: Record<string, string>;
}) {
  const content = (
    <>
      <div className="flex items-center gap-2 text-primary mb-2">
        {icon}
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      </div>
      <p className="font-display text-2xl truncate">{value}</p>
    </>
  );
  if (to) {
    return (
      <Link
        to={to}
        search={search as never}
        className="block p-4 bg-card ring-1 ring-border rounded-2xl hover:ring-primary hover:bg-accent/30 transition-colors"
      >
        {content}
      </Link>
    );
  }
  return <div className="p-4 bg-card ring-1 ring-border rounded-2xl">{content}</div>;
}

