import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { ArrowLeft, CheckCircle2, Package, Truck, Home } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { productImageUrl } from "@/lib/storage";
import { formatPKR, formatDate } from "@/lib/format";
import { useNotifications } from "@/hooks/use-notifications";

export const Route = createFileRoute("/_authenticated/orders/$orderId")({
  head: () => ({
    meta: [{ title: "Order | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: OrderPage,
});

const STATUS_STEPS = [
  { key: "pending", label: "Pending", icon: CheckCircle2 },
  { key: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { key: "in_progress", label: "In progress", icon: Package },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: Home },
] as const;

function OrderPage() {
  const { orderId } = Route.useParams();
  const { items: notifs, markAsRead } = useNotifications();

  useEffect(() => {
    const unread = notifs.filter((n) => n.order_id === orderId && !n.read_at).map((n) => n.id);
    if (unread.length > 0) markAsRead.mutate(unread);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, notifs.length]);


  const { data, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: async () => {
      const { data: order, error } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();
      if (error || !order) throw notFound();
      const { data: items } = await supabase
        .from("order_items")
        .select("*")
        .eq("order_id", orderId);
      return { order, items: items ?? [] };
    },
  });

  if (isLoading) {
    return <div className="max-w-3xl mx-auto px-4 py-24 text-center text-muted-foreground">Loading...</div>;
  }
  if (!data) return null;

  const { order, items } = data;
  const currentStepIndex = STATUS_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "cancelled";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <Link
        to="/account"
        className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-primary mb-6"
      >
        <ArrowLeft className="size-4" /> My account
      </Link>

      <div className="animate-reveal">
        <p className="font-mono text-xs uppercase tracking-widest text-primary mb-2">
          Order {order.order_number}
        </p>
        <h1 className="font-display text-5xl uppercase mb-2">Thank you!</h1>
        <p className="text-muted-foreground">Placed on {formatDate(order.created_at)}</p>
      </div>

      {/* Status */}
      {!isCancelled ? (
        <section className="mt-8 bg-foreground text-background rounded-2xl p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest opacity-70 mb-4">Tracking</p>
          <div className="space-y-4">
            {STATUS_STEPS.map((step, i) => {
              const active = i <= currentStepIndex;
              const Icon = step.icon;
              return (
                <div key={step.key} className="flex items-start gap-4">
                  <div
                    className={`size-8 rounded-full grid place-items-center shrink-0 ${
                      active ? "bg-primary text-primary-foreground" : "bg-background/10 text-background/40"
                    }`}
                  >
                    <Icon className="size-4" />
                  </div>
                  <div className="flex-1 pt-1">
                    <p className={`font-display text-lg uppercase ${active ? "" : "opacity-40"}`}>
                      {step.label}
                    </p>
                    {i === currentStepIndex && (
                      <p className="text-xs opacity-70 mt-0.5">Current status</p>
                    )}
                  </div>
                  {i < STATUS_STEPS.length - 1 && (
                    <div
                      className={`absolute ml-4 mt-8 w-px h-6 ${
                        active && i < currentStepIndex ? "bg-primary" : "bg-background/10"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="mt-8 bg-destructive/10 text-destructive rounded-2xl p-6">
          <p className="font-display text-2xl uppercase">Order cancelled</p>
          {order.admin_notes && <p className="text-sm mt-2">{order.admin_notes}</p>}
        </section>
      )}

      {/* Payment info */}
      {order.payment_method === "easypaisa" && order.payment_status !== "paid" && (
        <section className="mt-6 bg-accent/20 rounded-2xl p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Payment pending
          </p>
          <p className="text-sm">
            Send <span className="font-mono text-primary">{formatPKR(order.total)}</span> to our EasyPaisa
            number, then WhatsApp the screenshot with order # {order.order_number}.
          </p>
        </section>
      )}

      {/* Items */}
      <section className="mt-8">
        <h2 className="font-display text-2xl uppercase mb-4">Items</h2>
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex gap-4 p-4 bg-card ring-1 ring-border rounded-2xl">
              <div className="size-16 rounded-lg overflow-hidden bg-muted shrink-0">
                {item.image_snapshot ? (
                  <img
                    src={productImageUrl(item.image_snapshot)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />

                ) : null}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-display text-lg truncate">{item.name_snapshot}</p>
                {item.variant_snapshot && (
                  <p className="font-mono text-[10px] uppercase text-muted-foreground">
                    {item.variant_snapshot}
                  </p>
                )}
                <p className="font-mono text-xs text-muted-foreground mt-1">
                  {formatPKR(item.price_snapshot)} × {item.quantity}
                </p>
              </div>
              <p className="font-mono text-sm text-primary shrink-0">
                {formatPKR(Number(item.price_snapshot) * item.quantity)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Totals */}
      <section className="mt-6 bg-card ring-1 ring-border rounded-2xl p-6 font-mono text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span>{formatPKR(order.subtotal)}</span>
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-muted-foreground">Shipping</span>
          <span>{formatPKR(order.shipping_fee)}</span>
        </div>
        <div className="flex justify-between mt-3 pt-3 border-t border-border font-display text-2xl">
          <span>Total</span>
          <span className="text-primary">{formatPKR(order.total)}</span>
        </div>
      </section>

      {/* Shipping */}
      <section className="mt-6 bg-card ring-1 ring-border rounded-2xl p-6">
        <h2 className="font-display text-xl uppercase mb-2">Shipping to</h2>
        <p className="text-sm">{order.shipping_name}</p>
        <p className="text-sm text-muted-foreground">{order.shipping_phone}</p>
        <p className="text-sm text-muted-foreground mt-2">
          {order.shipping_address}, {order.shipping_city}
        </p>
      </section>
    </div>
  );
}
