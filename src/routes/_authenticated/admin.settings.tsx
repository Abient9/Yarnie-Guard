import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
});

function AdminSettings() {
  const qc = useQueryClient();
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle();
      return data;
    },
  });

  const [form, setForm] = useState({
    store_name: "",
    shipping_fee: "",
    easypaisa_number: "",
    easypaisa_name: "",
    bank_details: "",
    contact_email: "",
    contact_phone: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        store_name: settings.store_name || "",
        shipping_fee: String(settings.shipping_fee ?? ""),
        easypaisa_number: settings.easypaisa_number || "",
        easypaisa_name: settings.easypaisa_name || "",
        bank_details: settings.bank_details || "",
        contact_email: settings.contact_email || "",
        contact_phone: settings.contact_phone || "",
      });
    }
  }, [settings]);

  async function save() {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("site_settings")
        .update({
          store_name: form.store_name,
          shipping_fee: Number(form.shipping_fee) || 0,
          easypaisa_number: form.easypaisa_number || null,
          easypaisa_name: form.easypaisa_name || null,
          bank_details: form.bank_details || null,
          contact_email: form.contact_email || null,
          contact_phone: form.contact_phone || null,
        })
        .eq("id", 1);
      if (error) throw error;
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h2 className="font-display text-3xl uppercase">Store Settings</h2>

      <div className="bg-card ring-1 ring-border rounded-2xl p-6 space-y-4">
        <Field label="Store name" value={form.store_name} onChange={(v) => setForm({ ...form, store_name: v })} />
        <Field label="Flat shipping fee (PKR)" type="number" value={form.shipping_fee} onChange={(v) => setForm({ ...form, shipping_fee: v })} />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="EasyPaisa number" value={form.easypaisa_number} onChange={(v) => setForm({ ...form, easypaisa_number: v })} />
          <Field label="EasyPaisa account name" value={form.easypaisa_name} onChange={(v) => setForm({ ...form, easypaisa_name: v })} />
        </div>
        <Field label="Bank details (optional)" value={form.bank_details} onChange={(v) => setForm({ ...form, bank_details: v })} textarea />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Contact email" value={form.contact_email} onChange={(v) => setForm({ ...form, contact_email: v })} />
          <Field label="Contact phone" value={form.contact_phone} onChange={(v) => setForm({ ...form, contact_phone: v })} />
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="w-full bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save settings"}
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  textarea = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  textarea?: boolean;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1 w-full bg-background ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      )}
    </label>
  );
}
