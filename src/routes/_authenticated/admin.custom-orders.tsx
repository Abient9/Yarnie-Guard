import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  ChevronDown,
  Clock,
  User,
  Phone,
  FileText,
  ImageIcon,
  Sparkles,
  X,
  Check,
  Printer,
  Download,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatPKR, formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { customOrderRefUrl } from "@/lib/storage";
import { CustomOrderInvoice } from "@/components/admin/custom-order-invoice";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/admin/custom-orders")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: AdminCustomOrders,
});

const STATUSES = [
  "pending",
  "quoted",
  "approved",
  "rejected",
  "in_progress",
  "completed",
  "cancelled",
] as const;

const STEPPER_STATUSES = ["pending", "quoted", "approved", "in_progress", "completed"] as const;

const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  quoted: "bg-sky-100 text-sky-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-rose-100 text-rose-900",
  in_progress: "bg-violet-100 text-violet-900",
  completed: "bg-blue-100 text-blue-900",
  cancelled: "bg-rose-100 text-rose-900",
};

type CustomOrderRow = {
  id: string;
  request_number: string;
  contact_name: string;
  contact_phone: string;
  description: string;
  size: string | null;
  color: string | null;
  budget: number | null;
  reference_images: string[];
  status: string;
  quoted_price: number | null;
  quote_notes: string | null;
  admin_notes: string | null;
  customer_decision_notes: string | null;
  created_at: string;
  updated_at: string;
};

function AdminCustomOrders() {
  const qc = useQueryClient();
  const { status: statusParam } = Route.useSearch();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>(statusParam ?? "all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printId, setPrintId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"print" | "pdf">("print");

  useEffect(() => {
    setFilter(statusParam ?? "all");
  }, [statusParam]);

  const { data: rows } = useQuery({
    queryKey: ["admin", "custom-orders", filter],
    queryFn: async () => {
      let q = supabase.from("custom_orders").select("*").order("created_at", { ascending: false });
      if (filter !== "all") q = q.eq("status", filter as (typeof STATUSES)[number]);
      const { data } = await q;
      return (data ?? []) as CustomOrderRow[];
    },
  });

  const printRow = printId ? rows?.find((r) => r.id === printId) ?? null : null;

  useEffect(() => {
    if (!printRow) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      if (printMode === "pdf") {
        const el = document.getElementById("print-area");
        if (el) {
          try {
            const { downloadElementAsPdf } = await import("@/lib/invoice-pdf");
            await downloadElementAsPdf(el, `custom-invoice-${printRow.request_number}.pdf`);
            toast.success("PDF downloaded");
          } catch (e) {
            toast.error("Failed to generate PDF");
            console.error(e);
          }
        }
      } else {
        window.print();
      }
      setPrintId(null);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [printRow, printMode]);

  async function update(id: string, patch: Record<string, string | number | null>) {
    const { error } = await supabase.from("custom_orders").update(patch as never).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Updated");
    qc.invalidateQueries({ queryKey: ["admin", "custom-orders"] });
  }

  async function bulkUpdateStatus(status: string) {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const { error } = await supabase.from("custom_orders").update({ status } as never).in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`Updated ${ids.length} request${ids.length > 1 ? "s" : ""}`);
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: ["admin", "custom-orders"] });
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
    if (!rows) return;
    if (selected.size === rows.length) setSelected(new Set());
    else setSelected(new Set(rows.map((r) => r.id)));
  }

  const allVisibleSelected = !!rows && rows.length > 0 && selected.size === rows.length;

  return (
    <div className="space-y-4 pb-24">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="font-display text-3xl uppercase">Custom Requests</h2>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1 -my-1 px-1 -mx-1">
          <FilterBtn active={filter === "all"} onClick={() => setFilter("all")}>All</FilterBtn>
          {STATUSES.map((s) => (
            <FilterBtn key={s} active={filter === s} onClick={() => setFilter(s)}>
              {s.replace("_", " ")}
            </FilterBtn>
          ))}
        </div>
      </div>

      {rows && rows.length > 0 && (
        <label className="flex items-center gap-2 px-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleSelectAll}
            className="size-4 rounded border-border accent-primary cursor-pointer"
          />
          Select all ({rows.length})
        </label>
      )}

      <div className="space-y-2">
        {rows?.map((r) => (
          <div
            key={r.id}
            className={`bg-card ring-1 rounded-2xl overflow-hidden transition-colors ${
              selected.has(r.id) ? "ring-primary" : "ring-border"
            }`}
          >
            <div className="flex items-stretch">
              <label
                className="flex items-center pl-4 pr-2 cursor-pointer"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={() => toggleSelect(r.id)}
                  className="size-4 rounded border-border accent-primary cursor-pointer"
                />
              </label>
              <button
                onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                className="flex-1 min-w-0 p-4 pl-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-left hover:bg-muted/50 sm:flex sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm truncate">{r.request_number}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {r.contact_name} · {r.contact_phone} · {formatDate(r.created_at)}
                  </p>
                </div>
                <ChevronDown
                  className={`size-4 shrink-0 justify-self-end transition-transform sm:order-last ${expanded === r.id ? "rotate-180" : ""}`}
                />
                <div className="col-span-2 flex items-center gap-2 flex-wrap min-w-0 sm:col-span-1 sm:flex-nowrap sm:gap-3">
                  {r.quoted_price != null ? (
                    <span className="font-mono text-sm text-primary shrink-0">{formatPKR(r.quoted_price)}</span>
                  ) : r.budget ? (
                    <span className="font-mono text-xs text-muted-foreground shrink-0">
                      Budget {formatPKR(r.budget)}
                    </span>
                  ) : null}
                  <StatusPill status={r.status} />
                </div>
              </button>
            </div>

            {expanded === r.id && (
              <CustomOrderPanel
                row={r}
                onUpdate={(patch) => update(r.id, patch)}
                onPrint={() => {
                  setPrintMode("print");
                  setPrintId(r.id);
                }}
                onDownloadPdf={() => {
                  setPrintMode("pdf");
                  setPrintId(r.id);
                }}
              />
            )}
          </div>
        ))}
        {rows && rows.length === 0 && (
          <p className="text-center py-16 text-muted-foreground text-sm border border-dashed border-border rounded-2xl">
            No custom requests match this filter.
          </p>
        )}
      </div>

      {selected.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)]">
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
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 size-3.5 text-foreground"
              />
            </div>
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

      {printRow &&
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
            <CustomOrderInvoice row={printRow} />
          </div>,
          document.body,
        )}
    </div>
  );
}

function CustomOrderPanel({
  row,
  onUpdate,
  onPrint,
  onDownloadPdf,
}: {
  row: CustomOrderRow;
  onUpdate: (patch: Record<string, string | number | null>) => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
}) {
  const [quotedPrice, setQuotedPrice] = useState(row.quoted_price?.toString() ?? "");
  const [quoteNotes, setQuoteNotes] = useState(row.quote_notes ?? "");
  const [adminNotes, setAdminNotes] = useState(row.admin_notes ?? "");
  const [imgUrls, setImgUrls] = useState<string[]>([]);

  useEffect(() => {
    if (row.reference_images.length === 0) return;
    let cancelled = false;
    Promise.all(row.reference_images.map((p) => customOrderRefUrl(p))).then((urls) => {
      if (!cancelled) setImgUrls(urls);
    });
    return () => {
      cancelled = true;
    };
  }, [row.reference_images]);

  return (
    <div className="p-4 sm:p-5 border-t border-border space-y-5 animate-fade bg-muted/20">
      {/* Timeline */}
      <CustomOrderTimeline row={row} />

      {/* Request details */}
      <section>
        <SectionLabel icon={<FileText className="size-3.5" />}>Request details</SectionLabel>
        <div className="grid md:grid-cols-3 gap-3">
          <InfoBlock label="Size">
            <p className="text-sm">{row.size || "N/A"}</p>
          </InfoBlock>
          <InfoBlock label="Color">
            <p className="text-sm">{row.color || "N/A"}</p>
          </InfoBlock>
          <InfoBlock label="Budget">
            <p className="text-sm">{row.budget ? formatPKR(row.budget) : "N/A"}</p>
          </InfoBlock>
        </div>
      </section>

      {/* Description */}
      <section>
        <SectionLabel icon={<FileText className="size-3.5" />}>Description</SectionLabel>
        <div className="bg-background ring-1 ring-border rounded-xl p-3">
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{row.description}</p>
        </div>
      </section>

      {/* References */}
      {row.reference_images.length > 0 && (
        <section>
          <SectionLabel icon={<ImageIcon className="size-3.5" />}>
            References · {row.reference_images.length}
          </SectionLabel>
          <div className="bg-background ring-1 ring-border rounded-xl p-3">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {imgUrls.map((url, i) => (
                <a
                  key={i}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="aspect-square rounded-lg overflow-hidden bg-muted ring-1 ring-border grid place-items-center hover:ring-primary transition"
                >
                  {url ? (
                    <img
                      src={url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="size-6 text-muted-foreground" />
                  )}
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Customer */}
      <section>
        <SectionLabel icon={<User className="size-3.5" />}>Customer</SectionLabel>
        <div className="bg-background ring-1 ring-border rounded-xl p-3">
          <p className="text-sm font-medium">{row.contact_name}</p>
          <a
            href={`tel:${row.contact_phone}`}
            className="text-xs text-muted-foreground flex items-center gap-1 hover:text-primary mt-1"
          >
            <Phone className="size-3" /> {row.contact_phone}
          </a>
        </div>
      </section>

      {/* Money block */}
      <div className="bg-background ring-1 ring-border rounded-xl p-4 font-mono text-sm space-y-1">
        <Row label="Customer budget" value={row.budget ? formatPKR(row.budget) : "N/A"} />
        <Row label="Our quote" value={row.quoted_price != null ? formatPKR(row.quoted_price) : "N/A"} />
        <div className="pt-2 mt-1 border-t border-border flex justify-between">
          <span className="font-display text-base uppercase">Total</span>
          <span className="font-display text-base text-primary">
            {row.quoted_price != null ? formatPKR(row.quoted_price) : "N/A"}
          </span>
        </div>
        <div className="pt-3 mt-2 border-t border-border flex justify-end gap-2 flex-wrap">
          <button
            onClick={onDownloadPdf}
            disabled={row.quoted_price == null}
            title={row.quoted_price == null ? "Add a quote to enable invoice" : "Download invoice as PDF"}
            className="inline-flex items-center gap-2 bg-background ring-1 ring-border text-foreground font-mono text-xs uppercase tracking-widest px-4 py-2 rounded-full hover:bg-accent transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="size-3.5" /> Download PDF
          </button>
          <button
            onClick={onPrint}
            disabled={row.quoted_price == null}
            title={row.quoted_price == null ? "Add a quote to enable invoice" : "Print invoice"}
            className="inline-flex items-center gap-2 bg-foreground text-background font-mono text-xs uppercase tracking-widest px-4 py-2 rounded-full hover:bg-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Printer className="size-3.5" /> Print invoice
          </button>
        </div>
      </div>

      {/* Customer decision (reject reason) */}
      {row.status === "rejected" && row.customer_decision_notes && (
        <div className="bg-amber-50 rounded-xl p-3 border-l-4 border-amber-400">
          <p className="font-mono text-[10px] uppercase tracking-widest text-amber-900 mb-1">
            Customer declined: reason
          </p>
          <p className="text-sm text-amber-950">{row.customer_decision_notes}</p>
        </div>
      )}

      {/* Quote editor / locked quote */}
      <QuoteBlock
        row={row}
        quotedPrice={quotedPrice}
        setQuotedPrice={setQuotedPrice}
        quoteNotes={quoteNotes}
        setQuoteNotes={setQuoteNotes}
        onUpdate={onUpdate}
      />

      {/* Internal notes — always editable */}
      <section>
        <SectionLabel icon={<FileText className="size-3.5" />}>Internal notes</SectionLabel>
        <div className="bg-background ring-1 ring-border rounded-xl p-4 space-y-3">
          <textarea
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            rows={2}
            placeholder="Private notes (not shown to customer)"
            className="w-full bg-card ring-1 ring-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-primary"
          />
          <button
            onClick={() => onUpdate({ admin_notes: adminNotes || null })}
            disabled={(adminNotes || "") === (row.admin_notes || "")}
            className="w-full bg-foreground text-background font-mono text-xs uppercase tracking-widest py-2.5 rounded-full hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Save internal notes
          </button>
        </div>
      </section>


      {/* Status manager */}
      <CustomOrderStatusManager row={row} onUpdate={onUpdate} />
    </div>
  );
}

function QuoteBlock({
  row,
  quotedPrice,
  setQuotedPrice,
  quoteNotes,
  setQuoteNotes,
  onUpdate,
}: {
  row: CustomOrderRow;
  quotedPrice: string;
  setQuotedPrice: (v: string) => void;
  quoteNotes: string;
  setQuoteNotes: (v: string) => void;
  onUpdate: (patch: Record<string, string | number | null>) => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const alreadySent = row.quoted_price != null;

  if (alreadySent) {
    const statusLine =
      row.status === "quoted"
        ? "Waiting for customer to approve or decline."
        : row.status === "approved"
        ? "Customer approved this quote."
        : row.status === "rejected"
        ? "Customer declined this quote."
        : row.status === "cancelled"
        ? "Request was cancelled."
        : "Quote sent. Production in progress.";
    return (
      <section>
        <SectionLabel icon={<Sparkles className="size-3.5" />}>Quote sent</SectionLabel>
        <div className="bg-background ring-1 ring-border rounded-xl p-4 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Quote (PKR)
            </p>
            <p className="font-display text-2xl text-primary">{formatPKR(row.quoted_price!)}</p>
          </div>
          {row.quote_notes && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                Quote notes (sent to customer)
              </p>
              <p className="text-sm whitespace-pre-wrap bg-muted/40 rounded-lg p-3">
                {row.quote_notes}
              </p>
            </div>
          )}
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground pt-1 border-t border-border">
            {statusLine}
          </p>
        </div>
      </section>
    );
  }

  const priceNum = quotedPrice ? Number(quotedPrice) : NaN;
  const canSend = quotedPrice.trim().length > 0 && !Number.isNaN(priceNum) && priceNum > 0;

  return (
    <section>
      <SectionLabel icon={<Sparkles className="size-3.5" />}>Quote &amp; notes</SectionLabel>
      <div className="bg-background ring-1 ring-border rounded-xl p-4 space-y-3">
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Quote (PKR)
          </span>
          <input
            type="number"
            min="1"
            value={quotedPrice}
            onChange={(e) => setQuotedPrice(e.target.value)}
            className="mt-1 w-full bg-card ring-1 ring-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-primary"
          />
        </label>
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Quote notes (visible to customer)
          </span>
          <textarea
            value={quoteNotes}
            onChange={(e) => setQuoteNotes(e.target.value)}
            rows={3}
            className="mt-1 w-full bg-card ring-1 ring-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-primary"
          />
        </label>
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Once sent, the customer takes over. You won't be able to edit this quote.
        </p>
        <button
          onClick={() => setConfirmOpen(true)}
          disabled={!canSend}
          className="w-full bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Send quote to customer
        </button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send quote to customer?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  This will send <span className="font-semibold text-primary">{canSend ? formatPKR(priceNum) : "N/A"}</span> to{" "}
                  <span className="font-semibold">{row.contact_name}</span> and mark the order as{" "}
                  <span className="font-semibold">quoted</span>.
                </p>
                {quoteNotes && (
                  <p className="whitespace-pre-wrap bg-muted/50 rounded-lg p-2 text-xs">
                    {quoteNotes}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  You can't edit or resend the quote after this. The customer must approve or decline.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onUpdate({
                  quoted_price: priceNum,
                  quote_notes: quoteNotes || null,
                  status: "quoted",
                });
                setConfirmOpen(false);
              }}
            >
              Send quote
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}



function CustomOrderTimeline({ row }: { row: CustomOrderRow }) {
  const events: { key: string; status: string; at: string }[] = [
    { key: "created", status: "pending", at: row.created_at },
  ];
  if (row.quoted_price != null && row.status !== "pending") {
    events.push({ key: "quoted", status: "quoted", at: row.updated_at });
  }
  if (!["pending", "quoted"].includes(row.status)) {
    events.push({ key: "current", status: row.status, at: row.updated_at });
  }

  return (
    <section>
      <SectionLabel icon={<Clock className="size-3.5" />}>Timeline</SectionLabel>
      <ol className="relative pl-6 space-y-3 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
        {events.map((ev) => {
          const tone = STATUS_TONE[ev.status] ?? "bg-muted text-foreground";
          return (
            <li key={ev.key} className="relative">
              <span
                className={`absolute -left-6 top-1 size-4 rounded-full ring-2 ring-background ${tone}`}
                aria-hidden
              />
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <p className="text-sm font-medium capitalize">{ev.status.replace("_", " ")}</p>
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  {timeAgo(ev.at)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">{formatDateTime(ev.at)}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CustomOrderStatusManager({
  row,
  onUpdate,
}: {
  row: CustomOrderRow;
  onUpdate: (patch: Record<string, string | number | null>) => void;
}) {
  const status = row.status;
  const isCancelled = status === "cancelled";
  const isRejected = status === "rejected";
  const isTerminal = isCancelled || isRejected;
  const currentIndex = STEPPER_STATUSES.indexOf(status as (typeof STEPPER_STATUSES)[number]);
  const activeIndex = isTerminal ? -1 : currentIndex;
  const progressPct = activeIndex <= 0 ? 0 : (activeIndex / (STEPPER_STATUSES.length - 1)) * 100;
  const nextStatus =
    activeIndex >= 0 && activeIndex < STEPPER_STATUSES.length - 1
      ? STEPPER_STATUSES[activeIndex + 1]
      : null;

  const approvalGated = status === "quoted";

  function labelFor(s: string) {
    return s.replace("_", " ");
  }

  function handleCancel() {
    if (window.confirm("Cancel this custom request?")) onUpdate({ status: "cancelled" });
  }

  return (
    <div className="pt-4 border-t border-border space-y-6">
      <section>
        <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Custom order lifecycle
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
          <div className="relative flex items-start justify-between min-w-[480px]">
            <div className="absolute left-4 right-4 top-5 h-0.5 bg-border" aria-hidden />
            <div
              className="absolute left-4 top-5 h-0.5 bg-foreground transition-all duration-500"
              style={{ width: `calc((100% - 2rem) * ${progressPct / 100})` }}
              aria-hidden
            />

            {STEPPER_STATUSES.map((s, i) => {
              const done = !isTerminal && i < activeIndex;
              const current = !isTerminal && i === activeIndex;
              const gatedApproval = s === "approved" && approvalGated;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onUpdate({ status: s })}
                  title={gatedApproval ? "Waiting for customer approval" : undefined}
                  className="relative z-10 flex flex-col items-center gap-2 group flex-1 min-w-0"
                >
                  <span className="h-10 flex items-center justify-center">
                    <span
                      className={`grid place-items-center rounded-full ring-4 ring-background transition-all ${
                        done
                          ? "size-8 bg-foreground text-background shadow-sm"
                          : current
                            ? "size-10 bg-primary text-primary-foreground shadow-md ring-primary/20"
                            : "size-8 bg-background text-muted-foreground border-2 border-border group-hover:border-foreground/40"
                      }`}
                    >
                      {done ? (
                        <Check className="size-4" strokeWidth={3} />
                      ) : (
                        <span className={current ? "text-xs font-black" : "text-[11px] font-bold"}>
                          {i + 1}
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-widest text-center whitespace-nowrap ${
                      current
                        ? "text-primary font-bold"
                        : done
                          ? "text-foreground font-semibold"
                          : "text-muted-foreground"
                    }`}
                  >
                    {labelFor(s)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {nextStatus && !approvalGated && (
            <button
              type="button"
              onClick={() => onUpdate({ status: nextStatus })}
              className="font-mono text-[10px] uppercase tracking-widest bg-foreground text-background px-4 py-2 rounded-full hover:bg-primary transition-colors shadow-sm"
            >
              Mark as {labelFor(nextStatus)}
            </button>
          )}
          {approvalGated && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground px-2">
              Waiting for customer to approve the quote
            </span>
          )}
          {!isTerminal && status !== "completed" && !approvalGated && (
            <button
              type="button"
              onClick={() => onUpdate({ status: "completed" })}
              className="font-mono text-[10px] uppercase tracking-widest ring-1 ring-border text-foreground px-4 py-2 rounded-full hover:ring-foreground transition-colors"
            >
              Set completed
            </button>
          )}
          <div className="flex-grow" />
          {isTerminal ? (
            <button
              type="button"
              onClick={() => onUpdate({ status: "pending" })}
              className="font-mono text-[10px] uppercase tracking-widest text-foreground px-3 py-2 rounded-full hover:bg-muted transition-colors"
            >
              Reopen request
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancel}
              className="font-mono text-[10px] uppercase tracking-widest text-rose-700 px-3 py-2 rounded-full hover:bg-rose-50 transition-colors"
            >
              Cancel request
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function FilterBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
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

function InfoBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-background ring-1 ring-border rounded-xl p-3">
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        {label}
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
