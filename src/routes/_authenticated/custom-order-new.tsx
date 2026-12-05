import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { uploadCustomOrderRef } from "@/lib/storage";
import { useAuth } from "@/hooks/use-auth";
import { PKPhoneInput, isValidPkMobile, pkPhoneErrorMessage } from "@/components/pk-phone-input";

export const Route = createFileRoute("/_authenticated/custom-order-new")({
  head: () => ({
    meta: [{ title: "New Custom Order | Yarn Sisters" }, { name: "robots", content: "noindex" }],
  }),
  component: NewCustomOrder,
});

function NewCustomOrder() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    contact_name: "",
    contact_phone: "",
    description: "",
    size: "",
    color: "",
    budget: "",
  });
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || !user) return;
    setUploading(true);
    try {
      const paths: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name} is too large (max 5MB)`);
          continue;
        }
        const p = await uploadCustomOrderRef(user.id, file);
        paths.push(p);
      }
      setImages([...images, ...paths]);
      toast.success(`${paths.length} image(s) uploaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contact_name || !form.description) {
      toast.error("Please fill required fields");
      return;
    }
    if (!isValidPkMobile(form.contact_phone)) {
      toast.error(pkPhoneErrorMessage(form.contact_phone, true) || "Please enter a valid Pakistan mobile number.");
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("custom_orders")
        .insert({
          user_id: user!.id,
          contact_name: form.contact_name,
          contact_phone: form.contact_phone,
          description: form.description,
          size: form.size || null,
          color: form.color || null,
          budget: form.budget ? Number(form.budget) : null,
          reference_images: images,
        })
        .select()
        .single();
      if (error) throw error;
      toast.success(`Request ${data.request_number} sent! We'll respond within 48 hours.`);
      navigate({ to: "/account" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <Link
        to="/custom-order"
        className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-primary mb-6"
      >
        <ArrowLeft className="size-4" /> Back
      </Link>

      <div className="animate-reveal">
        <p className="font-mono text-xs uppercase tracking-widest text-primary mb-2">
          New request
        </p>
        <h1 className="font-display text-4xl sm:text-5xl uppercase leading-none mb-2">
          Tell us your vision
        </h1>
        <p className="text-muted-foreground mb-8">
          We'll review and get back within 48 hours with a quote and timeline.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4 bg-card ring-1 ring-border rounded-2xl p-6 animate-reveal">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Your name *" value={form.contact_name} onChange={(v) => setForm({ ...form, contact_name: v })} />
          <PKPhoneInput value={form.contact_phone} onChange={(v) => setForm({ ...form, contact_phone: v })} required />
        </div>

        <Field
          label="Describe what you want *"
          value={form.description}
          onChange={(v) => setForm({ ...form, description: v })}
          textarea
          placeholder="e.g. A chunky oversized cardigan with buttons..."
          rows={4}
        />

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Size" value={form.size} onChange={(v) => setForm({ ...form, size: v })} placeholder="S / M / L or measurements" />
          <Field label="Color palette" value={form.color} onChange={(v) => setForm({ ...form, color: v })} placeholder="Earth tones, mustard..." />
        </div>

        <Field label="Budget (PKR, optional)" type="number" value={form.budget} onChange={(v) => setForm({ ...form, budget: v })} placeholder="e.g. 8000" />

        {/* Image upload */}
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Reference photos (optional)
          </p>
          {images.length > 0 && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {images.map((p, i) => (
                <div key={i} className="relative aspect-square bg-muted rounded-lg overflow-hidden">
                  <div className="w-full h-full grid place-items-center text-[10px] font-mono text-muted-foreground p-2 text-center">
                    Ref #{i + 1}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImages(images.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 bg-foreground text-background rounded-full p-1"
                    aria-label="Remove"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-3 ring-1 ring-dashed ring-border rounded-xl hover:ring-primary text-sm">
            <Upload className="size-4" />
            {uploading ? "Uploading..." : "Add photos"}
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleFile}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-4 rounded-full hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Submitting..." : "Submit request"}
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  textarea = false,
  rows = 3,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  textarea?: boolean;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      )}
    </label>
  );
}
