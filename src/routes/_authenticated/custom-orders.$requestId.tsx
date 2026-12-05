import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, FileText, Hammer, PackageCheck, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { customOrderRefUrl } from "@/lib/storage";
import { formatPKR, formatDate } from "@/lib/format";
import { useNotifications } from "@/hooks/use-notifications";

export const Route = createFileRoute("/_authenticated/custom-orders/$requestId")({
  head: () => ({
    meta: [{ title: "Custom request | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: CustomOrderPage,
});

const STATUS_STEPS = [
  { key: "pending", label: "Pending", icon: FileText },
  { key: "quoted", label: "Quoted", icon: Sparkles },
  { key: "approved", label: "Approved", icon: CheckCircle2 },
  { key: "in_progress", label: "In progress", icon: Hammer },
  { key: "completed", label: "Completed", icon: PackageCheck },
] as const;

function CustomOrderPage() {
  const { requestId } = Route.useParams();
  const qc = useQueryClient();
  const { items: notifs, markAsRead } = useNotifications();
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  useEffect(() => {
    const unread = notifs
      .filter((n) => n.custom_order_id === requestId && !n.read_at)
      .map((n) => n.id);
    if (unread.length > 0) markAsRead.mutate(unread);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, notifs.length]);

  const { data, isLoading } = useQuery({
    queryKey: ["custom-order", requestId],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from("custom_orders")
        .select("*")
        .eq("id", requestId)
        .maybeSingle();
      if (error || !row) throw notFound();
      return row;
    },
  });

  const [imgUrls, setImgUrls] = useState<string[]>([]);
  useEffect(() => {
    if (!data?.reference_images?.length) return;
    Promise.all(data.reference_images.map((p: string) => customOrderRefUrl(p))).then(setImgUrls);
  }, [data?.reference_images]);

  const decide = useMutation({
    mutationFn: async (payload: { approve: boolean; reason?: string }) => {
      const patch: Record<string, string | null> = {
        status: payload.approve ? "approved" : "rejected",
      };
      if (!payload.approve && payload.reason) patch.customer_decision_notes = payload.reason;
      const { error } = await supabase
        .from("custom_orders")
        .update(patch as never)
        .eq("id", requestId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.approve ? "Quote approved" : "Quote declined");
      qc.invalidateQueries({ queryKey: ["custom-order", requestId] });
      qc.invalidateQueries({ queryKey: ["custom-orders", "mine"] });
      setDeclineOpen(false);
      setDeclineReason("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return <div className="max-w-3xl mx-auto px-4 py-24 text-center text-muted-foreground">Loading...</div>;
  }
  if (!data) return null;

  const currentStepIndex = STATUS_STEPS.findIndex((s) => s.key === data.status);
  const isRejected = data.status === "rejected";
  const isCancelled = data.status === "cancelled";
  const isTerminal = isRejected || isCancelled;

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
          Custom request {data.request_number}
        </p>
        <h1 className="font-display text-5xl uppercase mb-2">Your custom order</h1>
        <p className="text-muted-foreground">Placed on {formatDate(data.created_at)}</p>
      </div>

      {/* Status */}
      {!isTerminal ? (
        <section className="mt-8 bg-foreground text-background rounded-2xl p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest opacity-70 mb-4">Progress</p>
          <div className="space-y-4">
            {STATUS_STEPS.map((step, i) => {
              const active = i <= currentStepIndex;
              const current = i === currentStepIndex;
              const Icon = step.icon;
              return (
                <div key={step.key} className="flex items-center gap-4">
                  <div className="h-10 flex items-center justify-center shrink-0">
                    <div
                      className={`rounded-full grid place-items-center transition-all ${
                        current
                          ? "size-10 bg-primary text-primary-foreground ring-4 ring-primary/20 shadow-md"
                          : active
                            ? "size-8 bg-primary text-primary-foreground"
                            : "size-8 bg-background/10 text-background/40"
                      }`}
                    >
                      <Icon className="size-4" />
                    </div>
                  </div>
                  <div className="flex-1">
                    <p
                      className={`font-display text-lg uppercase leading-tight ${
                        current
                          ? "text-primary font-bold"
                          : active
                            ? ""
                            : "opacity-40"
                      }`}
                    >
                      {step.label}
                    </p>
                    {current && (
                      <p className="text-xs opacity-70 mt-0.5">Current status</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="mt-8 bg-destructive/10 text-destructive rounded-2xl p-6">
          <p className="font-display text-2xl uppercase">
            {isRejected ? "Quote declined" : "Request cancelled"}
          </p>
          {data.customer_decision_notes && (
            <p className="text-sm mt-2">Your note: {data.customer_decision_notes}</p>
          )}
          {data.admin_notes && !isRejected && <p className="text-sm mt-2">{data.admin_notes}</p>}
        </section>
      )}

      {/* Quote card */}
      {(data.status === "quoted" || data.quoted_price != null) && !isTerminal && (
        <section className="mt-6 bg-accent/20 rounded-2xl p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Our quote
          </p>
          <p className="font-display text-4xl text-primary">
            {data.quoted_price != null ? formatPKR(data.quoted_price) : "N/A"}
          </p>
          {data.quote_notes && (
            <p className="text-sm mt-3 whitespace-pre-wrap">{data.quote_notes}</p>
          )}

          {data.status === "quoted" && (
            <div className="mt-5 flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => decide.mutate({ approve: true })}
                disabled={decide.isPending}
                className="flex-1 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-50"
              >
                Approve quote
              </button>
              <button
                onClick={() => setDeclineOpen((v) => !v)}
                disabled={decide.isPending}
                className="flex-1 ring-1 ring-border font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:ring-destructive hover:text-destructive"
              >
                Decline
              </button>
            </div>
          )}

          {declineOpen && data.status === "quoted" && (
            <div className="mt-4 space-y-2">
              <label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Reason (optional)
              </label>
              <textarea
                rows={2}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="w-full bg-background ring-1 ring-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-primary"
              />
              <button
                onClick={() => decide.mutate({ approve: false, reason: declineReason })}
                disabled={decide.isPending}
                className="w-full bg-destructive text-destructive-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-50"
              >
                Confirm decline
              </button>
            </div>
          )}

          {data.status === "approved" && (
            <p className="mt-4 font-mono text-xs text-primary">
              You approved this quote. We'll start production soon.
            </p>
          )}
        </section>
      )}

      {/* Request details */}
      <section className="mt-6 bg-card ring-1 ring-border rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-2xl uppercase">Request details</h2>
        <div className="grid sm:grid-cols-3 gap-4 text-sm">
          <Info label="Size">{data.size || "N/A"}</Info>
          <Info label="Color">{data.color || "N/A"}</Info>
          <Info label="Your budget">{data.budget ? formatPKR(data.budget) : "N/A"}</Info>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
            Description
          </p>
          <p className="text-sm whitespace-pre-wrap">{data.description}</p>
        </div>
      </section>

      {/* References */}
      {imgUrls.length > 0 && (
        <section className="mt-6 bg-card ring-1 ring-border rounded-2xl p-6">
          <h2 className="font-display text-xl uppercase mb-3">References</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {imgUrls.map((url, i) => (
              <a
                key={i}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="aspect-square rounded-lg overflow-hidden bg-muted"
              >
                <img src={url} alt="" loading="lazy" decoding="async" width={200} height={200} className="w-full h-full object-cover" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Contact */}
      <section className="mt-6 bg-card ring-1 ring-border rounded-2xl p-6">
        <h2 className="font-display text-xl uppercase mb-2">Contact</h2>
        <p className="text-sm">{data.contact_name}</p>
        <p className="text-sm text-muted-foreground">{data.contact_phone}</p>
      </section>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-sm">{children}</p>
    </div>
  );
}
