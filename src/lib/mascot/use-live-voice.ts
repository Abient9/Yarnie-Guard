import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI, type Session } from "@google/genai";
import { dispatchMascotTool, requestLiveSessionToken } from "./live.functions";
import { romanizeToLatin } from "./romanize";

export type LiveVoiceStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

export interface ChatCategoryCard {
  id: string;
  name: string;
  slug: string;
}

export interface TranscriptEntry {
  id: string;
  speaker: "user" | "yarnie" | "system";
  text: string;
  productCards?: ChatProductCard[];
  categoryCards?: ChatCategoryCard[];
  tableAttachment?: TableAttachment | null;
}

export interface CartItemPayload {
  productId: string;
  variantId: null;
  name: string;
  variantLabel: null;
  price: number;
  quantity: number;
  image: string | null;
  slug: string;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 0x8000;
  }
  return float32;
}

export interface ChatProductCard {
  id: string;
  slug: string;
  name: string;
  price: number;
  stock: number;
  image: string | null;
}

export interface TableAttachment {
  kind: "product_list" | "price_preview";
  percentChange?: number;
  categorySlug?: string | null;
  rows: Array<{ name: string; slug: string; oldPrice: number; newPrice?: number; stock: number }>;
}

export interface VoiceAttachedImage {
  filename: string;
  mimeType: string;
  base64Data: string;
  uploadedPath: string;
}

export function useLiveVoice(options?: {
  onToolMutated?: () => void;
  onAddToCart?: (item: CartItemPayload) => void;
  onMessageAppended?: (entry: TranscriptEntry) => void;
  resolvePendingImages?: () => Promise<string[]>;
  getVoiceAttachedImages?: () => Promise<VoiceAttachedImage[]>;
  onImagesAttached?: () => void;
}) {
  const [status, setStatus] = useState<LiveVoiceStatus>("idle");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [inputLevel, setInputLevel] = useState(0);
  const [waveBands, setWaveBands] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);

  const sessionRef = useRef<Session | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mutedRef = useRef(false);
  const nextPlayTimeRef = useRef(0);
  const isRespondingRef = useRef(false);
  const lastUiMeterRef = useRef(0);
  const onToolMutatedRef = useRef(options?.onToolMutated);
  onToolMutatedRef.current = options?.onToolMutated;
  const onAddToCartRef = useRef(options?.onAddToCart);
  onAddToCartRef.current = options?.onAddToCart;
  const onMessageAppendedRef = useRef(options?.onMessageAppended);
  onMessageAppendedRef.current = options?.onMessageAppended;
  const resolvePendingImagesRef = useRef(options?.resolvePendingImages);
  resolvePendingImagesRef.current = options?.resolvePendingImages;
  const getVoiceAttachedImagesRef = useRef(options?.getVoiceAttachedImages);
  getVoiceAttachedImagesRef.current = options?.getVoiceAttachedImages;
  const onImagesAttachedRef = useRef(options?.onImagesAttached);
  onImagesAttachedRef.current = options?.onImagesAttached;
  const userSpokeSinceTurnRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const pendingCardsRef = useRef<ChatProductCard[] | undefined>(undefined);
  const pendingCategoryCardsRef = useRef<ChatCategoryCard[] | undefined>(undefined);
  const pendingTableRef = useRef<TableAttachment | null | undefined>(undefined);

  mutedRef.current = muted;

  const appendTranscript = useCallback(
    (
      speaker: TranscriptEntry["speaker"],
      text: string,
      extra?: {
        productCards?: ChatProductCard[];
        categoryCards?: ChatCategoryCard[];
        tableAttachment?: TableAttachment | null;
      },
    ) => {
      if (!text.trim()) return;
      const entry: TranscriptEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        speaker,
        text,
        ...(extra?.productCards ? { productCards: extra.productCards } : {}),
        ...(extra?.categoryCards ? { categoryCards: extra.categoryCards } : {}),
        ...(extra?.tableAttachment !== undefined
          ? { tableAttachment: extra.tableAttachment }
          : {}),
      };
      setTranscript((prev) => [...prev.slice(-29), entry]);
      onMessageAppendedRef.current?.(entry);
    },
    [],
  );

  const hydrateTranscript = useCallback((entries: TranscriptEntry[]) => {
    setTranscript(entries.slice(-30));
  }, []);

  const clearTableAttachment = useCallback((entryId?: string) => {
    setTranscript((prev) =>
      prev.map((e) =>
        !entryId || e.id === entryId ? { ...e, tableAttachment: null } : e,
      ),
    );
  }, []);

  const mergeTranscriptChunk = useCallback(
    (speaker: "user" | "yarnie", chunk: string) => {
      if (!chunk) return;
      const cards = speaker === "yarnie" ? pendingCardsRef.current : undefined;
      const catCards = speaker === "yarnie" ? pendingCategoryCardsRef.current : undefined;
      const table = speaker === "yarnie" ? pendingTableRef.current : undefined;
      if (speaker === "yarnie") {
        pendingCardsRef.current = undefined;
        pendingCategoryCardsRef.current = undefined;
        pendingTableRef.current = undefined;
      }

      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker) {
          const updated: TranscriptEntry = {
            ...last,
            text: last.text + chunk,
            ...(cards ? { productCards: cards } : {}),
            ...(catCards ? { categoryCards: catCards } : {}),
            ...(table !== undefined ? { tableAttachment: table } : {}),
          };
          return [...prev.slice(0, -1), updated];
        }
        return [
          ...prev.slice(-29),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: chunk.trimStart(),
            ...(cards ? { productCards: cards } : {}),
            ...(catCards ? { categoryCards: catCards } : {}),
            ...(table !== undefined ? { tableAttachment: table } : {}),
          },
        ];
      });
    },
    [],
  );

  const stop = useCallback(() => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    processorRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    nextPlayTimeRef.current = 0;
    isRespondingRef.current = false;

    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // ignore close errors
      }
      sessionRef.current = null;
    }

    setStatus("idle");
    setMuted(false);
    setInputLevel(0);
    setWaveBands([0, 0, 0, 0, 0, 0, 0]);
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript([]);
    setError(null);
  }, []);

  const sendImagesContext = useCallback((images: VoiceAttachedImage[]): boolean => {
    if (!sessionRef.current || images.length === 0) return false;
    const parts: Array<Record<string, unknown>> = images.map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64Data,
      },
    }));
    const mappingText = images
      .map((img, i) => `Photo ${i + 1} (${img.filename}) -> uploadedPath: "${img.uploadedPath}"`)
      .join("\n");
    parts.push({
      text: `Admin attached ${images.length} product photo(s). Inspect them visually, group photos of the same item together, and when the admin asks to add/create or update products, call createProduct (or updateProduct) with each item's matched uploadedPath(s) in the \`images\` array:\n${mappingText}`,
    });
    sessionRef.current.sendClientContent({
      turns: [{ role: "user", parts }],
      turnComplete: false,
    });
    return true;
  }, []);

  const sendText = useCallback(
    (text: string): boolean => {
      const clean = text.trim();
      if (!clean || !sessionRef.current) return false;
      appendTranscript("user", clean);
      sessionRef.current.sendClientContent({
        turns: [{ role: "user", parts: [{ text: clean }] }],
        turnComplete: true,
      });
      return true;
    },
    [appendTranscript],
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const start = useCallback(async () => {
    if (status === "connecting" || status === "listening" || status === "speaking") return;
    setError(null);
    setStatus("connecting");

    try {
      // Request microphone ONLY on explicit user action
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone is not supported in this browser. Use text links instead.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const { token, model } = await requestLiveSessionToken();
      const ai = new GoogleGenAI({
        apiKey: token,
        httpOptions: { apiVersion: "v1alpha" },
      });

      const outputCtx = new AudioContext({ sampleRate: 24000 });
      if (outputCtx.state === "suspended") {
        await outputCtx.resume();
      }
      outputCtxRef.current = outputCtx;

      const session = await ai.live.connect({
        model,
        callbacks: {
          onopen: () => {
            setStatus("listening");
          },
          onmessage: async (msg) => {
            // Handle audio output chunks (24kHz PCM) — never render internal thought parts
            const parts = msg.serverContent?.modelTurn?.parts ?? [];
            for (const part of parts) {
              const isThought = Boolean((part as { thought?: boolean }).thought);
              if (part.inlineData?.data && outputCtxRef.current) {
                isRespondingRef.current = true;
                setStatus("speaking");
                const float32 = base64Pcm16ToFloat32(part.inlineData.data);
                const ctx = outputCtxRef.current;
                const buffer = ctx.createBuffer(1, float32.length, 24000);
                buffer.copyToChannel(new Float32Array(float32), 0);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                // Seamless jitter-buffered scheduling: add 80ms lead-in only when queue is empty,
                // then stitch subsequent chunks sample-accurately with zero gaps.
                const startAt =
                  nextPlayTimeRef.current <= ctx.currentTime
                    ? ctx.currentTime + 0.08
                    : nextPlayTimeRef.current;
                source.start(startAt);
                nextPlayTimeRef.current = startAt + buffer.duration;
              }
              if (part.text && !isThought) {
                mergeTranscriptChunk("yarnie", part.text);
              }
            }

            const inputTx = (msg.serverContent as { inputTranscription?: { text?: string } })
              ?.inputTranscription?.text;
            if (inputTx) {
              const romanInput = romanizeToLatin(inputTx);
              if (romanInput.trim()) {
                mergeTranscriptChunk("user", romanInput);
              }
            }

            const outputTx = (msg.serverContent as { outputTranscription?: { text?: string } })
              ?.outputTranscription?.text;
            if (outputTx) {
              const romanOutput = romanizeToLatin(outputTx);
              if (romanOutput.trim()) {
                mergeTranscriptChunk("yarnie", romanOutput);
              }
            }

            if (msg.serverContent?.turnComplete) {
              userSpokeSinceTurnRef.current = false;
              const ctxTime = outputCtxRef.current?.currentTime ?? 0;
              const remainingMs = Math.max(0, (nextPlayTimeRef.current - ctxTime) * 1000) + 320;
              setTimeout(() => {
                isRespondingRef.current = false;
                setStatus((cur) => (cur === "speaking" || cur === "thinking" ? "listening" : cur));
              }, remainingMs);
            }

            if (msg.serverContent?.interrupted) {
              userSpokeSinceTurnRef.current = false;
              nextPlayTimeRef.current = 0;
              isRespondingRef.current = false;
              setStatus("listening");
            }

            // Forward function calls to authenticated server dispatcher
            const calls = msg.toolCall?.functionCalls ?? [];
            if (calls.length > 0 && sessionRef.current) {
              isRespondingRef.current = true;
              setStatus("thinking");
              let mutated = false;
              const functionResponses = await Promise.all(
                calls.map(async (fc) => {
                  const name = fc.name ?? "";
                  if (
                    name === "createProduct" ||
                    name === "updateProduct" ||
                    name === "deleteProduct" ||
                    name === "applyBulkPriceChange" ||
                    name === "updateOrderStatus" ||
                    name === "createCustomOrder"
                  ) {
                    mutated = true;
                  }
                  try {
                    let toolArgs = ((fc.args as Record<string, unknown>) ?? {}) as Record<string, unknown>;
                    if (
                      (name === "createProduct" || name === "updateProduct") &&
                      (!Array.isArray(toolArgs.images) || toolArgs.images.length === 0) &&
                      resolvePendingImagesRef.current
                    ) {
                      const paths = await resolvePendingImagesRef.current();
                      if (paths.length > 0) {
                        toolArgs = { ...toolArgs, images: paths };
                        onImagesAttachedRef.current?.();
                      }
                    }

                    const result = await dispatchMascotTool({
                      data: {
                        toolName: name,
                        args: toolArgs,
                      },
                    });
                    if (name === "listAdminProducts" && result && typeof result === "object") {
                      const r = result as { products?: Array<{ name: string; slug: string; price: number; stock: number }> };
                      if (r.products?.length) {
                        pendingTableRef.current = {
                          kind: "product_list",
                          rows: r.products.map((p) => ({
                            name: p.name,
                            slug: p.slug,
                            oldPrice: Number(p.price),
                            stock: p.stock,
                          })),
                        };
                      }
                    } else if (name === "previewBulkPriceChange" && result && typeof result === "object") {
                      const r = result as {
                        percentChange?: number;
                        categorySlug?: string | null;
                        previewRows?: Array<{ name: string; slug: string; oldPrice: number; newPrice: number; stock: number }>;
                      };
                      if (r.previewRows?.length) {
                        pendingTableRef.current = {
                          kind: "price_preview",
                          percentChange: r.percentChange,
                          categorySlug: r.categorySlug ?? null,
                          rows: r.previewRows,
                        };
                      }
                    } else if (name === "applyBulkPriceChange") {
                      clearTableAttachment();
                    } else if (name === "listCategories" && result && typeof result === "object") {
                      const r = result as { categories?: Array<{ id: string; name: string; slug: string }> };
                      if (r.categories?.length) {
                        pendingCategoryCardsRef.current = r.categories.map((c) => ({
                          id: c.id,
                          name: c.name,
                          slug: c.slug,
                        }));
                      }
                    } else if (name === "addToCart" && result && typeof result === "object") {
                      const r = result as { added?: boolean; cartItem?: CartItemPayload };
                      if (r.added && r.cartItem) {
                        onAddToCartRef.current?.(r.cartItem);
                      }
                    } else if (
                      (name === "createProduct" || name === "updateProduct") &&
                      result &&
                      typeof result === "object"
                    ) {
                      const r = result as {
                        product?: {
                          id: string;
                          slug: string;
                          name: string;
                          price: number;
                          stock: number;
                          images?: string[];
                        };
                      };
                      if (r.product) {
                        pendingCardsRef.current = [
                          ...(pendingCardsRef.current ?? []),
                          {
                            id: r.product.id,
                            slug: r.product.slug,
                            name: r.product.name,
                            price: Number(r.product.price),
                            stock: r.product.stock,
                            image: r.product.images?.[0] ?? null,
                          },
                        ];
                      }
                    } else if (
                      (name === "searchCatalog" || name === "getRecommendations") &&
                      result &&
                      typeof result === "object"
                    ) {
                      const r = result as {
                        products?: Array<{ id: string; slug: string; name: string; price: number; stock: number; images?: string[] }>;
                        fallbackRecommendations?: Array<{ id: string; slug: string; name: string; price: number; stock: number; images?: string[] }>;
                        recommendations?: Array<{ id: string; slug: string; name: string; price: number; stock: number; images?: string[] }>;
                      };
                      const list = r.products?.length
                        ? r.products
                        : r.recommendations?.length
                          ? r.recommendations
                          : r.fallbackRecommendations ?? [];
                      if (list.length > 0) {
                        pendingCardsRef.current = list.slice(0, 6).map((p) => ({
                          id: p.id,
                          slug: p.slug,
                          name: p.name,
                          price: Number(p.price),
                          stock: p.stock,
                          image: p.images?.[0] ?? null,
                        }));
                      }
                    }
                    return { id: fc.id, name: fc.name, response: { result } };
                  } catch (err) {
                    return {
                      id: fc.id,
                      name: fc.name,
                      response: { error: err instanceof Error ? err.message : "Tool call failed" },
                    };
                  }
                }),
              );
              if (mutated) {
                onToolMutatedRef.current?.();
              }
              sessionRef.current.sendToolResponse({ functionResponses });
            }
          },
          onerror: (e) => {
            setError(e.message || "Voice connection error");
            stop();
            setStatus("error");
          },
          onclose: () => {
            stop();
          },
        },
      });

      sessionRef.current = session;

      if (getVoiceAttachedImagesRef.current) {
        void getVoiceAttachedImagesRef.current()
          .then((imgs) => {
            if (imgs.length > 0) {
              sendImagesContext(imgs);
            }
          })
          .catch(() => {});
      }

      // 16kHz PCM capture
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      if (inputCtx.state === "suspended") {
        await inputCtx.resume();
      }
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (ev) => {
        if (mutedRef.current || !sessionRef.current) {
          setInputLevel(0);
          setWaveBands([0, 0, 0, 0, 0, 0, 0]);
          return;
        }
        // Strictly ignore mic audio & noise while Yarnie is thinking or speaking until playback finishes
        const isAudioPlaying =
          outputCtxRef.current !== null &&
          outputCtxRef.current.currentTime < nextPlayTimeRef.current + 0.3;
        if (isRespondingRef.current || isAudioPlaying) {
          return;
        }

        const inputData = ev.inputBuffer.getChannelData(0);
        const now = performance.now();
        let frameSq = 0;
        for (let i = 0; i < inputData.length; i += 2) {
          const s = inputData[i];
          frameSq += s * s;
        }
        const frameRms = Math.sqrt(frameSq / Math.max(1, Math.ceil(inputData.length / 2)));
        if (frameRms >= 0.022) {
          userSpokeSinceTurnRef.current = true;
          lastSpeechAtRef.current = now;
        } else if (userSpokeSinceTurnRef.current && now - lastSpeechAtRef.current >= 1350) {
          userSpokeSinceTurnRef.current = false;
          isRespondingRef.current = true;
          setStatus("thinking");
          setInputLevel(0);
          setWaveBands([0, 0, 0, 0, 0, 0, 0]);
          sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
          return;
        }

        if (now - lastUiMeterRef.current >= 55) {
          lastUiMeterRef.current = now;
          const bands = 7;
          const chunk = Math.floor(inputData.length / bands);
          const nextBands: number[] = [];
          let totalSq = 0;

          for (let b = 0; b < bands; b++) {
            let bandSq = 0;
            const startIdx = b * chunk;
            const endIdx = startIdx + chunk;
            for (let i = startIdx; i < endIdx; i += 2) {
              const s = inputData[i];
              bandSq += s * s;
              totalSq += s * s;
            }
            const bandRms = Math.sqrt(bandSq / Math.max(1, Math.ceil(chunk / 2)));
            nextBands.push(Math.min(1, Math.max(0, Math.pow(bandRms * 16, 0.72))));
          }

          const rms = Math.sqrt(totalSq / Math.max(1, Math.ceil(inputData.length / 2)));
          const normalized = Math.min(1, Math.max(0, Math.pow(rms * 14, 0.75)));
          setInputLevel((prev) => prev * 0.35 + normalized * 0.65);
          setWaveBands((prev) =>
            nextBands.map((val, idx) => (prev[idx] ?? 0) * 0.3 + val * 0.7),
          );
        }

        const base64 = float32ToPcm16Base64(inputData);
        sessionRef.current.sendRealtimeInput({
          audio: {
            data: base64,
            mimeType: "audio/pcm;rate=16000",
          },
        });
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not start voice session. Please check microphone permissions.";
      setError(message);
      stop();
      setStatus("error");
    }
  }, [appendTranscript, status, stop]);

  return {
    status,
    muted,
    setMuted,
    error,
    transcript,
    inputLevel,
    waveBands,
    appendTranscript,
    hydrateTranscript,
    clearTableAttachment,
    sendImagesContext,
    sendText,
    start,
    stop,
    clearTranscript,
  };
}
