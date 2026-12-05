import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Upload,
  Sparkles,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Globe,
  Send,
  Loader2,
  Database,
  Download,
} from "lucide-react";
import { ALLOWED_IMAGE_MIME_TYPES, DEFAULT_BATCH_BUDGET } from "@/lib/mascot/schemas";
import { exportProductsCsv, importProductsCsv, type CsvProductRow } from "@/lib/mascot/csv";
import { exportLoraTrainingJsonl } from "@/lib/mascot/lora-export";
import { dispatchMascotTool, getMascotAvailability } from "@/lib/mascot/live.functions";
import {
  analyzeMascotImages,
  publishApprovedDraft,
  researchDraftSeo,
} from "@/lib/mascot/batch.functions";
import { supabase } from "@/integrations/supabase/client";
import { uploadProductImage } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/admin/ai-studio")({
  head: () => ({
    meta: [
      { title: "Yarnie AI Studio | Admin | Yarn Sisters" },
      {
        name: "description",
        content:
          "Batch upload mixed product photos, import/export CSV v1, review AI groupings, research SEO, and publish listings.",
      },
    ],
  }),
  component: AdminAiStudioPage,
});

interface QueuedFile {
  id: string;
  file: File;
  base64Data: string;
  checksum: string;
  duplicate: boolean;
  error?: string;
}

interface EditableDraft {
  id: string;
  name: string;
  slug: string;
  description: string;
  pricePkr: string;
  stock: string;
  primaryCategoryId: string;
  imageIds: string[];
  seoTitle: string;
  seoDescription: string;
  publishedSlug?: string;
}

async function fileToBase64AndHash(file: File): Promise<{ base64Data: string; checksum: string }> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const checksum = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return { base64Data: btoa(binary), checksum };
}

function AdminAiStudioPage() {
  const [queued, setQueued] = useState<QueuedFile[]>([]);
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [notes, setNotes] = useState("");
  const [grouping, setGrouping] = useState(false);
  const [busyDraftId, setBusyDraftId] = useState<string | null>(null);
  const [syncingEmbeddings, setSyncingEmbeddings] = useState(false);

  const { data: availability } = useQuery({
    queryKey: ["mascot-availability"],
    queryFn: () => getMascotAvailability(),
  });

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("id, name, slug").order("sort_order");
      return data ?? [];
    },
  });

  async function handleFiles(fileList: FileList | null) {
    if (!fileList) return;
    const files = Array.from(fileList);
    if (queued.length + files.length > DEFAULT_BATCH_BUDGET.maxFiles) {
      toast.error(`Maximum ${DEFAULT_BATCH_BUDGET.maxFiles} photos per batch.`);
      return;
    }

    const seenChecksums = new Set(queued.map((q) => q.checksum));
    const next: QueuedFile[] = [];

    for (const file of files) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
        next.push({
          id: crypto.randomUUID(),
          file,
          base64Data: "",
          checksum: "",
          duplicate: false,
          error: `Unsupported format (${file.type || "unknown"}). Use JPG, PNG, or WebP.`,
        });
        continue;
      }
      if (file.size > DEFAULT_BATCH_BUDGET.maxFileBytes) {
        next.push({
          id: crypto.randomUUID(),
          file,
          base64Data: "",
          checksum: "",
          duplicate: false,
          error: "File exceeds 10 MB limit.",
        });
        continue;
      }

      const { base64Data, checksum } = await fileToBase64AndHash(file);
      const duplicate = seenChecksums.has(checksum);
      seenChecksums.add(checksum);

      next.push({
        id: crypto.randomUUID(),
        file,
        base64Data,
        checksum,
        duplicate,
      });
    }

    setQueued((prev) => [...prev, ...next]);
    toast.success(`Added ${files.length} file(s) to batch queue.`);
  }

  async function handleGroupWithAi() {
    const valid = queued.filter((q) => !q.error && !q.duplicate).slice(0, 12);
    if (valid.length === 0) {
      toast.error("No valid unique photos to group.");
      return;
    }
    setGrouping(true);
    try {
      const { groups } = await analyzeMascotImages({
        data: {
          assets: valid.map((q) => ({
            id: q.id,
            filename: q.file.name,
            mimeType: q.file.type as "image/jpeg" | "image/png" | "image/webp",
            base64Data: q.base64Data,
          })),
          adminNotes: notes.trim() || undefined,
        },
      });

      const defaultCatId = categories?.[0]?.id ?? "";
      setDrafts(
        groups.map((g, idx) => ({
          id: crypto.randomUUID(),
          name: g.suggestedName,
          slug:
            g.suggestedName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "") || `draft-${idx + 1}`,
          description: g.suggestedDescription,
          pricePkr: "",
          stock: "",
          primaryCategoryId: defaultCatId,
          imageIds: g.imageIds,
          seoTitle: "",
          seoDescription: "",
        })),
      );
      toast.success(`Grouped into ${groups.length} draft(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI grouping failed.");
    } finally {
      setGrouping(false);
    }
  }

  async function handleCsvImport(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      const rows = importProductsCsv(text);
      const catBySlug = new Map((categories ?? []).map((c) => [c.slug, c.id]));
      const fallbackCat = categories?.[0]?.id ?? "";

      setDrafts(
        rows.map((r) => ({
          id: r.draft_id || crypto.randomUUID(),
          name: r.name,
          slug: r.slug,
          description: r.description,
          pricePkr: r.price_pkr !== null ? String(r.price_pkr) : "",
          stock: r.stock !== null ? String(r.stock) : "",
          primaryCategoryId: catBySlug.get(r.primary_category_slug) ?? fallbackCat,
          imageIds: r.image_paths.length ? r.image_paths : ["csv-placeholder"],
          seoTitle: r.seo_title,
          seoDescription: r.seo_description,
        })),
      );
      toast.success(`Imported ${rows.length} draft(s) from CSV v1.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid CSV v1 file.");
    }
  }

  function handleCsvExport() {
    const catSlugById = new Map((categories ?? []).map((c) => [c.id, c.slug]));
    const rows: CsvProductRow[] =
      drafts.length > 0
        ? drafts.map((d) => ({
            draft_id: d.id,
            name: d.name,
            slug: d.slug,
            description: d.description,
            price_pkr: d.pricePkr ? Number(d.pricePkr) : null,
            stock: d.stock ? Number(d.stock) : null,
            primary_category_slug: catSlugById.get(d.primaryCategoryId) ?? "",
            secondary_category_slugs: [],
            image_paths: d.imageIds,
            variants_json: [],
            seo_title: d.seoTitle,
            seo_description: d.seoDescription,
            tags: [],
            image_alt_json: {},
            status: d.publishedSlug ? "published" : "ready_for_review",
          }))
        : queued
            .filter((q) => !q.error && !q.duplicate)
            .map((q, idx) => ({
              draft_id: q.id,
              name: q.file.name.replace(/\.[^.]+$/, ""),
              slug: `draft-${idx + 1}`,
              description: notes || "Draft awaiting admin confirmation",
              price_pkr: null,
              stock: null,
              primary_category_slug: "",
              secondary_category_slugs: [],
              image_paths: [q.file.name],
              variants_json: [],
              seo_title: "",
              seo_description: "",
              tags: [],
              image_alt_json: {},
              status: "grouping_review",
            }));

    const csv = exportProductsCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yarnie-drafts-v1.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSyncEmbeddings() {
    setSyncingEmbeddings(true);
    try {
      const res = (await dispatchMascotTool({
        data: { toolName: "syncProductEmbeddings", args: { force: false } },
      })) as { synced: number; totalScanned: number };
      toast.success(`Synced semantic embeddings for ${res.synced} of ${res.totalScanned} product(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sync embeddings.");
    } finally {
      setSyncingEmbeddings(false);
    }
  }

  async function handleExportLoraJsonl() {
    try {
      const [{ data: prods, error: pErr }, { data: cats, error: cErr }] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, slug, description, price, stock")
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
        supabase
          .from("categories")
          .select("id, name, slug, description")
          .order("sort_order", { ascending: true }),
      ]);
      if (pErr) throw new Error(pErr.message);
      if (cErr) throw new Error(cErr.message);

      const jsonl = exportLoraTrainingJsonl(prods ?? [], cats ?? []);
      const blob = new Blob([jsonl], { type: "application/jsonl;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "yarnie-lora-qlora-dataset.jsonl";
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${(prods?.length ?? 0) * 2 + (cats?.length ? 1 : 0)} LoRA/QLoRA training rows.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export LoRA JSONL.");
    }
  }

  async function handleResearchSeo(draft: EditableDraft) {
    setBusyDraftId(draft.id);
    try {
      const catName = categories?.find((c) => c.id === draft.primaryCategoryId)?.name ?? null;
      const res = await researchDraftSeo({
        data: { productName: draft.name, categoryName: catName },
      });
      setDrafts((prev) =>
        prev.map((d) =>
          d.id === draft.id
            ? {
                ...d,
                seoTitle: `${draft.name} | Yarn Sisters`.slice(0, 60),
                seoDescription: res.text.slice(0, 155),
              }
            : d,
        ),
      );
      toast.success(`SEO researched (${res.sources.length} source(s)).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "SEO research failed.");
    } finally {
      setBusyDraftId(null);
    }
  }

  async function handlePublish(draft: EditableDraft) {
    if (!draft.pricePkr || !draft.stock || !draft.primaryCategoryId) {
      toast.error("Please fill Price (PKR), Stock, and Category before publishing.");
      return;
    }
    setBusyDraftId(draft.id);
    try {
      const filesForDraft = queued.filter((q) => draft.imageIds.includes(q.id));
      let uploadedPaths: string[] = [];
      if (filesForDraft.length > 0) {
        uploadedPaths = await Promise.all(filesForDraft.map((q) => uploadProductImage(q.file)));
      }

      const receipt = (await publishApprovedDraft({
        data: {
          idempotencyKey: `publish-${draft.id}`,
          draft: {
            id: draft.id,
            batchId: "studio-batch",
            revision: 1,
            imageIds: draft.imageIds,
            name: draft.name,
            slug: draft.slug,
            description: draft.description,
            pricePkr: Number(draft.pricePkr),
            stock: Number(draft.stock),
            primaryCategoryId: draft.primaryCategoryId,
            secondaryCategoryIds: [],
            seoTitle: draft.seoTitle || undefined,
            seoDescription: draft.seoDescription || undefined,
            seoTags: [],
            publicImagePaths:
              uploadedPaths.length > 0 ? uploadedPaths : ["/products/blush-rose-tote.jpg"],
            confirmedAssetIds: draft.imageIds,
          },
        },
      })) as { slug: string };

      setDrafts((prev) =>
        prev.map((d) => (d.id === draft.id ? { ...d, publishedSlug: receipt.slug } : d)),
      );
      toast.success(`Published ${draft.name}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Publish failed.");
    } finally {
      setBusyDraftId(null);
    }
  }

  return (
    <div className="space-y-6" data-testid="admin-ai-studio">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <h2 className="font-display text-2xl uppercase tracking-wide">
              Yarnie Multi-Product Studio
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Upload mixed photos or import CSV v1, review AI groupings, research SEO, and publish.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncEmbeddings}
            disabled={syncingEmbeddings}
            data-testid="sync-embeddings-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-mono uppercase hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {syncingEmbeddings ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Database className="size-3.5" />
            )}
            Sync Embeddings
          </button>
          <button
            type="button"
            onClick={handleExportLoraJsonl}
            data-testid="export-lora-jsonl-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-mono uppercase hover:border-primary hover:text-primary"
          >
            <Download className="size-3.5" />
            Export LoRA JSONL
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-mono uppercase cursor-pointer hover:border-primary hover:text-primary">
            <FileSpreadsheet className="size-3.5" />
            Import CSV v1
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => handleCsvImport(e.target.files?.[0] ?? null)}
            />
          </label>
          <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 font-mono text-xs uppercase">
            <span
              className={`size-2 rounded-full ${
                availability?.liveAvailable ? "bg-emerald-500" : "bg-muted-foreground"
              }`}
            />
            {availability?.liveAvailable ? "Gemini Connected" : "Gemini Offline"}
          </span>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="rounded-2xl border border-dashed border-border bg-secondary/30 p-6 space-y-4">
        <label className="flex flex-col items-center justify-center gap-2 cursor-pointer text-center">
          <Upload className="size-7 text-primary" />
          <span className="text-sm font-medium">
            Select mixed product photos (JPG, PNG, WebP · max {DEFAULT_BATCH_BUDGET.maxFiles} files)
          </span>
          <span className="text-xs text-muted-foreground">
            Exact duplicates are automatically flagged by SHA-256 checksum.
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>

        <div>
          <label className="block font-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Batch Voice / Text Notes (Optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="e.g., Pink tulip bouquet 2400 PKR stock 2; daisy keychains 450 PKR..."
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* Queue Summary */}
      {queued.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Queued Assets ({queued.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGroupWithAi}
                disabled={grouping}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-mono uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {grouping ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                {grouping ? "Grouping..." : "Group with AI"}
              </button>
              <button
                type="button"
                onClick={handleCsvExport}
                className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-1.5 text-xs font-mono uppercase hover:border-primary hover:text-primary"
              >
                <FileSpreadsheet className="size-3.5" />
                Export CSV v1
              </button>
            </div>
          </div>
          <ul className="divide-y divide-border text-sm">
            {queued.map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                <span className="truncate font-medium">{item.file.name}</span>
                {item.error ? (
                  <span className="inline-flex items-center gap-1 text-xs text-destructive">
                    <AlertCircle className="size-3.5" />
                    {item.error}
                  </span>
                ) : item.duplicate ? (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                    <AlertCircle className="size-3.5" />
                    Duplicate checksum
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                    <CheckCircle2 className="size-3.5" />
                    Ready ({Math.round(item.file.size / 1024)} KB)
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Draft Review & Publish */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Product Drafts ({drafts.length})
            </h3>
            <button
              type="button"
              onClick={handleCsvExport}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-mono uppercase hover:border-primary"
            >
              <FileSpreadsheet className="size-3.5" />
              Export Drafts CSV
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {drafts.map((d) => (
              <div key={d.id} className="rounded-2xl border border-border bg-card p-4 space-y-3">
                <input
                  value={d.name}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((x) => (x.id === d.id ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  placeholder="Product name"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    placeholder="PKR Price"
                    value={d.pricePkr}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, pricePkr: e.target.value } : x)),
                      )
                    }
                    className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Stock"
                    value={d.stock}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, stock: e.target.value } : x)),
                      )
                    }
                    className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                  />
                  <select
                    value={d.primaryCategoryId}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((x) =>
                          x.id === d.id ? { ...x, primaryCategoryId: e.target.value } : x,
                        ),
                      )
                    }
                    className="rounded-xl border border-border bg-background px-2 py-1.5 text-xs"
                  >
                    {(categories ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={d.description}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((x) => (x.id === d.id ? { ...x, description: e.target.value } : x)),
                    )
                  }
                  placeholder="Description"
                  className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyDraftId === d.id}
                    onClick={() => handleResearchSeo(d)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-mono uppercase hover:border-primary"
                  >
                    <Globe className="size-3.5" />
                    SEO
                  </button>
                  {d.publishedSlug ? (
                    <span className="text-xs font-mono text-emerald-600 uppercase">
                      Published ({d.publishedSlug})
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyDraftId === d.id}
                      onClick={() => handlePublish(d)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-mono uppercase text-primary-foreground hover:opacity-90"
                    >
                      <Send className="size-3.5" />
                      Publish
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
