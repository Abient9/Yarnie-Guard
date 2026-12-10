import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  PanelRight,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Store,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { YarnieAvatar, type YarnieVisualState } from "./yarnie-avatar";
import { useAuth, useIsAdmin } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { productImageUrl, uploadProductImage } from "@/lib/storage";
import { formatPKR } from "@/lib/format";
import {
  dispatchMascotTool,
  getAdminDailyBrief,
  getMascotAvailability,
  sendMascotTextMessage,
} from "@/lib/mascot/live.functions";
import {
  clearMascotHistory,
  loadMascotHistory,
  saveMascotMessage,
} from "@/lib/mascot/history.functions";
import { analyzeMascotImages } from "@/lib/mascot/batch.functions";
import { ALLOWED_IMAGE_MIME_TYPES, DEFAULT_BATCH_BUDGET } from "@/lib/mascot/schemas";
import { importProductsCsv, neutralizeCsvCell } from "@/lib/mascot/csv";
import {
  useLiveVoice,
  type ChatProductCard,
  type TableAttachment,
  type VoiceAttachedImage,
} from "@/lib/mascot/use-live-voice";
import { speakMascotAnnouncement } from "@/lib/mascot/speak-announcement";
import { supabase } from "@/integrations/supabase/client";

interface SelectedPhoto {
  id: string;
  file: File;
  filename: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  base64Data: string;
  previewUrl: string;
  checksum: string;
  duplicate: boolean;
  uploadedPath?: string;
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

function FormattedBubbleText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  const renderInline = (line: string) => {
    const segments = line.split(/(\*\*[^*]+\*\*)/g);
    return segments.map((seg, i) => {
      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
        return (
          <strong key={i} className="font-semibold">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return <span key={i}>{seg}</span>;
    });
  };

  return (
    <div className="space-y-1">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const isBullet = /^([-*•]|\d+\.)\s+/.test(trimmed);
        return (
          <p key={idx} className={isBullet ? "pl-2 leading-relaxed" : "leading-relaxed"}>
            {renderInline(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

const CUSTOMER_SUGGESTIONS = [
  "Recommend something nice",
  "Track my order",
  "Show me gift ideas",
];

const ADMIN_SUGGESTIONS = [
  "Run a security check",
  "Today's orders & pending",
  "Trending crochet ideas",
  "Add a new product",
];

export function MascotWidget({
  onSideDockChange,
}: {
  onSideDockChange?: (sideOpen: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [sendingText, setSendingText] = useState(false);
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [analyzingPhotos, setAnalyzingPhotos] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [quickForm, setQuickForm] = useState<"none" | "custom_order" | "add_product">("none");
  const [customForm, setCustomForm] = useState({ name: "", phone: "", description: "", budget: "" });
  const [productForm, setProductForm] = useState({ name: "", price: "", stock: "5" });
  const [submittingForm, setSubmittingForm] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"compact" | "side" | "fullscreen">("compact");
  const { cart } = useCart();

  const reduceMotion = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pendingUploadedPathsRef = useRef<string[]>([]);
  const photosRef = useRef<SelectedPhoto[]>([]);
  photosRef.current = photos;
  const { user } = useAuth();
  const { data: isAdmin } = useIsAdmin();
  const queryClient = useQueryClient();
  const router = useRouter();

  const syncStoreUi = () => {
    queryClient.invalidateQueries();
    router.invalidate();
  };

  const { data: availability } = useQuery({
    queryKey: ["mascot-availability"],
    queryFn: () => getMascotAvailability(),
    staleTime: 5 * 60_000,
  });

  async function ensurePhotosUploaded(list: SelectedPhoto[]): Promise<VoiceAttachedImage[]> {
    const unique = list.filter((p) => !p.duplicate);
    if (unique.length === 0) return [];
    const results = await Promise.all(
      unique.map(async (p) => {
        if (p.uploadedPath) return { photo: p, path: p.uploadedPath };
        try {
          const path = await uploadProductImage(p.file);
          p.uploadedPath = path;
          return { photo: p, path };
        } catch {
          return null;
        }
      }),
    );
    const valid = results.filter(
      (r): r is { photo: SelectedPhoto; path: string } => r !== null,
    );
    if (valid.length > 0) {
      pendingUploadedPathsRef.current = valid.map((v) => v.path);
    }
    return valid.map((v) => ({
      filename: v.photo.filename,
      mimeType: v.photo.mimeType,
      base64Data: v.photo.base64Data,
      uploadedPath: v.path,
    }));
  }

  const liveAvailable = availability?.liveAvailable ?? false;
  const voice = useLiveVoice({
    onToolMutated: syncStoreUi,
    onAddToCart: (item) => {
      cart.add(item);
      toast.success(`Added ${item.name} to cart`);
    },
    onMessageAppended: (entry) => {
      if (!user?.id || entry.speaker === "system") return;
      void saveMascotMessage({
        data: {
          roleContext: isAdmin ? "admin" : "customer",
          speaker: entry.speaker,
          text: entry.text,
          metadata: {
            ...(entry.productCards ? { productCards: entry.productCards } : {}),
            ...(entry.categoryCards ? { categoryCards: entry.categoryCards } : {}),
            ...(entry.tableAttachment ? { tableAttachment: entry.tableAttachment } : {}),
          },
        },
      }).catch(() => {});
    },
    resolvePendingImages: async () => {
      const currentAttached = photosRef.current.filter((p) => !p.duplicate);
      if (currentAttached.length > 0) {
        const uploaded = await ensurePhotosUploaded(currentAttached);
        if (uploaded.length > 0) {
          return uploaded.map((u) => u.uploadedPath);
        }
      }
      return pendingUploadedPathsRef.current;
    },
    getVoiceAttachedImages: async () => {
      return ensurePhotosUploaded(photosRef.current);
    },
    onImagesAttached: () => {
      pendingUploadedPathsRef.current = [];
      setPhotos([]);
    },
  });

  const hydratedUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || hydratedUserRef.current === user.id) return;
    hydratedUserRef.current = user.id;
    let cancelled = false;
    void loadMascotHistory()
      .then((rows) => {
        if (cancelled || !rows || rows.length === 0) return;
        voice.hydrateTranscript(
          rows.map((r) => ({
            id: r.id,
            speaker: r.speaker,
            text: r.text,
            ...(Array.isArray(r.metadata?.productCards)
              ? { productCards: r.metadata.productCards as unknown as ChatProductCard[] }
              : {}),
            ...(Array.isArray(r.metadata?.categoryCards)
              ? {
                  categoryCards: r.metadata.categoryCards as unknown as Array<{
                    id: string;
                    name: string;
                    slug: string;
                  }>,
                }
              : {}),
            ...(r.metadata?.tableAttachment
              ? { tableAttachment: r.metadata.tableAttachment as unknown as TableAttachment }
              : {}),
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, voice.hydrateTranscript]);

  useEffect(() => {
    onSideDockChange?.(open && layoutMode === "side");
  }, [open, layoutMode, onSideDockChange]);

  const { data: adminBrief } = useQuery({
    queryKey: ["mascot-admin-brief", user?.id, isAdmin],
    enabled: Boolean(user && isAdmin),
    queryFn: () => getAdminDailyBrief(),
    staleTime: 60_000,
  });

  // Once-per-day automatic admin voice greeting on first visit
  useEffect(() => {
    if (!user || !isAdmin || !adminBrief?.isAdmin) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    const storageKey = `yarnie_admin_greeted_${todayKey}_${user.id}`;
    try {
      if (localStorage.getItem(storageKey)) return;
      localStorage.setItem(storageKey, "1");
    } catch {
      // ignore storage errors
    }

    const spoken =
      adminBrief.todayCount > 0 || adminBrief.pendingOrdersCount > 0
        ? `Assalam-o-Alaikum! You are signed in as Admin. Today you have ${adminBrief.todayCount} orders worth ${adminBrief.todayRevenuePkr} rupees, and ${adminBrief.pendingOrdersCount} orders are pending. Tell me what you would like to do.`
        : `Assalam-o-Alaikum! You are signed in as Admin. Today you have 0 orders so far. Tell me if you want to add products or check your store.`;

    speakMascotAnnouncement(spoken);
  }, [user, isAdmin, adminBrief]);

  // Realtime new-order & custom-order voice alerts for Admin
  useEffect(() => {
    if (!user || !isAdmin) return;

    const channel = supabase
      .channel(`yarnie-admin-orders-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new as { order_number?: string; total?: number };
          const orderNum = row.order_number || "New order";
          const total = Number(row.total || 0);
          queryClient.invalidateQueries({ queryKey: ["mascot-admin-brief"] });
          const msg = `New order **${orderNum}** arrived for **PKR ${total.toLocaleString()}**! Tell me what you'd like to do.`;
          voice.appendTranscript("yarnie", msg);
          speakMascotAnnouncement(
            `New order ${orderNum} arrived for ${total} rupees! Tell me what you would like to do.`,
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "custom_orders" },
        (payload) => {
          const row = payload.new as { request_number?: string };
          const reqNum = row.request_number || "New custom request";
          queryClient.invalidateQueries({ queryKey: ["mascot-admin-brief"] });
          const msg = `New custom order request **${reqNum}** just arrived! Tell me if you'd like to review it.`;
          voice.appendTranscript("yarnie", msg);
          speakMascotAnnouncement(
            `New custom order request ${reqNum} just arrived! Tell me what you would like to do.`,
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, isAdmin, queryClient, voice]);

  // Clear live session, photos & private transcript on signout or role change
  const roleKey = `${user?.id ?? "anon"}:${Boolean(isAdmin)}`;
  const prevRoleKeyRef = useRef(roleKey);
  useEffect(() => {
    if (prevRoleKeyRef.current !== roleKey) {
      prevRoleKeyRef.current = roleKey;
      voice.stop();
      voice.clearTranscript();
      setPhotos([]);
      setInlineNotice(null);
      voice.clearTableAttachment();
    }
  }, [roleKey, voice]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [voice.transcript, sendingText, analyzingPhotos]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
    }
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const isVoiceActive =
    voice.status === "connecting" ||
    voice.status === "listening" ||
    voice.status === "thinking" ||
    voice.status === "speaking";

  async function submitMessage(raw: string) {
    const clean = raw.trim();
    const attachedPhotos = photos.filter((p) => !p.duplicate);
    if ((!clean && attachedPhotos.length === 0) || sendingText || analyzingPhotos) return;

    setInlineNotice(null);
    setTextInput("");
    if (attachedPhotos.length > 0) {
      setPhotos([]);
    }

    if (isVoiceActive && attachedPhotos.length === 0 && clean && voice.sendText(clean)) {
      return;
    }

    setSendingText(true);
    try {
      let uploadedPaths: string[] = [];
      if (attachedPhotos.length > 0) {
        setAnalyzingPhotos(true);
        const results = await Promise.allSettled(
          attachedPhotos.map((p) => uploadProductImage(p.file)),
        );
        uploadedPaths = results
          .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
          .map((r) => r.value);

        if (uploadedPaths.length === 0) {
          setInlineNotice("Could not upload product image(s) to storage. Please check admin permissions.");
          setAnalyzingPhotos(false);
          setSendingText(false);
          return;
        }
        pendingUploadedPathsRef.current = uploadedPaths;
      }

      // If user sent only photos without a prompt, analyze/group them and ask for missing price/stock
      if (attachedPhotos.length > 0 && !clean) {
        voice.appendTranscript("user", `📷 Sent ${uploadedPaths.length} product photo(s)`);
        try {
          const { groups } = await analyzeMascotImages({
            data: {
              assets: attachedPhotos.map((p) => ({
                id: p.id,
                filename: p.filename,
                mimeType: p.mimeType,
                base64Data: p.base64Data,
              })),
            },
          });
          if (groups.length === 0) {
            voice.appendTranscript(
              "yarnie",
              "Photos uploaded! Tell me the product name, PKR price, and stock so I can add it to the store.",
            );
          } else {
            const list = groups
              .map(
                (g, i) =>
                  `${i + 1}. ${g.suggestedName} (${g.imageIds.length} photo${g.imageIds.length > 1 ? "s" : ""})${g.ambiguous ? " — please confirm" : ""}`,
              )
              .join("\n");
            voice.appendTranscript(
              "yarnie",
              `Uploaded ${uploadedPaths.length} photo(s) and found ${groups.length} item(s):\n${list}\n\nReply with the PKR price & stock and I'll publish them with these photos!`,
            );
          }
        } catch {
          voice.appendTranscript(
            "yarnie",
            `Uploaded ${uploadedPaths.length} photo(s)! Tell me the product name, PKR price, and stock to add it to the catalog.`,
          );
        }
        return;
      }

      const displayUserText =
        uploadedPaths.length > 0 ? `${clean}\n📷 Attached ${uploadedPaths.length} photo(s)` : clean;
      voice.appendTranscript("user", displayUserText);

      const pathsForTurn =
        uploadedPaths.length > 0 ? uploadedPaths : pendingUploadedPathsRef.current;
      const serverMessage =
        pathsForTurn.length > 0
          ? `${clean}\n\n[Uploaded image paths: ${JSON.stringify(pathsForTurn)}]`
          : clean;

      const history = voice.transcript
        .filter((t) => t.speaker === "user" || t.speaker === "yarnie")
        .map((t) => ({ speaker: t.speaker as "user" | "yarnie", text: t.text }));

      const {
        reply,
        attachment,
        productCards: cards,
        categoryCards: catCards,
        addedCartItems,
      } = await sendMascotTextMessage({
        data: { message: serverMessage, history },
      });
      if (cards && cards.length > 0 && pendingUploadedPathsRef.current.length > 0) {
        pendingUploadedPathsRef.current = [];
      }
      if (addedCartItems && addedCartItems.length > 0) {
        for (const item of addedCartItems) {
          cart.add(item);
        }
        toast.success(`Added ${addedCartItems.length} item(s) to cart`);
      }
      voice.appendTranscript("yarnie", reply, {
        productCards: cards && cards.length > 0 ? cards : undefined,
        categoryCards: catCards && catCards.length > 0 ? catCards : undefined,
        tableAttachment: attachment ?? undefined,
      });
      syncStoreUi();
    } catch {
      setInlineNotice("Could not reach Yarnie right now. Please try again.");
    } finally {
      setAnalyzingPhotos(false);
      setSendingText(false);
    }
  }

  async function handleQuickCustomOrder(e: React.FormEvent) {
    e.preventDefault();
    if (submittingForm) return;
    setInlineNotice(null);
    setSubmittingForm(true);
    try {
      const res = (await dispatchMascotTool({
        data: {
          toolName: "createCustomOrder",
          args: {
            contactName: customForm.name.trim(),
            contactPhone: customForm.phone.trim(),
            description: customForm.description.trim(),
            budget: customForm.budget ? Number(customForm.budget) : undefined,
          },
        },
      })) as { customOrder?: { request_number: string } };
      setQuickForm("none");
      setCustomForm({ name: "", phone: "", description: "", budget: "" });
      voice.appendTranscript(
        "yarnie",
        `Your custom order **${res.customOrder?.request_number ?? ""}** is submitted! Our team will send you a quote soon.`,
      );
      syncStoreUi();
    } catch (err) {
      setInlineNotice(err instanceof Error ? err.message : "Could not submit custom order.");
    } finally {
      setSubmittingForm(false);
    }
  }

  async function handleQuickAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (submittingForm) return;
    setInlineNotice(null);
    setSubmittingForm(true);
    try {
      const res = (await dispatchMascotTool({
        data: {
          toolName: "createProduct",
          args: {
            name: productForm.name.trim(),
            pricePkr: Number(productForm.price),
            stock: Number(productForm.stock || 1),
          },
        },
      })) as { product?: { name: string; price: number; slug: string } };
      setQuickForm("none");
      setProductForm({ name: "", price: "", stock: "5" });
      voice.appendTranscript(
        "yarnie",
        `Added **${res.product?.name}** at **PKR ${res.product?.price}**! You can edit or delete it anytime by asking me.`,
      );
      syncStoreUi();
    } catch (err) {
      setInlineNotice(err instanceof Error ? err.message : "Could not add product.");
    } finally {
      setSubmittingForm(false);
    }
  }

  function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    submitMessage(textInput);
  }

  async function handleSelectPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setInlineNotice(null);
    const files = Array.from(fileList).slice(0, 12);
    const seen = new Set(photos.map((p) => p.checksum));
    const added: SelectedPhoto[] = [];

    for (const file of files) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
        setInlineNotice(`Skipped ${file.name} (use JPG, PNG, or WebP).`);
        continue;
      }
      if (file.size > DEFAULT_BATCH_BUDGET.maxFileBytes) {
        setInlineNotice(`Skipped ${file.name} (max 10 MB).`);
        continue;
      }
      const { base64Data, checksum } = await fileToBase64AndHash(file);
      const duplicate = seen.has(checksum);
      seen.add(checksum);
      added.push({
        id: crypto.randomUUID(),
        file,
        filename: file.name,
        mimeType: file.type as SelectedPhoto["mimeType"],
        base64Data,
        previewUrl: URL.createObjectURL(file),
        checksum,
        duplicate,
      });
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added].slice(0, 12));
      if (isVoiceActive) {
        void ensurePhotosUploaded(added)
          .then((imgs) => {
            if (imgs.length > 0) {
              voice.sendImagesContext(imgs);
            }
          })
          .catch(() => {});
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleCsvUpload(file: File | null) {
    if (!file) return;
    setInlineNotice(null);
    try {
      const text = await file.text();
      const rows = importProductsCsv(text);
      if (rows.length === 0) {
        setInlineNotice("CSV file is empty.");
        return;
      }

      voice.appendTranscript("user", `Imported CSV: ${file.name} (${rows.length} row(s))`);
      let createdCount = 0;
      let skippedCount = 0;

      for (const row of rows.slice(0, 15)) {
        if (!row.name || row.price_pkr === null || row.stock === null) {
          skippedCount++;
          continue;
        }
        await dispatchMascotTool({
          data: {
            toolName: "createProduct",
            args: {
              name: row.name,
              pricePkr: row.price_pkr,
              stock: row.stock,
              description: row.description || undefined,
              slug: row.slug || undefined,
              categorySlug: row.primary_category_slug || undefined,
            },
          },
        });
        createdCount++;
      }

      voice.appendTranscript(
        "yarnie",
        `Added **${createdCount}** product(s) from your CSV!${skippedCount > 0 ? ` (${skippedCount} row(s) skipped due to missing price or stock.)` : ""}`,
      );
      syncStoreUi();
    } catch (err) {
      setInlineNotice(err instanceof Error ? err.message : "Could not import CSV file.");
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  }

  function handleExportComparisonCsv(att: TableAttachment) {
    const header =
      att.kind === "price_preview"
        ? "name,slug,current_price_pkr,proposed_price_pkr,stock"
        : "name,slug,price_pkr,stock";
    const lines = att.rows.map((r) => {
      const safeName = `"${neutralizeCsvCell(r.name).replace(/"/g, '""')}"`;
      const safeSlug = `"${neutralizeCsvCell(r.slug).replace(/"/g, '""')}"`;
      return att.kind === "price_preview"
        ? `${safeName},${safeSlug},${r.oldPrice},${r.newPrice ?? r.oldPrice},${r.stock}`
        : `${safeName},${safeSlug},${r.oldPrice},${r.stock}`;
    });
    const csv = "\uFEFF" + [header, ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      att.kind === "price_preview"
        ? "yarnie-price-comparison.csv"
        : "yarnie-products-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleApplyBulkPrice(att: TableAttachment) {
    if (att.percentChange === undefined || submittingForm) return;
    setSubmittingForm(true);
    try {
      const res = (await dispatchMascotTool({
        data: {
          toolName: "applyBulkPriceChange",
          args: {
            percentChange: att.percentChange,
            categorySlug: att.categorySlug ?? undefined,
          },
        },
      })) as { updatedCount?: number };
      voice.clearTableAttachment();
      voice.appendTranscript(
        "yarnie",
        `Updated prices for **${res.updatedCount ?? att.rows.length}** product(s) (${att.percentChange > 0 ? `+${att.percentChange}` : att.percentChange}%).`,
      );
      syncStoreUi();
    } catch (err) {
      setInlineNotice(err instanceof Error ? err.message : "Could not apply bulk price update.");
    } finally {
      setSubmittingForm(false);
    }
  }

  const visibleMessages = voice.transcript.filter(
    (entry) => entry.speaker === "user" || entry.speaker === "yarnie",
  );

  const avatarState: YarnieVisualState = !liveAvailable
    ? "offline"
    : sendingText || analyzingPhotos || voice.status === "thinking"
      ? "thinking"
      : voice.status === "listening" || voice.status === "speaking"
        ? voice.status
        : "idle";

  const badgeLabel = !liveAvailable
    ? "Offline"
    : !user
      ? "Sign in"
      : sendingText || analyzingPhotos
        ? "Thinking"
        : isVoiceActive
          ? voice.status
          : "Online";

  const suggestions = isAdmin ? ADMIN_SUGGESTIONS : CUSTOMER_SUGGESTIONS;

  const panelPositionClass =
    layoutMode === "fullscreen"
      ? "fixed inset-2 sm:inset-4 z-50 flex flex-col"
      : layoutMode === "side"
        ? "fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[440px] md:w-[480px] flex flex-col"
        : "fixed bottom-24 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-3";

  const panelSizeClass =
    layoutMode === "fullscreen"
      ? "w-full h-full rounded-2xl bg-card text-card-foreground border border-border shadow-tactile overflow-hidden flex flex-col"
      : layoutMode === "side"
        ? "w-full h-full sm:rounded-l-2xl bg-card text-card-foreground border-l border-border shadow-tactile overflow-hidden flex flex-col"
        : "w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-card text-card-foreground border border-border shadow-tactile overflow-hidden flex flex-col";

  const chatHeightClass =
    layoutMode === "compact" ? "h-56" : "flex-1 min-h-0";

  return (
    <div className={panelPositionClass} data-testid="yarnie-root">
      <AnimatePresence>
        {open && (
          <motion.section
            key="yarnie-panel"
            role="dialog"
            aria-modal="false"
            aria-label="Yarnie, shopping assistant and store guard"
            data-testid="yarnie-panel"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: reduceMotion ? 0.15 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={panelSizeClass}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-secondary/60 border-b border-border">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative -mt-1 cursor-pointer" title="Yarnie — shopping assistant and store guard">
                  <YarnieAvatar state={avatarState} size={40} showPaws />
                  <span
                    className="absolute -bottom-0.5 -right-1 grid place-items-center size-4.5 rounded-full bg-[oklch(0.62_0.11_150)] text-white ring-2 ring-card"
                    title="Store Guard on duty"
                  >
                    <ShieldCheck className="size-2.5" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl leading-none tracking-wide">Yarnie</h2>
                    <span
                      data-testid="yarnie-status-badge"
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          isVoiceActive
                            ? "bg-emerald-500 animate-pulse"
                            : liveAvailable
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/60"
                        }`}
                      />
                      {badgeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {isAdmin ? "Admin · Store Guard" : "Shopping Assistant · Store Guard"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {voice.transcript.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      voice.clearTranscript();
                      if (user?.id) {
                        void clearMascotHistory().catch(() => {});
                      }
                    }}
                    aria-label="Clear chat history"
                    data-testid="yarnie-clear-history"
                    title="Clear chat"
                    className="inline-flex items-center justify-center size-7 rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLayoutMode((m) => (m === "side" ? "compact" : "side"))}
                  aria-label={layoutMode === "side" ? "Switch to compact view" : "Dock as side panel"}
                  data-testid="yarnie-toggle-side"
                  title="Side panel"
                  className={`hidden sm:inline-flex items-center justify-center size-7 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    layoutMode === "side"
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <PanelRight className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLayoutMode((m) => (m === "fullscreen" ? "compact" : "fullscreen"))
                  }
                  aria-label={layoutMode === "fullscreen" ? "Exit fullscreen" : "Expand fullscreen"}
                  data-testid="yarnie-toggle-fullscreen"
                  title="Full screen"
                  className={`inline-flex items-center justify-center size-7 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    layoutMode === "fullscreen"
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <Maximize2 className="size-3.5" />
                </button>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={handleClose}
                  aria-label="Minimize Yarnie assistant"
                  data-testid="yarnie-close"
                  className="inline-flex items-center justify-center size-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                >
                  <Minimize2 className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className={`p-3.5 space-y-3 ${layoutMode === "compact" ? "" : "flex-1 min-h-0 flex flex-col"}`}>
              {!liveAvailable ? (
                <div
                  data-testid="yarnie-offline-notice"
                  className="rounded-xl bg-secondary/40 border border-border p-3.5 text-sm flex items-start gap-2.5"
                >
                  <VolumeX className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Assistant is currently offline. Browse our shop or place a custom order below.
                  </p>
                </div>
              ) : !user ? (
                <div
                  data-testid="yarnie-signin-notice"
                  className="rounded-xl bg-secondary/40 border border-border p-3.5 space-y-2.5"
                >
                  <p className="text-xs text-foreground leading-relaxed">
                    Sign in to chat or talk with Yarnie about crochet items, prices, and orders.
                  </p>
                  <Link
                    to="/auth"
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-1.5 text-xs font-mono uppercase tracking-wider text-primary-foreground hover:opacity-90"
                  >
                    Sign in
                  </Link>
                </div>
              ) : (
                <div
                  className={`space-y-2.5 ${layoutMode === "compact" ? "" : "flex-1 min-h-0 flex flex-col"}`}
                  data-testid="yarnie-voice-controls"
                >
                  {/* Chat Thread */}
                  <div
                    ref={scrollRef}
                    data-testid="yarnie-transcript"
                    className={`${chatHeightClass} overflow-y-auto space-y-2 rounded-xl bg-background/70 border border-border p-3`}
                  >
                    {visibleMessages.length === 0 ? (
                      <div className="h-full flex flex-col justify-between gap-3">
                        <div className="rounded-2xl rounded-tl-sm bg-secondary/60 px-3.5 py-2.5 text-xs leading-relaxed text-foreground max-w-[90%]">
                          <FormattedBubbleText
                            text={
                              isAdmin && adminBrief?.isAdmin
                                ? `Assalam-o-Alaikum! You are signed in as **Admin**. Today you have **${adminBrief.todayCount}** order(s) worth **PKR ${Number(adminBrief.todayRevenuePkr).toLocaleString()}**, with **${adminBrief.pendingOrdersCount}** order(s) pending${adminBrief.pendingCustomOrdersCount > 0 ? ` and **${adminBrief.pendingCustomOrdersCount}** custom request(s) waiting` : ""}. Tell me what you'd like to do!`
                                : isAdmin
                                  ? "Assalam-o-Alaikum! You are signed in as **Admin**. Ready to manage products, orders, or photo batches."
                                  : "Assalam-o-Alaikum! Looking for a handmade crochet gift, bag, or custom piece? Ask me anything in English or Roman Urdu!"
                            }
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => submitMessage(s)}
                              className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                            >
                              {s}
                            </button>
                          ))}
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() =>
                                setQuickForm((q) => (q === "add_product" ? "none" : "add_product"))
                              }
                              data-testid="yarnie-quick-add-product"
                              className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/20 transition-colors"
                            >
                              + Add product
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setQuickForm((q) => (q === "custom_order" ? "none" : "custom_order"))
                              }
                              data-testid="yarnie-quick-custom-order"
                              className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/20 transition-colors"
                            >
                              + Custom order
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        {visibleMessages.map((entry) => (
                          <div key={entry.id} className="space-y-2">
                            <div
                              className={`flex items-end gap-2 ${
                                entry.speaker === "user" ? "justify-end" : "justify-start"
                              }`}
                            >
                              {entry.speaker === "yarnie" && (
                                <div className="shrink-0 mb-0.5">
                                  <YarnieAvatar state="idle" size={22} />
                                </div>
                              )}
                              <div
                                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[13px] shadow-xs ${
                                  entry.speaker === "user"
                                    ? "rounded-br-sm bg-primary text-primary-foreground"
                                    : "rounded-bl-sm bg-secondary/75 text-foreground border border-border/50"
                                }`}
                              >
                                <FormattedBubbleText text={entry.text} />
                              </div>
                            </div>

                            {/* Inline Category Cards attached to this Yarnie turn */}
                            {entry.categoryCards && entry.categoryCards.length > 0 && (
                              <div
                                data-testid="yarnie-category-cards"
                                className={`pl-7 ${
                                  layoutMode === "fullscreen"
                                    ? "grid grid-cols-2 sm:grid-cols-4 gap-2"
                                    : "flex gap-2 overflow-x-auto pb-1 no-scrollbar"
                                }`}
                              >
                                {entry.categoryCards.map((c) => (
                                  <div
                                    key={c.id}
                                    className="w-32 shrink-0 rounded-xl border border-border bg-card p-2.5 space-y-2"
                                  >
                                    <p className="text-xs font-medium truncate">{c.name}</p>
                                    <div className="flex items-center gap-1.5">
                                      <Link
                                        to="/shop"
                                        search={{ category: c.slug }}
                                        onClick={() => setOpen(false)}
                                        className="flex-1 text-center rounded-full border border-border bg-background px-2 py-1 text-[10px] font-mono uppercase hover:border-primary hover:text-primary"
                                      >
                                        Open
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() => submitMessage(`Show me ${c.name}`)}
                                        className="flex-1 text-center rounded-full bg-primary px-2 py-1 text-[10px] font-mono uppercase text-primary-foreground hover:opacity-90"
                                      >
                                        Show
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Inline Product Cards attached to this Yarnie turn */}
                            {entry.productCards && entry.productCards.length > 0 && (
                              <div
                                data-testid="yarnie-product-cards"
                                className={`pl-7 ${
                                  layoutMode === "fullscreen"
                                    ? "grid grid-cols-2 sm:grid-cols-3 gap-2"
                                    : "flex gap-2 overflow-x-auto pb-1 no-scrollbar"
                                }`}
                              >
                                {entry.productCards.map((p) => (
                                  <div
                                    key={p.id}
                                    className="w-36 shrink-0 rounded-xl border border-border bg-card p-2 space-y-1.5"
                                  >
                                    <Link
                                      to="/shop/$slug"
                                      params={{ slug: p.slug }}
                                      onClick={() => setOpen(false)}
                                      className="block aspect-square rounded-lg overflow-hidden bg-muted"
                                    >
                                      {p.image ? (
                                        <img
                                          src={productImageUrl(p.image)}
                                          alt={p.name}
                                          className="size-full object-cover"
                                        />
                                      ) : (
                                        <div className="size-full grid place-items-center text-[10px] text-muted-foreground">
                                          No image
                                        </div>
                                      )}
                                    </Link>
                                    <Link
                                      to="/shop/$slug"
                                      params={{ slug: p.slug }}
                                      onClick={() => setOpen(false)}
                                      className="block text-[11px] font-medium truncate hover:text-primary"
                                    >
                                      {p.name}
                                    </Link>
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-mono text-[10px] text-muted-foreground">
                                        {formatPKR(p.price)}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={p.stock <= 0}
                                        onClick={() => {
                                          cart.add({
                                            productId: p.id,
                                            variantId: null,
                                            name: p.name,
                                            variantLabel: null,
                                            price: p.price,
                                            quantity: 1,
                                            image: p.image,
                                            slug: p.slug,
                                          });
                                          toast.success(`Added ${p.name} to cart`);
                                        }}
                                        className="inline-flex items-center gap-0.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-mono text-primary-foreground hover:opacity-90 disabled:opacity-40"
                                      >
                                        <Plus className="size-2.5" />
                                        Add
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Inline Price Comparison / Admin List Card attached to this Yarnie turn */}
                            {entry.tableAttachment && (
                              <div
                                data-testid="yarnie-comparison-card"
                                className="ml-7 rounded-xl border border-border bg-secondary/35 p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between text-[11px] font-medium">
                                  <span>
                                    {entry.tableAttachment.kind === "price_preview"
                                      ? `Price Comparison (${entry.tableAttachment.rows.length} items · ${entry.tableAttachment.percentChange! > 0 ? `+${entry.tableAttachment.percentChange}` : entry.tableAttachment.percentChange}%)`
                                      : `Products (${entry.tableAttachment.rows.length})`}
                                  </span>
                                </div>
                                <div className="max-h-28 overflow-y-auto divide-y divide-border/60 text-[11px]">
                                  {entry.tableAttachment.rows.slice(0, 5).map((r) => (
                                    <div key={r.slug} className="py-1 flex items-center justify-between gap-2">
                                      <span className="truncate">{r.name}</span>
                                      {entry.tableAttachment!.kind === "price_preview" ? (
                                        <span className="font-mono shrink-0">
                                          <span className="line-through text-muted-foreground mr-1">
                                            {r.oldPrice}
                                          </span>
                                          <span className="text-primary font-semibold">
                                            Rs.{r.newPrice}
                                          </span>
                                        </span>
                                      ) : (
                                        <span className="font-mono shrink-0">Rs.{r.oldPrice}</span>
                                      )}
                                    </div>
                                  ))}
                                  {entry.tableAttachment.rows.length > 5 && (
                                    <p className="pt-1 text-[10px] text-muted-foreground">
                                      +{entry.tableAttachment.rows.length - 5} more in CSV/Excel export
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleExportComparisonCsv(entry.tableAttachment!)}
                                    data-testid="yarnie-export-comparison-csv"
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-[11px] font-mono uppercase hover:border-primary hover:text-primary"
                                  >
                                    <FileSpreadsheet className="size-3.5" />
                                    CSV / Excel
                                  </button>
                                  {entry.tableAttachment.kind === "price_preview" && (
                                    <button
                                      type="button"
                                      disabled={submittingForm}
                                      onClick={() => handleApplyBulkPrice(entry.tableAttachment!)}
                                      data-testid="yarnie-apply-bulk-price"
                                      className="flex-1 inline-flex items-center justify-center rounded-full bg-primary px-3 py-1.5 text-[11px] font-mono uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50"
                                    >
                                      {submittingForm ? "Applying..." : "Apply All"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                        {(sendingText || analyzingPhotos) && (
                          <div className="flex items-end gap-2 justify-start">
                            <div className="shrink-0 mb-0.5">
                              <YarnieAvatar state="thinking" size={22} />
                            </div>
                            <div className="rounded-2xl rounded-bl-sm bg-secondary/75 border border-border/50 px-3.5 py-2 text-xs text-muted-foreground inline-flex items-center gap-1.5">
                              <Loader2 className="size-3 animate-spin" />
                              Thinking...
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {(inlineNotice || voice.error) && (
                    <p className="text-[11px] text-destructive px-1">
                      {inlineNotice || voice.error}
                    </p>
                  )}

                  {quickForm === "custom_order" && (
                    <form
                      onSubmit={handleQuickCustomOrder}
                      data-testid="yarnie-custom-order-form"
                      className="space-y-2 rounded-xl border border-border bg-secondary/35 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span>Quick Custom Order</span>
                        <button
                          type="button"
                          onClick={() => setQuickForm("none")}
                          className="text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                      <input
                        required
                        placeholder="Your name"
                        value={customForm.name}
                        onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <input
                        required
                        placeholder="Mobile (03XXXXXXXXX)"
                        value={customForm.phone}
                        onChange={(e) => setCustomForm((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <textarea
                        required
                        rows={2}
                        placeholder="What would you like crocheted? (color, size...)"
                        value={customForm.description}
                        onChange={(e) =>
                          setCustomForm((f) => ({ ...f, description: e.target.value }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={submittingForm}
                        className="w-full rounded-full bg-primary py-1.5 text-xs font-mono uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50"
                      >
                        {submittingForm ? "Submitting..." : "Submit Custom Order"}
                      </button>
                    </form>
                  )}

                  {quickForm === "add_product" && isAdmin && (
                    <form
                      onSubmit={handleQuickAddProduct}
                      data-testid="yarnie-add-product-form"
                      className="space-y-2 rounded-xl border border-border bg-secondary/35 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span>Quick Add Product</span>
                        <button
                          type="button"
                          onClick={() => setQuickForm("none")}
                          className="text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                      <input
                        required
                        placeholder="Product name"
                        value={productForm.name}
                        onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          type="number"
                          min="1"
                          placeholder="Price (PKR)"
                          value={productForm.price}
                          onChange={(e) =>
                            setProductForm((f) => ({ ...f, price: e.target.value }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required
                          type="number"
                          min="0"
                          placeholder="Stock"
                          value={productForm.stock}
                          onChange={(e) =>
                            setProductForm((f) => ({ ...f, stock: e.target.value }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submittingForm}
                        className="w-full rounded-full bg-primary py-1.5 text-xs font-mono uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50"
                      >
                        {submittingForm ? "Saving..." : "Save Product"}
                      </button>
                    </form>
                  )}

                  {/* Selected Multi-Image Previews (WhatsApp-style attachment strip) */}
                  {photos.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-border bg-secondary/30 p-2">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{photos.length} photo(s) attached — type a prompt & press Send</span>
                        <button
                          type="button"
                          onClick={() => setPhotos([])}
                          className="hover:text-foreground"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {photos.map((p) => (
                          <div
                            key={p.id}
                            className={`relative size-11 rounded-lg overflow-hidden border ${
                              p.duplicate ? "border-amber-500 opacity-55" : "border-border"
                            }`}
                            title={p.duplicate ? `${p.filename} (Duplicate)` : p.filename}
                          >
                            <img
                              src={p.previewUrl}
                              alt={p.filename}
                              className="size-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPhotos((prev) => prev.filter((item) => item.id !== p.id))
                              }
                              aria-label={`Remove ${p.filename}`}
                              className="absolute top-0.5 right-0.5 size-4 rounded-full bg-background/85 text-foreground flex items-center justify-center hover:bg-destructive hover:text-destructive-foreground"
                            >
                              <X className="size-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Chat Composer: Multi-Image + Text + Voice */}
                  <form onSubmit={handleSendText} className="flex items-center gap-1.5">
                    {isAdmin && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          data-testid="yarnie-image-input"
                          className="sr-only"
                          onChange={(e) => handleSelectPhotos(e.target.files)}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Upload multiple product photos"
                          data-testid="yarnie-image-upload"
                          className="inline-flex items-center justify-center size-9 shrink-0 rounded-full border border-border bg-background text-muted-foreground hover:text-primary hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ImagePlus className="size-4" />
                        </button>
                        <input
                          ref={csvInputRef}
                          type="file"
                          accept=".csv,text/csv"
                          data-testid="yarnie-csv-input"
                          className="sr-only"
                          onChange={(e) => handleCsvUpload(e.target.files?.[0] ?? null)}
                        />
                        <button
                          type="button"
                          onClick={() => csvInputRef.current?.click()}
                          aria-label="Import products CSV"
                          data-testid="yarnie-csv-upload"
                          title="Import CSV v1"
                          className="inline-flex items-center justify-center size-9 shrink-0 rounded-full border border-border bg-background text-muted-foreground hover:text-primary hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <FileSpreadsheet className="size-4" />
                        </button>
                      </>
                    )}
                    {isVoiceActive ? (
                      <div
                        data-testid="yarnie-sound-wave-bar"
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-full border border-primary/35 bg-secondary/45 px-3.5 py-2 h-9"
                      >
                        <span className="text-[11px] font-medium text-foreground truncate">
                          {voice.muted
                            ? "Muted"
                            : voice.status === "connecting"
                              ? "Connecting..."
                              : voice.status === "speaking"
                                ? "Speaking..."
                                : "Listening..."}
                        </span>
                        <div className="flex items-center gap-1 h-5 shrink-0" aria-hidden="true">
                          {voice.waveBands.map((band, idx) => {
                            const speakingIdle =
                              voice.status === "speaking" ? 0.35 + (idx % 3) * 0.18 : 0.12;
                            const level = Math.max(speakingIdle, band);
                            const heightPx = Math.round(4 + level * 16);
                            return (
                              <motion.span
                                key={idx}
                                animate={reduceMotion ? { height: 8 } : { height: heightPx }}
                                transition={{ duration: 0.07, ease: "easeOut" }}
                                className="w-1 rounded-full bg-primary"
                              />
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={
                          photos.length > 0
                            ? "Add caption or product details (price, stock)..."
                            : "Ask Yarnie anything..."
                        }
                        data-testid="yarnie-text-input"
                        className="flex-1 min-w-0 rounded-full border border-border bg-background px-3.5 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    )}
                    {!isVoiceActive ? (
                      <button
                        type="button"
                        onClick={() => voice.start()}
                        aria-label="Start voice chat"
                        data-testid="yarnie-start-voice"
                        className="inline-flex items-center justify-center size-9 shrink-0 rounded-full border border-border bg-background text-muted-foreground hover:text-primary hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Mic className="size-4" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => voice.setMuted((m) => !m)}
                          aria-label={voice.muted ? "Unmute microphone" : "Mute microphone"}
                          data-testid="yarnie-mute-voice"
                          className={`inline-flex items-center justify-center size-9 rounded-full border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            voice.muted
                              ? "border-amber-500/60 bg-amber-500/15 text-amber-700"
                              : "border-border bg-background text-muted-foreground hover:text-primary"
                          }`}
                        >
                          {voice.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                        </button>
                        <div className="relative inline-flex items-center justify-center">
                          {!reduceMotion && !voice.muted && (
                            <motion.span
                              aria-hidden="true"
                              data-testid="yarnie-voice-wave-outer"
                              animate={{
                                scale: 1.08 + voice.inputLevel * 0.45,
                                opacity: 0.25 + voice.inputLevel * 0.55,
                              }}
                              transition={{ duration: 0.08, ease: "easeOut" }}
                              className="pointer-events-none absolute inset-0 rounded-full border-2 border-primary/70"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => voice.stop()}
                            aria-label="Stop voice chat"
                            data-testid="yarnie-stop-voice"
                            className="relative z-10 inline-flex items-center justify-center size-9 rounded-full bg-destructive text-destructive-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Square className="size-3.5 fill-current" />
                          </button>
                        </div>
                      </div>
                    )}
                    {!isVoiceActive && (
                      <button
                        type="submit"
                        disabled={(!textInput.trim() && photos.length === 0) || sendingText || analyzingPhotos}
                        aria-label="Send message"
                        data-testid="yarnie-send-text"
                        className="inline-flex items-center justify-center size-9 shrink-0 rounded-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {sendingText || analyzingPhotos ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Send className="size-3.5" />
                        )}
                      </button>
                    )}
                  </form>
                </div>
              )}

              {/* Compact Quick Links */}
              <div className="flex items-center gap-2 pt-1 border-t border-border/60">
                <Link
                  to="/shop"
                  onClick={() => setOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-background border border-border px-2.5 py-1.5 text-[11px] font-medium hover:border-primary hover:text-primary transition-colors"
                >
                  <ShoppingBag className="size-3 text-primary" />
                  Shop
                </Link>
                <Link
                  to="/custom-order"
                  onClick={() => setOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-background border border-border px-2.5 py-1.5 text-[11px] font-medium hover:border-primary hover:text-primary transition-colors"
                >
                  <Sparkles className="size-3 text-primary" />
                  Custom
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin/guard"
                    onClick={() => setOpen(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-background border border-border px-2.5 py-1.5 text-[11px] font-medium hover:border-primary hover:text-primary transition-colors"
                  >
                    <ShieldCheck className="size-3 text-primary" />
                    Guard
                  </Link>
                )}
                {isAdmin && (
                  <Link
                    to="/admin/ai-studio"
                    onClick={() => setOpen(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-background border border-border px-2.5 py-1.5 text-[11px] font-medium hover:border-primary hover:text-primary transition-colors"
                  >
                    <Store className="size-3 text-primary" />
                    Studio
                  </Link>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Mascot Trigger */}
      {(!open || layoutMode === "compact") && (
        <motion.button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? "Close Yarnie assistant" : "Open Yarnie, shopping assistant and store guard"}
          aria-expanded={open}
          data-testid="yarnie-trigger"
          whileHover={reduceMotion ? undefined : { scale: 1.05 }}
          whileTap={reduceMotion ? undefined : { scale: 0.94 }}
          transition={{ duration: 0.2 }}
          className="relative flex items-center justify-center size-14 rounded-full bg-card border-2 border-primary/40 shadow-tactile hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors"
        >
          {open ? (
            <X className="size-5 text-foreground" />
          ) : (
            <YarnieAvatar state={avatarState} size={42} />
          )}
          {!open && (
            <span
              className="absolute -bottom-0.5 -left-0.5 grid place-items-center size-5 rounded-full bg-[oklch(0.62_0.11_150)] text-white ring-2 ring-card"
              title="Yarnie Guard on duty"
            >
              <ShieldCheck className="size-3" />
            </span>
          )}
          <span
            className={`absolute -top-0.5 -right-0.5 size-3 rounded-full ring-2 ring-card ${
              isVoiceActive
                ? "bg-emerald-500"
                : liveAvailable
                  ? "bg-emerald-500"
                  : "bg-muted-foreground/70"
            }`}
            title={badgeLabel}
          />
        </motion.button>
      )}
    </div>
  );
}
