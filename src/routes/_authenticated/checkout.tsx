import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Copy } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { formatPKR } from "@/lib/format";
import { CheckoutStepper } from "@/components/motion/stepper";
import { InlineLoader } from "@/components/loading-screen";
import { Reveal } from "@/components/motion/reveal";
import { PKPhoneInput, isValidPkMobile, pkPhoneErrorMessage } from "@/components/pk-phone-input";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [{ title: "Checkout | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: Checkout,
});

const STEPS = [
  { key: "shipping", label: "Shipping" },
  { key: "payment", label: "Payment" },
  { key: "review", label: "Review" },
];

function Checkout() {
  const { items, subtotal, cart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduce = useReducedMotion();

  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle();
      return data;
    },
  });

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, phone")
        .eq("id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const shipping = Number(settings?.shipping_fee ?? 250);
  const total = subtotal + shipping;

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    notes: "",
    payment: "cod" as "cod" | "easypaisa",
  });
  const [loading, setLoading] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const directionRef = useRef(1);
  const [shake, setShake] = useState(false);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    if (profile) {
      setForm((f) => ({
        ...f,
        name: f.name || profile.full_name || "",
        phone: f.phone || profile.phone || "",
      }));
    }
  }, [profile]);

  function validateShipping(): boolean {
    if (!form.name || !form.address || !form.city) {
      setShake(true);
      setTimeout(() => setShake(false), 400);
      toast.error("Please fill all shipping fields");
      return false;
    }
    if (!isValidPkMobile(form.phone)) {
      setShake(true);
      setTimeout(() => setShake(false), 400);
      toast.error(pkPhoneErrorMessage(form.phone, true) || "Please enter a valid Pakistan mobile number.");
      return false;
    }
    return true;
  }

  function goNext() {
    if (stepIndex === 0 && !validateShipping()) return;
    directionRef.current = 1;
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  function goPrev() {
    directionRef.current = -1;
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  async function placeOrder() {
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!validateShipping()) return;
    setLoading(true);
    try {
      const { data: receipt, error: rpcErr } = await (supabase.rpc as any)("confirm_order_atomic", {
        p_idempotency_key: idempotencyKeyRef.current,
        p_shipping_name: form.name,
        p_shipping_phone: form.phone,
        p_shipping_address: form.address,
        p_shipping_city: form.city,
        p_payment_method: form.payment,
        p_payment_reference: null,
        p_notes: form.notes || null,
        p_items: items.map((i) => ({
          product_id: i.productId,
          variant_id: i.variantId,
          quantity: i.quantity,
        })),
      });
      if (rpcErr) throw rpcErr;

      const orderId = (receipt as { order_id: string }).order_id;
      cart.clear();
      idempotencyKeyRef.current = crypto.randomUUID();
      toast.success("Order placed!");
      navigate({ to: "/orders/$orderId", params: { orderId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-10">
        <div className="text-center py-24 border border-dashed border-border rounded-2xl">
          <p className="text-muted-foreground text-sm mb-6">Your cart is empty.</p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-3 rounded-full hover:opacity-90"
          >
            Browse shop <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  const stepDir = directionRef.current;
  const stepVariants = {
    enter: (dir: number) => ({ opacity: 0, x: reduce ? 0 : dir * 24 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => ({ opacity: 0, x: reduce ? 0 : dir * -24 }),
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <Link
        to="/cart"
        className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-primary mb-6"
      >
        <ArrowLeft className="size-4" /> Back to cart
      </Link>

      <h1 className="font-display text-4xl sm:text-5xl uppercase mb-8">Checkout</h1>

      <CheckoutStepper
        steps={STEPS}
        currentIndex={stepIndex}
        onJump={(i) => {
          directionRef.current = i > stepIndex ? 1 : -1;
          setStepIndex(i);
        }}
      />

      <div className="grid lg:grid-cols-[1fr_360px] gap-8">
        <div className="relative min-h-[360px]">
          <AnimatePresence mode="wait" custom={stepDir} initial={false}>
            <motion.section
              key={STEPS[stepIndex].key}
              custom={stepDir}
              variants={stepVariants}
              initial="enter"
              animate={shake ? { x: [-6, 6, -4, 4, 0], opacity: 1 } : "center"}
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="bg-card ring-1 ring-border rounded-2xl p-6"
            >
              {stepIndex === 0 && (
                <>
                  <h2 className="font-display text-2xl uppercase mb-4">Shipping</h2>
                  <AnimatePresence mode="wait" initial={false}>
                    {profileLoading && !form.name && !form.phone ? (
                      <motion.div
                        key="shipping-skeleton"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="grid sm:grid-cols-2 gap-3"
                        aria-hidden="true"
                      >
                        <FieldSkeleton />
                        <FieldSkeleton />
                        <FieldSkeleton className="sm:col-span-2" />
                        <FieldSkeleton className="sm:col-span-2" tall />
                        <FieldSkeleton className="sm:col-span-2" tall />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="shipping-form"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="grid sm:grid-cols-2 gap-3"
                      >
                        <Field label="Full name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
                        <PKPhoneInput label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
                        <Field label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} className="sm:col-span-2" />
                        <Field label="Full address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} className="sm:col-span-2" textarea />
                        <Field label="Notes (optional)" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} className="sm:col-span-2" textarea />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}

              {stepIndex === 1 && (
                <>
                  <h2 className="font-display text-2xl uppercase mb-4">Payment</h2>
                  <div className="space-y-2">
                    <PaymentOption
                      selected={form.payment === "cod"}
                      onSelect={() => setForm({ ...form, payment: "cod" })}
                      title="Cash on Delivery"
                      text="Pay when your order arrives at your door."
                    />
                    <PaymentOption
                      selected={form.payment === "easypaisa"}
                      onSelect={() => setForm({ ...form, payment: "easypaisa" })}
                      title="EasyPaisa"
                      text={`Send to ${settings?.easypaisa_number || "our EasyPaisa number"}, then share screenshot on WhatsApp.`}
                    />
                    <AnimatePresence initial={false}>
                      {form.payment === "easypaisa" && settings?.easypaisa_number && (
                        <motion.div
                          key="ep"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 p-4 bg-accent/20 rounded-xl">
                            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
                              Send payment to
                            </p>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-display text-2xl">{settings.easypaisa_number}</p>
                                {settings.easypaisa_name && (
                                  <p className="text-xs text-muted-foreground">{settings.easypaisa_name}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(settings.easypaisa_number!);
                                  toast.success("Copied");
                                }}
                                className="p-2 rounded-full hover:bg-background transition-colors"
                                aria-label="Copy number"
                              >
                                <Copy className="size-4" />
                              </button>
                            </div>
                            <p className="text-xs text-muted-foreground mt-3">
                              Amount: <span className="font-mono text-foreground">{formatPKR(total)}</span>. After
                              placing the order, send your payment screenshot to the same number on WhatsApp.
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </>
              )}

              {stepIndex === 2 && (
                <>
                  <h2 className="font-display text-2xl uppercase mb-4">Review</h2>
                  <div className="space-y-4">
                    <Reveal delay={40}>
                      <ReviewBlock title="Ship to">
                        <p className="text-sm">{form.name}</p>
                        <p className="text-sm text-muted-foreground">{form.phone}</p>
                        <p className="text-sm text-muted-foreground">{form.address}, {form.city}</p>
                        {form.notes && (
                          <p className="text-xs text-muted-foreground mt-2 italic">"{form.notes}"</p>
                        )}
                      </ReviewBlock>
                    </Reveal>
                    <Reveal delay={100}>
                      <ReviewBlock title="Payment">
                        <p className="text-sm capitalize">
                          {form.payment === "cod" ? "Cash on Delivery" : "EasyPaisa"}
                        </p>
                      </ReviewBlock>
                    </Reveal>
                    <Reveal delay={160}>
                      <ReviewBlock title={`Items (${items.length})`}>
                        <ul className="space-y-1">
                          {items.map((i) => (
                            <li
                              key={`${i.productId}-${i.variantId ?? ""}`}
                              className="flex justify-between font-mono text-xs text-muted-foreground"
                            >
                              <span className="truncate pr-2">{i.name} × {i.quantity}</span>
                              <span>{formatPKR(i.price * i.quantity)}</span>
                            </li>
                          ))}
                        </ul>
                      </ReviewBlock>
                    </Reveal>
                  </div>
                </>
              )}
            </motion.section>
          </AnimatePresence>

          {/* Nav buttons */}
          <div className="flex items-center justify-between mt-6">
            <motion.button
              type="button"
              onClick={goPrev}
              disabled={stepIndex === 0 || loading}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest px-5 py-3 rounded-full ring-1 ring-border hover:ring-primary disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ArrowLeft className="size-4" /> Back
            </motion.button>
            {stepIndex < STEPS.length - 1 ? (
              <motion.button
                type="button"
                onClick={goNext}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                whileHover={reduce ? undefined : { y: -1 }}
                className="inline-flex items-center gap-2 bg-foreground text-background font-mono text-xs uppercase tracking-widest px-6 py-3 rounded-full"
              >
                Continue <ArrowRight className="size-4" />
              </motion.button>
            ) : (
              <motion.button
                type="button"
                onClick={placeOrder}
                disabled={loading}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest px-6 py-3 rounded-full disabled:opacity-60"
              >
                {loading ? <InlineLoader label="Placing order" /> : <>Place order <ArrowRight className="size-4" /></>}
              </motion.button>
            )}
          </div>
        </div>

        {/* Summary */}
        <motion.aside
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="bg-foreground text-background p-6 rounded-2xl h-fit sticky top-20"
        >
          <h2 className="font-display text-2xl uppercase mb-4">Order</h2>
          <div className="space-y-2 mb-4 max-h-60 overflow-y-auto pr-1">
            {items.map((i) => (
              <div key={`${i.productId}-${i.variantId ?? ""}`} className="flex justify-between font-mono text-xs opacity-90">
                <span className="truncate pr-2">
                  {i.name} × {i.quantity}
                </span>
                <span>{formatPKR(i.price * i.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 pt-4 border-t border-background/20 font-mono text-sm">
            <div className="flex justify-between opacity-70">
              <span>Subtotal</span>
              <span>{formatPKR(subtotal)}</span>
            </div>
            <div className="flex justify-between opacity-70">
              <span>Shipping</span>
              {settingsLoading ? (
                <span className="inline-block h-3.5 w-16 rounded skeleton-shimmer opacity-60" aria-hidden="true" />
              ) : (
                <span>{formatPKR(shipping)}</span>
              )}
            </div>
          </div>
          <div className="flex justify-between font-display text-2xl mt-4 pt-4 border-t border-background/20">
            <span>Total</span>
            <AnimatePresence mode="wait" initial={false}>
              {settingsLoading ? (
                <motion.span
                  key="total-skeleton"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="inline-block h-6 w-24 rounded skeleton-shimmer opacity-60"
                  aria-hidden="true"
                />
              ) : (
                <motion.span
                  key={total}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="text-primary"
                >
                  {formatPKR(total)}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </motion.aside>
      </div>
    </div>
  );
}

function ReviewBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-4 rounded-xl bg-background ring-1 ring-border">
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        {title}
      </p>
      {children}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  className = "",
  textarea = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  textarea?: boolean;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary transition-shadow"
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary transition-shadow"
        />
      )}
    </label>
  );
}

function FieldSkeleton({ className = "", tall = false }: { className?: string; tall?: boolean }) {
  return (
    <div className={`block ${className}`}>
      <div className="h-2.5 w-20 rounded skeleton-shimmer opacity-60" />
      <div className={`mt-2 w-full rounded-xl skeleton-shimmer opacity-60 ${tall ? "h-20" : "h-11"}`} />
    </div>
  );
}

function PaymentOption({
  selected,
  onSelect,
  title,
  text,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  text: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      whileHover={reduce ? undefined : { y: -1 }}
      whileTap={reduce ? undefined : { scale: 0.99 }}
      className={`w-full text-left p-4 rounded-xl ring-1 transition-colors ${
        selected ? "ring-primary bg-primary/5" : "ring-border hover:ring-primary/50"
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`relative size-4 rounded-full ring-2 ring-offset-2 ring-offset-card ${
            selected ? "ring-primary" : "ring-border"
          }`}
        >
          {selected && (
            <motion.span
              layoutId="payment-dot"
              className="absolute inset-0 rounded-full bg-primary"
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 26 }}
            />
          )}
        </span>
        <div>
          <p className="font-display text-lg uppercase">{title}</p>
          <p className="text-xs text-muted-foreground">{text}</p>
        </div>
      </div>
    </motion.button>
  );
}
