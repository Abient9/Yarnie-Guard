import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  ChevronDown,
  Printer,
  Download,
  MapPin,
  Phone,
  User,
  CreditCard,
  Package as PackageIcon,
  X,
  Clock,
  Check,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatPKR, formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { productImageUrl } from "@/lib/storage";
import { OrderInvoice } from "@/components/admin/order-invoice";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;
type StatusEvent = Tables<"order_status_events">;

export const Route = createFileRoute("/_authenticated/admin/orders")({
  validateSearch: (search: Record<string, unknown>): { open?: string; status?: string } => ({
    open: typeof search.open === "string" ? search.open : undefined,
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: AdminOrders,
});

const STATUSES = ["pending", "confirmed", "in_progress", "shipped", "delivered", "cancelled"] as const;
const PAY_STATUSES = ["unpaid", "awaiting_confirmation", "paid", "refunded"] as const;

const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-sky-100 text-sky-900",
  in_progress: "bg-violet-100 text-violet-900",
  shipped: "bg-blue-100 text-blue-900",
  delivered: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-rose-100 text-rose-900",
};

function AdminOrders() {
  const qc = useQueryClient();
  const { open: openParam, status: statusParam } = Route.useSearch();
  const [expanded, setExpanded] = useState<string | null>(openParam ?? null);
  const [filter, setFilter] = useState<string>(statusParam ?? "all");

  useEffect(() => {
    setFilter(statusParam ?? "all");
  }, [statusParam]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printIds, setPrintIds] = useState<string[] | null>(null);
  const [printMode, setPrintMode] = useState<"print" | "pdf">("print");
  const scrolledRef = useRef<string | null>(null);

  const { data: orders } = useQuery({
    queryKey: ["admin", "orders", filter],
    queryFn: async () => {
      let q = supabase.from("orders").select("*").order("created_at", { ascending: false });
      if (filter !== "all") q = q.eq("status", filter as (typeof STATUSES)[number]);
      const { data } = await q;
      return data ?? [];
    },
  });

  const { data: items } = useQuery({
    queryKey: ["admin", "order-items", expanded],
    enabled: !!expanded,
    queryFn: async () => {
      const { data } = await supabase.from("order_items").select("*").eq("order_id", expanded!);
      return data ?? [];
    },
  });

  const { data: events } = useQuery({
    queryKey: ["admin", "order-events", expanded],
    enabled: !!expanded,
    queryFn: async () => {
      const { data } = await supabase
        .from("order_status_events")
        .select("*")
        .eq("order_id", expanded!)
        .order("created_at", { ascending: true });
      return data ?? [];
    },
  });

  const { data: printOrders } = useQuery({
    queryKey: ["admin", "print-orders", printIds?.join(",")],
    enabled: !!printIds && printIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").in("id", printIds!);
      return data ?? [];
    },
  });

  const { data: printItems } = useQuery({
    queryKey: ["admin", "print-items", printIds?.join(",")],
    enabled: !!printIds && printIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("order_items").select("*").in("order_id", printIds!);
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!printIds || !printOrders || !printItems) return;
    if (printOrders.length !== printIds.length) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      if (printMode === "pdf") {
        const el = document.getElementById("print-area");
        if (el) {
          try {
            const { downloadElementAsPdf } = await import("@/lib/invoice-pdf");
            const name =
              printOrders.length === 1
                ? `invoice-${printOrders[0].order_number}.pdf`
                : `invoices-${printOrders.length}.pdf`;
            await downloadElementAsPdf(el, name);
            toast.success("PDF downloaded");
          } catch (e) {
            toast.error("Failed to generate PDF");
            console.error(e);
          }
        }
      } else {
        window.print();
      }
      setPrintIds(null);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [printIds, printOrders, printItems, printMode]);

  async function updateOrder(id: string, patch: Record<string, string | number | null>) {
    const { error } = await supabase.from("orders").update(patch as never).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Updated");
    qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    qc.invalidateQueries({ queryKey: ["admin", "order-events", id] });
  }

  async function bulkUpdateStatus(status: string) {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const { error } = await supabase.from("orders").update({ status } as never).in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`Updated ${ids.length} order${ids.length > 1 ? "s" : ""}`);
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    ids.forEach((id) => qc.invalidateQueries({ queryKey: ["admin", "order-events", id] }));
  }

  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (!orders) return;
    if (selected.size === orders.length) setSelected(new Set());
    else setSelected(new Set(orders.map((o) => o.id)));
  }

  const allVisibleSelected = !!orders && orders.length > 0 && selected.size === orders.length;

  return (
    <div className="space-y-4 pb-24">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="font-display text-3xl uppercase">Orders</h2>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1 -my-1 px-1 -mx-1">
          <FilterBtn active={filter === "all"} onClick={() => setFilter("all")}>All</FilterBtn>
          {STATUSES.map((s) => (
            <FilterBtn key={s} active={filter === s} onClick={() => setFilter(s)}>
              {s.replace("_", " ")}
            </FilterBtn>
          ))}
        </div>
      </div>

      {orders && orders.length > 0 && (
        <label className="flex items-center gap-2 px-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleSelectAll}
            className="size-4 rounded border-border accent-primary cursor-pointer"
          />
          Select all ({orders.length})
        </label>
      )}

      <div className="space-y-2">
        {orders?.map((o) => (
          <div
            key={o.id}
            ref={(el) => {
              if (el && openParam === o.id && scrolledRef.current !== o.id) {
                scrolledRef.current = o.id;
                el.scrollIntoView({ behavior: "smooth", block: "center" });
              }
            }}
            className={`bg-card ring-1 rounded-2xl overflow-hidden transition-colors ${
              selected.has(o.id) ? "ring-primary" : "ring-border"
            }`}
          >
            <div className="flex items-stretch">
              <label
                className="flex items-center pl-4 pr-2 cursor-pointer"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selected.has(o.id)}
                  onChange={() => toggleSelect(o.id)}
                  className="size-4 rounded border-border accent-primary cursor-pointer"
                />
              </label>
              <button
                onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                className="flex-1 min-w-0 p-4 pl-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-left hover:bg-muted/50 sm:flex sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm truncate">{o.order_number}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {o.shipping_name} · {o.shipping_phone} · {formatDate(o.created_at)}
                  </p>
                </div>
                <ChevronDown className={`size-4 shrink-0 justify-self-end transition-transform sm:order-last ${expanded === o.id ? "rotate-180" : ""}`} />
                <div className="col-span-2 flex items-center gap-2 flex-wrap min-w-0 sm:col-span-1 sm:flex-nowrap sm:gap-3">
                  <span className="font-mono text-sm text-primary shrink-0">{formatPKR(o.total)}</span>
                  <StatusPill status={o.status} />
                </div>
              </button>
            </div>

            {expanded === o.id && (
              <div className="p-4 sm:p-5 border-t border-border space-y-5 animate-fade bg-muted/20">
                <OrderTimeline events={events ?? []} fallbackOrder={o} />

                <section>
                  <SectionLabel icon={<PackageIcon className="size-3.5" />}>
                    Items · {items?.length ?? 0}
                  </SectionLabel>
                  <div className="space-y-2">
                    {items?.map((it) => (
                      <ItemRow key={it.id} item={it} />
                    ))}
                  </div>
                </section>

                <div className="grid md:grid-cols-3 gap-3">
                  <InfoBlock icon={<User className="size-3.5" />} label="Customer">
                    <p className="text-sm font-medium">{o.shipping_name}</p>
                    <a
                      href={`tel:${o.shipping_phone}`}
                      className="text-xs text-muted-foreground flex items-center gap-1 hover:text-primary mt-1"
                    >
                      <Phone className="size-3" /> {o.shipping_phone}
                    </a>
                  </InfoBlock>
                  <InfoBlock icon={<MapPin className="size-3.5" />} label="Shipping address">
                    <p className="text-sm leading-snug">{o.shipping_address}</p>
                    <p className="text-xs text-muted-foreground mt-1">{o.shipping_city}</p>
                  </InfoBlock>
                  <InfoBlock icon={<CreditCard className="size-3.5" />} label="Payment">
                    <p className="text-sm font-medium">
                      {o.payment_method === "cod" ? "Cash on Delivery" : "EasyPaisa"}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize mt-1">
                      {o.payment_status.replace("_", " ")}
                    </p>
                  </InfoBlock>
                </div>

                <div className="bg-background ring-1 ring-border rounded-xl p-4 font-mono text-sm space-y-1">
                  <Row label="Subtotal" value={formatPKR(o.subtotal)} />
                  <Row label="Shipping" value={formatPKR(o.shipping_fee)} />
                  <div className="pt-2 mt-1 border-t border-border flex justify-between">
                    <span className="font-display text-base uppercase">Total</span>
                    <span className="font-display text-base text-primary">{formatPKR(o.total)}</span>
                  </div>
                </div>

                {o.notes && (
                  <div className="bg-accent/10 rounded-xl p-3 border-l-4 border-primary/40">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                      Customer notes
                    </p>
                    <p className="text-sm">{o.notes}</p>
                  </div>
                )}

                <StatusManager order={o} onUpdate={(patch) => updateOrder(o.id, patch)} />

                <div className="flex justify-end gap-2 pt-2 flex-wrap">
                  <button
                    onClick={() => {
                      setPrintMode("pdf");
                      setPrintIds([o.id]);
                    }}
                    className="inline-flex items-center gap-2 bg-background ring-1 ring-border text-foreground font-mono text-xs uppercase tracking-widest px-4 py-2.5 rounded-full hover:bg-accent transition-colors"
                  >
                    <Download className="size-3.5" />
                    Download PDF
                  </button>
                  <button
                    onClick={() => {
                      setPrintMode("print");
                      setPrintIds([o.id]);
                    }}
                    className="inline-flex items-center gap-2 bg-foreground text-background font-mono text-xs uppercase tracking-widest px-4 py-2.5 rounded-full hover:bg-primary transition-colors"
                  >
                    <Printer className="size-3.5" />
                    Print invoice
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {orders && orders.length === 0 && (
          <p className="text-center py-16 text-muted-foreground text-sm border border-dashed border-border rounded-2xl">
            No orders match this filter.
          </p>
        )}
      </div>

      {/* Sticky bulk action bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] print:hidden">
          <div className="flex items-center gap-2 flex-wrap bg-foreground text-background rounded-full px-3 py-2 shadow-2xl ring-1 ring-black/10">
            <span className="font-mono text-xs uppercase tracking-widest pl-2">
              {selected.size} selected
            </span>
            <div className="relative">
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    bulkUpdateStatus(e.target.value);
                    e.target.value = "";
                  }
                }}
                className="appearance-none bg-background text-foreground font-mono text-xs uppercase tracking-widest pl-3 pr-8 py-1.5 rounded-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
                defaultValue=""
              >
                <option value="" disabled>Set status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace("_", " ")}</option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 size-3.5 text-foreground" />
            </div>
            <button
              onClick={() => {
                setPrintMode("pdf");
                setPrintIds(Array.from(selected));
              }}
              className="inline-flex items-center gap-1.5 bg-background text-foreground font-mono text-xs uppercase tracking-widest px-3 py-1.5 rounded-full hover:bg-primary hover:text-background transition-colors"
            >
              <Download className="size-3.5" /> PDF
            </button>
            <button
              onClick={() => {
                setPrintMode("print");
                setPrintIds(Array.from(selected));
              }}
              className="inline-flex items-center gap-1.5 bg-background text-foreground font-mono text-xs uppercase tracking-widest px-3 py-1.5 rounded-full hover:bg-primary hover:text-background transition-colors"
            >
              <Printer className="size-3.5" /> Print
            </button>
            <button
              onClick={() => setSelected(new Set())}
              aria-label="Clear selection"
              className="p-1.5 rounded-full hover:bg-background/10"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Print area */}
      {printIds &&
        printOrders &&
        printItems &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            id="print-area"
            style={{
              position: "fixed",
              left: "-10000px",
              top: 0,
              width: 800,
              background: "#ffffff",
              zIndex: -1,
            }}
          >
            {printOrders.map((po, idx) => (
              <div key={po.id} className={idx < printOrders.length - 1 ? "print-page-break" : ""}>
                <OrderInvoice order={po} items={printItems.filter((i) => i.order_id === po.id)} />
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

function OrderTimeline({ events, fallbackOrder }: { events: StatusEvent[]; fallbackOrder: Order }) {
  const list = events.length > 0
    ? events
    : [{
        id: fallbackOrder.id,
        order_id: fallbackOrder.id,
        status: fallbackOrder.status,
        note: null,
        created_by: null,
        created_at: fallbackOrder.created_at,
      } as StatusEvent];

  return (
    <section>
      <SectionLabel icon={<Clock className="size-3.5" />}>Timeline</SectionLabel>
      <ol className="relative pl-6 space-y-3 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
        {list.map((ev) => {
          const tone = STATUS_TONE[ev.status] ?? "bg-muted text-foreground";
          return (
            <li key={ev.id} className="relative">
              <span
                className={`absolute -left-6 top-1 size-4 rounded-full ring-2 ring-background ${tone}`}
                aria-hidden
              />
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <p className="text-sm font-medium capitalize">{ev.status.replace("_", " ")}</p>
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  {timeAgo(ev.created_at)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">{formatDateTime(ev.created_at)}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ItemRow({ item: it }: { item: OrderItem }) {
  return (
    <div className="flex gap-3 p-3 bg-background rounded-xl ring-1 ring-border">
      <div className="size-16 rounded-lg overflow-hidden bg-muted shrink-0 ring-1 ring-border">
        {it.image_snapshot ? (
          <img
            src={productImageUrl(it.image_snapshot)}
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full grid place-items-center text-muted-foreground">
            <PackageIcon className="size-5" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-display text-base leading-tight truncate">{it.name_snapshot}</p>
        {it.variant_snapshot && (
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-0.5">
            {it.variant_snapshot}
          </p>
        )}
        <p className="font-mono text-xs text-muted-foreground mt-1">
          {formatPKR(it.price_snapshot)} × {it.quantity}
        </p>
      </div>
      <p className="font-mono text-sm text-primary shrink-0 self-center">
        {formatPKR(Number(it.price_snapshot) * it.quantity)}
      </p>
    </div>
  );
}

const STEPPER_STATUSES = ["pending", "confirmed", "in_progress", "shipped", "delivered"] as const;

function StatusManager({
  order,
  onUpdate,
}: {
  order: Order;
  onUpdate: (patch: Record<string, string>) => void;
}) {
  const status = order.status;
  const isCancelled = status === "cancelled";
  const currentIndex = STEPPER_STATUSES.indexOf(status as (typeof STEPPER_STATUSES)[number]);
  const activeIndex = isCancelled ? -1 : currentIndex;
  const progressPct =
    activeIndex <= 0 ? 0 : (activeIndex / (STEPPER_STATUSES.length - 1)) * 100;
  const nextStatus =
    activeIndex >= 0 && activeIndex < STEPPER_STATUSES.length - 1
      ? STEPPER_STATUSES[activeIndex + 1]
      : null;

  function labelFor(s: string) {
    return s.replace("_", " ");
  }

  function handleCancel() {
    if (window.confirm("Cancel this order? This will mark it as cancelled.")) {
      onUpdate({ status: "cancelled" });
    }
  }

  return (
    <div className="pt-4 border-t border-border space-y-6">
      {/* Shipment Lifecycle */}
      <section>
        <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Shipment lifecycle
          </p>
          <span
            className={`font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full ${
              STATUS_TONE[status] ?? "bg-muted"
            }`}
          >
            {labelFor(status)}
          </span>
        </div>

        <div className="overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
          <div className="relative flex items-start justify-between min-w-[420px]">
            {/* progress track */}
            <div className="absolute left-4 right-4 top-4 h-0.5 bg-border" aria-hidden />
            <div
              className="absolute left-4 top-4 h-0.5 bg-foreground transition-all duration-500"
              style={{ width: `calc((100% - 2rem) * ${progressPct / 100})` }}
              aria-hidden
            />

            {STEPPER_STATUSES.map((s, i) => {
              const done = !isCancelled && i < activeIndex;
              const current = !isCancelled && i === activeIndex;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onUpdate({ status: s })}
                  className="relative z-10 flex flex-col items-center gap-2 group flex-1 min-w-0"
                >
                  <span
                    className={`grid place-items-center size-8 rounded-full ring-4 ring-background transition-all ${
                      done
                        ? "bg-foreground text-background shadow-sm"
                        : current
                        ? "bg-background text-foreground border-2 border-foreground shadow-md"
                        : "bg-background text-muted-foreground border-2 border-border group-hover:border-foreground/40"
                    }`}
                  >
                    {done ? (
                      <Check className="size-4" strokeWidth={3} />
                    ) : (
                      <span className="text-[11px] font-bold">{i + 1}</span>
                    )}
                  </span>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-widest text-center whitespace-nowrap ${
                      done || current ? "text-foreground font-semibold" : "text-muted-foreground"
                    }`}
                  >
                    {labelFor(s)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick actions */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {nextStatus && (
            <button
              type="button"
              onClick={() => onUpdate({ status: nextStatus })}
              className="font-mono text-[10px] uppercase tracking-widest bg-foreground text-background px-4 py-2 rounded-full hover:bg-primary transition-colors shadow-sm"
            >
              Mark as {labelFor(nextStatus)}
            </button>
          )}
          {!isCancelled && status !== "delivered" && (
            <button
              type="button"
              onClick={() => onUpdate({ status: "delivered" })}
              className="font-mono text-[10px] uppercase tracking-widest ring-1 ring-border text-foreground px-4 py-2 rounded-full hover:ring-foreground transition-colors"
            >
              Set delivered
            </button>
          )}
          <div className="flex-grow" />
          {isCancelled ? (
            <button
              type="button"
              onClick={() => onUpdate({ status: "pending" })}
              className="font-mono text-[10px] uppercase tracking-widest text-foreground px-3 py-2 rounded-full hover:bg-muted transition-colors"
            >
              Reopen order
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancel}
              className="font-mono text-[10px] uppercase tracking-widest text-rose-700 px-3 py-2 rounded-full hover:bg-rose-50 transition-colors"
            >
              Cancel order
            </button>
          )}
        </div>
      </section>

      {/* Payment Management */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Payment
          </p>
          <span className="font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full bg-muted text-foreground">
            {labelFor(order.payment_status)}
          </span>
        </div>
        <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-full ring-1 ring-border">
          {PAY_STATUSES.map((p) => {
            const active = order.payment_status === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onUpdate({ payment_status: p })}
                className={`flex-1 font-mono text-[10px] uppercase tracking-widest px-3 py-2 rounded-full transition-all whitespace-nowrap ${
                  active
                    ? "bg-background text-foreground shadow-sm ring-1 ring-border font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {labelFor(p)}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}


function FilterBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`font-mono text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-full whitespace-nowrap ${
        active ? "bg-foreground text-background" : "ring-1 ring-border hover:ring-primary"
      }`}
    >
      {children}
    </button>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`font-mono text-[10px] uppercase tracking-widest px-2 py-1 rounded-full whitespace-nowrap ${
        STATUS_TONE[status] ?? "bg-muted"
      }`}
    >
      {status.replace("_", " ")}
    </span>
  );
}

function SectionLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
      {icon} {children}
    </p>
  );
}

function InfoBlock({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="bg-background ring-1 ring-border rounded-xl p-3">
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        {icon} {label}
      </p>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}
