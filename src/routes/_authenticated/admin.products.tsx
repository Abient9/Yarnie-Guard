import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Upload, X, Star, StarOff, Search, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { productImageUrl, uploadProductImage } from "@/lib/storage";
import { formatPKR, slugify } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/products")({
  component: AdminProducts,
});

type ProductForm = {
  id?: string;
  slug: string;
  name: string;
  description: string;
  price: string;
  stock: string;
  category_id: string;
  images: string[];
  is_featured: boolean;
  is_active: boolean;
};

const EMPTY_FORM: ProductForm = {
  slug: "",
  name: "",
  description: "",
  price: "",
  stock: "1",
  category_id: "",
  images: [],
  is_featured: false,
  is_active: true,
};

function AdminProducts() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<ProductForm | null>(null);
  const [search, setSearch] = useState("");


  const { data: products } = useQuery({
    queryKey: ["admin", "products"],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, slug, name, description, price, stock, images, is_featured, is_active, category_id")
        .order("created_at", { ascending: false });
      return data ?? [];

    },
  });

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await supabase.from("categories").select("id, name").order("sort_order")).data ?? [],
  });

  async function toggleFeatured(id: string, current: boolean) {
    await supabase.from("products").update({ is_featured: !current }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin", "products"] });
    qc.invalidateQueries({ queryKey: ["products"] });
  }

  async function toggleActive(id: string, current: boolean) {
    await supabase.from("products").update({ is_active: !current }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin", "products"] });
    qc.invalidateQueries({ queryKey: ["products"] });
  }

  async function deleteProduct(id: string) {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["admin", "products"] });
    }
  }

  const filtered = search.trim()
    ? (products ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
    : products ?? [];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-3">
        <h2 className="font-display text-3xl uppercase">Products ({filtered.length})</h2>
        <button
          onClick={() => setEditing({ ...EMPTY_FORM })}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-mono text-[10px] uppercase tracking-widest px-4 py-2 rounded-full hover:opacity-90 shrink-0"
        >
          <Plus className="size-3.5" /> Add product
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products by name…"
          aria-label="Search products by name"
          className="w-full bg-card ring-1 ring-border rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-primary"
        />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3" style={{ minHeight: products ? undefined : "400vh" }}>
        {!products && [...Array(24)].map((_, i) => (
          <div key={`sk-${i}`} className="p-3 bg-card ring-1 ring-border rounded-2xl">
            <div className="aspect-[4/3] rounded-lg bg-muted mb-2 skeleton-shimmer" />
            <div className="h-6 bg-muted rounded mb-2 skeleton-shimmer" />
            <div className="h-4 w-2/3 bg-muted rounded skeleton-shimmer" />
          </div>
        ))}
        {filtered.map((p) => (

          <div key={p.id} className={`p-3 bg-card ring-1 ring-border rounded-2xl ${!p.is_active ? "opacity-50" : ""}`}>
            <div className="aspect-[4/3] rounded-lg overflow-hidden bg-muted mb-2">
              {p.images?.[0] ? (
                <img src={productImageUrl(p.images[0])} alt="" loading="lazy" decoding="async" width={48} height={48} className="w-full h-full object-cover" />
              ) : null}
            </div>
            <div className="flex justify-between items-start gap-2 mb-1">
              <p className="font-display text-lg truncate">{p.name}</p>
              <button onClick={() => toggleFeatured(p.id, p.is_featured)} className="text-primary shrink-0" aria-label="Toggle featured">
                {p.is_featured ? <Star className="size-4 fill-current" /> : <StarOff className="size-4" />}
              </button>
            </div>
            <p className="font-mono text-xs text-muted-foreground mb-2">
              {formatPKR(p.price)} · {p.stock} in stock
            </p>
            <div className="flex gap-1">
              <button
                onClick={() => setEditing({
                  id: p.id,
                  slug: p.slug,
                  name: p.name,
                  description: p.description ?? "",
                  price: String(p.price),
                  stock: String(p.stock),
                  category_id: p.category_id ?? "",
                  images: p.images ?? [],
                  is_featured: p.is_featured,
                  is_active: p.is_active,
                })}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg ring-1 ring-border hover:ring-primary text-xs font-mono uppercase"
              >
                <Pencil className="size-3" /> Edit
              </button>
              <button
                onClick={() => toggleActive(p.id, p.is_active)}
                className="px-3 py-2 rounded-lg ring-1 ring-border hover:ring-primary text-xs font-mono uppercase"
              >
                {p.is_active ? "Hide" : "Show"}
              </button>
              <button
                onClick={() => deleteProduct(p.id)}
                className="px-3 py-2 rounded-lg ring-1 ring-border hover:ring-destructive hover:text-destructive"
                aria-label="Delete"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <ProductEditor
          form={editing}
          categories={categories ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["admin", "products"] });
            qc.invalidateQueries({ queryKey: ["products"] });
          }}
        />
      )}
    </div>
  );
}

function ProductEditor({
  form: initial,
  categories,
  onClose,
  onSaved,
}: {
  form: ProductForm;
  categories: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ProductForm>(initial);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isNew = !form.id;

  type VariantRow = {
    id?: string;
    size: string;
    color: string;
    stock: string;
    price_adjustment: string;
    _deleted?: boolean;
  };
  const [variants, setVariants] = useState<VariantRow[]>([]);

  useQuery({
    queryKey: ["admin", "variants", form.id],
    enabled: !!form.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("product_variants")
        .select("id, size, color, stock, price_adjustment")
        .eq("product_id", form.id!)
        .order("created_at");
      setVariants(
        (data ?? []).map((v) => ({
          id: v.id,
          size: v.size ?? "",
          color: v.color ?? "",
          stock: String(v.stock ?? 0),
          price_adjustment: String(v.price_adjustment ?? 0),
        })),
      );
      return data ?? [];
    },
  });

  function updateVariant(idx: number, patch: Partial<VariantRow>) {
    setVariants((vs) => vs.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  }
  function addVariant() {
    setVariants((vs) => [...vs, { size: "", color: "", stock: "0", price_adjustment: "0" }]);
  }
  function removeVariant(idx: number) {
    setVariants((vs) => {
      const row = vs[idx];
      if (row.id) return vs.map((v, i) => (i === idx ? { ...v, _deleted: true } : v));
      return vs.filter((_, i) => i !== idx);
    });
  }


  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    setUploading(true);
    try {
      const paths: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name} too large (max 5MB)`);
          continue;
        }
        paths.push(await uploadProductImage(file));
      }
      setForm({ ...form, images: [...form.images, ...paths] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function save() {
    if (!form.name || !form.price) {
      toast.error("Name and price required");
      return;
    }
    for (const v of variants) {
      if (v._deleted) continue;
      if (!v.size && !v.color) {
        toast.error("Each variant needs a size or color.");
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        slug: form.slug || slugify(form.name),
        name: form.name,
        description: form.description || null,
        price: Number(form.price),
        stock: Number(form.stock) || 0,
        category_id: form.category_id || null,
        images: form.images,
        is_featured: form.is_featured,
        is_active: form.is_active,
      };
      let productId = form.id;
      if (isNew) {
        const { data, error } = await supabase.from("products").insert(payload).select("id").single();
        if (error) throw error;
        productId = data.id;
      } else {
        const { error } = await supabase.from("products").update(payload).eq("id", form.id!);
        if (error) throw error;
      }

      // Sync variants
      for (const v of variants) {
        if (v._deleted && v.id) {
          const { error } = await supabase.from("product_variants").delete().eq("id", v.id);
          if (error) throw error;
          continue;
        }
        if (v._deleted) continue;
        const row = {
          product_id: productId!,
          size: v.size || null,
          color: v.color || null,
          stock: Number(v.stock) || 0,
          price_adjustment: Number(v.price_adjustment) || 0,
        };
        if (v.id) {
          const { error } = await supabase.from("product_variants").update(row).eq("id", v.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("product_variants").insert(row);
          if (error) throw error;
        }
      }

      toast.success(isNew ? "Product created" : "Product updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }


  return (
    <div className="fixed inset-0 z-50 bg-foreground/60 grid place-items-end sm:place-items-center p-0 sm:p-4 animate-fade" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-background w-full sm:max-w-2xl sm:rounded-2xl rounded-t-3xl max-h-[95vh] overflow-y-auto"
      >
        <div className="sticky top-0 bg-background z-10 flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-display text-2xl uppercase">{isNew ? "New product" : "Edit product"}</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <Field label="Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v, slug: isNew ? slugify(v) : form.slug })} />
          <Field label="Slug (URL)" value={form.slug} onChange={(v) => setForm({ ...form, slug: slugify(v) })} />
          <Field label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} textarea />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (PKR) *" type="number" value={form.price} onChange={(v) => setForm({ ...form, price: v })} />
            <Field label="Stock" type="number" value={form.stock} onChange={(v) => setForm({ ...form, stock: v })} />
          </div>
          <label className="block">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Category</span>
            <div className="relative mt-1">
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="appearance-none w-full bg-card ring-1 ring-border rounded-xl pl-4 pr-10 py-3 text-sm focus:outline-none focus:ring-primary cursor-pointer"
              >
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            </div>
          </label>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Images</p>
            {form.images.length > 0 && (
              <div className="grid grid-cols-4 gap-2 mb-3">
                {form.images.map((img, i) => (
                  <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-muted">
                    <img src={productImageUrl(img)} alt="" loading="lazy" decoding="async" width={120} height={120} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, images: form.images.filter((_, idx) => idx !== i) })}
                      className="absolute top-1 right-1 bg-foreground text-background rounded-full p-1"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-3 ring-1 ring-dashed ring-border rounded-xl hover:ring-primary text-sm">
              <Upload className="size-4" />
              {uploading ? "Uploading..." : "Upload images"}
              <input type="file" multiple accept="image/*" onChange={handleUpload} disabled={uploading} className="hidden" />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Variants (colors / sizes)</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Optional. Har variant ka apna stock aur price adjustment.</p>
              </div>
              <button
                type="button"
                onClick={addVariant}
                className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest px-3 py-1.5 rounded-full ring-1 ring-border hover:ring-primary shrink-0"
              >
                <Plus className="size-3" /> Add variant
              </button>
            </div>

            {variants.filter((v) => !v._deleted).length === 0 ? (
              <div className="text-xs text-muted-foreground italic px-4 py-6 ring-1 ring-dashed ring-border rounded-xl text-center">
                No variants yet. Click "Add variant" to add sizes / colors.
              </div>
            ) : (
              <div className="space-y-3">
                {variants.map((v, i) =>
                  v._deleted ? null : (
                    <div key={v.id ?? `new-${i}`} className="relative bg-card ring-1 ring-border rounded-xl p-3 pr-11">
                      <button
                        type="button"
                        onClick={() => removeVariant(i)}
                        className="absolute top-2 right-2 p-1.5 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Remove variant"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <VariantField
                          label="Size"
                          placeholder="e.g. M"
                          value={v.size}
                          onChange={(val) => updateVariant(i, { size: val })}
                        />
                        <VariantField
                          label="Color"
                          placeholder="e.g. Black"
                          value={v.color}
                          onChange={(val) => updateVariant(i, { color: val })}
                        />
                        <VariantField
                          label="Stock"
                          type="number"
                          placeholder="0"
                          value={v.stock}
                          onChange={(val) => updateVariant(i, { stock: val })}
                        />
                        <VariantField
                          label="Price +/- (PKR)"
                          type="number"
                          placeholder="0"
                          value={v.price_adjustment}
                          onChange={(val) => updateVariant(i, { price_adjustment: val })}
                        />
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>




          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                className="size-4"
              />
              Featured on homepage
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="size-4"
              />
              Active
            </label>
          </div>

          <div className="flex gap-2 pt-4 border-t border-border">
            <button
              onClick={save}
              disabled={saving}
              className="flex-1 bg-primary text-primary-foreground font-mono text-xs uppercase tracking-widest py-3 rounded-full hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : isNew ? "Create product" : "Save changes"}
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
          rows={4}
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

function VariantField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full bg-background ring-1 ring-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-primary"
      />
    </label>
  );
}

