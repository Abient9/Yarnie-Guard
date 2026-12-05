import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Heart, Scissors, Truck } from "lucide-react";
import { EyeToggle } from "@/components/eye-toggle";

import bannerAsset from "@/assets/logo-banner.jpg";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PKPhoneInput, isValidPkMobile, pkPhoneErrorMessage } from "@/components/pk-phone-input";

const searchSchema = z.object({
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [{ title: "Login or Sign up | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (s) => searchSchema.parse(s),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      window.location.href = redirect || "/";
    }
  }, [user, redirect]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        if (phone && !isValidPkMobile(phone)) {
          toast.error(pkPhoneErrorMessage(phone, false) || "Please enter a valid Pakistan mobile number.");
          setLoading(false);
          return;
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName, phone },
          },
        });
        if (error) throw error;
        toast.success("Account created! You're logged in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back!");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-background">
      {/* Brand side */}
      <div className="hidden lg:flex bg-secondary/40 text-foreground p-10 xl:p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative z-10">
          <Link to="/" className="font-display text-3xl uppercase leading-none">
            YARN <span className="text-primary">SISTERS</span>
          </Link>
        </div>

        <div className="relative z-10 flex flex-col items-center gap-6">
          <div className="w-full rounded-3xl overflow-hidden bg-background shadow-xl ring-1 ring-border/60">
            <img
              src={bannerAsset}
              alt="Yarn Sisters, two sisters crocheting together"
              className="w-full h-auto object-contain"
              width={1600}
              height={800}
            />
          </div>
          <p className="font-display text-2xl xl:text-3xl text-center text-foreground/80 tracking-wide">
            Crocheting our way, <span className="text-primary">together.</span>
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-3 xl:gap-4">
          {[
            { Icon: Heart, top: "Handmade", bottom: "with love" },
            { Icon: Scissors, top: "Made to order", bottom: "just for you" },
            { Icon: Truck, top: "Shipping across", bottom: "Pakistan" },
          ].map(({ Icon, top, bottom }) => (
            <div key={top} className="flex items-center gap-2.5 rounded-2xl bg-background/70 backdrop-blur px-3 py-3 ring-1 ring-border/50">
              <div className="flex-none size-9 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                <Icon className="size-4" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-widest text-foreground leading-tight">{top}</div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground leading-tight">{bottom}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Form side */}
      <div className="p-6 sm:p-12 pt-10 sm:pt-12 flex flex-col lg:justify-center lg:min-h-dvh">
        <Link
          to="/"
          className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-primary mb-8 self-start"
        >
          <ArrowLeft className="size-4" /> Back
        </Link>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md min-h-[560px]"
        >
          <h1 className="font-display text-3xl sm:text-4xl uppercase mb-2">
            {mode === "login" ? "Welcome back" : "Join us"}
          </h1>
          <p className="text-muted-foreground text-sm mb-8">
            {mode === "login" ? "Login to your account" : "Create an account in seconds"}
          </p>

          <form onSubmit={onSubmit} className="space-y-4">
            {mode === "signup" && (
              <>
                <Field label="Full name" value={fullName} onChange={setFullName} required autoComplete="name" />
                <PKPhoneInput label="Phone" value={phone} onChange={setPhone} />
              </>
            )}
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              required
              autoComplete="email"
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={reduce || loading ? undefined : { y: -1 }}
              whileTap={reduce || loading ? undefined : { scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 24 }}
              className="w-full bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-4 rounded-full hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? "Please wait..." : mode === "login" ? "Login" : "Create account"}
            </motion.button>
          </form>

          <p className="mt-6 text-sm text-center text-muted-foreground">
            {mode === "login" ? "New here? " : "Have an account? "}
            <button
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="text-primary font-medium hover:underline"
            >
              {mode === "login" ? "Create account" : "Login"}
            </button>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  ...props
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  autoComplete?: string;
}) {
  const isPassword = type === "password";
  const [show, setShow] = useState(false);
  const reduce = useReducedMotion();
  const inputType = isPassword ? (show ? "text" : "password") : type;

  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <div className="relative mt-1">
        <input
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full bg-card ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary transition-all ${
            isPassword ? "pr-12" : ""
          }`}
          {...props}
        />
        {isPassword && (
          <div className="absolute inset-y-0 right-0 flex items-center justify-center w-11">
            <EyeToggle visible={show} onToggle={() => setShow((s) => !s)} />
          </div>
        )}

      </div>
    </label>
  );
}
