import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { slugify } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/categories")({
  component: AdminCategories,
});

type CategoryForm = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  sort_order: string;
};

const EMPTY: CategoryForm = { name: "", slug: "", description: "", sort_order: "0" };

function AdminCategories() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CategoryForm | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const { data } = await supabase
        .from("categories")
        .select("id, name, slug, description, sort_order")
        .order("sort_order");
      return data ?? [];
    },
  });

  const { data: counts } = useQuery({
    queryKey: ["admin", "categories", "counts"],
    queryFn: async () => {
      const { data } = await supabase.from("products").select("category_id");
      const map: Record<string, number> = {};
      (data ?? []).forEach((p) => {
        if (p.category_id) map[p.category_id] = (map[p.category_id] ?? 0) + 1;
      });
      return map;
    },
  });

  async function del(id: string, name: string) {
    const n = counts?.[id] ?? 0;
    const msg = n > 0
      ? `Delete "${name}"? ${n} product(s) will be removed from this category (the products themselves won't be deleted).`
      : `Delete "${name}"?`;
    if (!confirm(msg)) return;
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["admin", "categories"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-3">
        <h2 className="font-display text-3xl uppercase">Categories ({categories?.length ?? 0})</h2>
        <button
          onClick={() => setEditing({ ...EMPTY })}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-[10px] uppercase tracking-widest px-4 py-2 rounded-full hover:opacity-90 shrink-0"
        >
          <Plus className="size-3.5" /> Add category
        </button>
      </div>

      {categories && categories.length > 0 ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {categories.map((c) => (
            <div key={c.id} className="bg-card ring-1 ring-border rounded-2xl p-4">
              <div className="flex justify-between items-start gap-2 mb-2">
                <div className="min-w-0">
                  <p className="font-display text-xl truncate">{c.name}</p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
                    /{c.slug} · {counts?.[c.id] ?? 0} products · sort {c.sort_order}
                  </p>
                </div>
              </div>
              {c.description && (
                <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{c.description}</p>
              )}
              <div className="flex gap-1">
                <button
                  onClick={() => setEditing({
                    id: c.id,
                    name: c.name,
                    slug: c.slug,
                    description: c.description ?? "",
                    sort_order: String(c.sort_order ?? 0),
                  })}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg ring-1 ring-border hover:ring-primary text-xs font-mono uppercase"
                >
                  <Pencil className="size-3" /> Edit
                </button>
                <button
                  onClick={() => del(c.id, c.name)}
                  className="px-3 py-2 rounded-lg ring-1 ring-border hover:ring-destructive hover:text-destructive"
                  aria-label="Delete"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-muted-foreground italic px-4 py-10 ring-1 ring-dashed ring-border rounded-2xl text-center">
          No categories yet. Click "Add category" to create your first one.
        </div>
      )}

      {editing && (
        <CategoryEditor
          form={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["admin", "categories"] });
            qc.invalidateQueries({ queryKey: ["categories"] });
          }}
        />
      )}
    </div>
  );
}

function CategoryEditor({
  form: initial,
  onClose,
  onSaved,
}: {
  form: CategoryForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<CategoryForm>(initial);
  const [saving, setSaving] = useState(false);
  const isNew = !form.id;

  async function save() {
    if (!form.name.trim()) {
      toast.error("Name required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: (form.slug || slugify(form.name)).trim(),
        description: form.description.trim() || null,
        sort_order: Number(form.sort_order) || 0,
      };
      const q = isNew
        ? supabase.from("categories").insert(payload)
        : supabase.from("categories").update(payload).eq("id", form.id!);
      const { error } = await q;
      if (error) throw error;
      toast.success(isNew ? "Category created" : "Category updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-foreground/60 grid place-items-end sm:place-items-center p-0 sm:p-4 animate-fade"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-background w-full sm:max-w-lg sm:rounded-2xl rounded-t-3xl max-h-[95vh] overflow-y-auto"
      >
        <div className="sticky top-0 bg-background z-10 flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-display text-2xl uppercase">{isNew ? "New category" : "Edit category"}</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <Field
            label="Name *"
            value={form.name}
            onChange={(v) => setForm({ ...form, name: v, slug: isNew ? slugify(v) : form.slug })}
          />
          <Field label="Slug (URL)" value={form.slug} onChange={(v) => setForm({ ...form, slug: slugify(v) })} />
          <Field
            label="Description"
            value={form.description}
            onChange={(v) => setForm({ ...form, description: v })}
            textarea
          />
          <Field
            label="Sort order (chota number pehle)"
            type="number"
            value={form.sort_order}
            onChange={(v) => setForm({ ...form, sort_order: v })}
          />

          <div className="flex gap-2 pt-4 border-t border-border">
            <button
              onClick={save}
              disabled={saving}
              className="flex-1 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : isNew ? "Create category" : "Save changes"}
            </button>
            <button
              onClick={onClose}
              className="px-6 ring-1 ring-border rounded-full font-mono text-xs uppercase tracking-widest hover:ring-primary"
            >
              Cancel
            </button>
          </div>
        </div>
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
          className="mt-1 w-full bg-card ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1 w-full bg-card ring-1 ring-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-primary"
        />
      )}
    </label>
  );
}
