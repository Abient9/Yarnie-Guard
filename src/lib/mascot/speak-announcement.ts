import { GoogleGenAI, type Session } from "@google/genai";
import { requestLiveSessionToken } from "./live.functions";

let pendingAnnouncement: string | null = null;
let gestureListenerAttached = false;
let activeAnnouncement = false;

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

async function speakViaGeminiLive(promptText: string): Promise<boolean> {
  if (typeof window === "undefined" || activeAnnouncement) return false;
  activeAnnouncement = true;

  let outputCtx: AudioContext | null = null;
  let session: Session | null = null;

  try {
    outputCtx = new AudioContext({ sampleRate: 24000 });
    if (outputCtx.state === "suspended") {
      await outputCtx.resume();
    }
    if (outputCtx.state === "suspended") {
      await outputCtx.close().catch(() => {});
      activeAnnouncement = false;
      return false;
    }

    const { token, model } = await requestLiveSessionToken();
    const ai = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: "v1alpha" },
    });

    let nextPlayTime = 0;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        try {
          session?.close();
        } catch {
          // ignore
        }
        resolve();
      }, 20_000);

      ai.live
        .connect({
          model,
          callbacks: {
            onmessage: (msg) => {
              const parts = msg.serverContent?.modelTurn?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data && outputCtx) {
                  const float32 = base64Pcm16ToFloat32(part.inlineData.data);
                  const buffer = outputCtx.createBuffer(1, float32.length, 24000);
                  buffer.copyToChannel(new Float32Array(float32), 0);
                  const source = outputCtx.createBufferSource();
                  source.buffer = buffer;
                  source.connect(outputCtx.destination);
                  const startAt =
                    nextPlayTime <= outputCtx.currentTime
                      ? outputCtx.currentTime + 0.08
                      : nextPlayTime;
                  source.start(startAt);
                  nextPlayTime = startAt + buffer.duration;
                }
              }

              if (msg.serverContent?.turnComplete) {
                const remainingMs =
                  Math.max(0, (nextPlayTime - (outputCtx?.currentTime ?? 0)) * 1000) + 250;
                clearTimeout(timeout);
                setTimeout(() => {
                  try {
                    session?.close();
                  } catch {
                    // ignore
                  }
                  resolve();
                }, remainingMs);
              }
            },
            onerror: (err) => {
              clearTimeout(timeout);
              reject(err);
            },
          },
        })
        .then((connectedSession) => {
          session = connectedSession;
          connectedSession.sendClientContent({
            turns: [
              {
                role: "user",
                parts: [
                  {
                    text: `Speak this warmly, naturally, and expressively like a real human female assistant with genuine emotion (no robotic filler): "${promptText}"`,
                  },
                ],
              },
            ],
            turnComplete: true,
          });
        })
        .catch((err) => {
          clearTimeout(timeout);
          reject(err);
        });
    });

    return true;
  } catch {
    return false;
  } finally {
    if (outputCtx) {
      outputCtx.close().catch(() => {});
    }
    activeAnnouncement = false;
  }
}

function attachGestureUnlock() {
  if (gestureListenerAttached || typeof window === "undefined") return;
  gestureListenerAttached = true;

  const unlock = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    gestureListenerAttached = false;
    if (pendingAnnouncement) {
      const text = pendingAnnouncement;
      pendingAnnouncement = null;
      void speakViaGeminiLive(text);
    }
  };

  window.addEventListener("pointerdown", unlock, { once: true, passive: true });
  window.addEventListener("keydown", unlock, { once: true, passive: true });
}

/**
 * Speaks an announcement over Gemini Live WebSocket using the expressive female Aoede voice.
 * If browser AudioContext autoplay is blocked before a user gesture, queues it to play on first interaction.
 */
export function speakMascotAnnouncement(text: string) {
  if (typeof window === "undefined") return;
  const clean = text.replace(/\*\*/g, "").trim();
  if (!clean) return;

  if (!navigator.userActivation?.hasBeenActive) {
    pendingAnnouncement = clean;
    attachGestureUnlock();
    return;
  }

  void speakViaGeminiLive(clean).then((played) => {
    if (!played) {
      pendingAnnouncement = clean;
      attachGestureUnlock();
    }
  });
}
