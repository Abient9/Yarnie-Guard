import logoAsset from "@/assets/logo-round.jpeg";
import { productImageUrl } from "@/lib/storage";
import { formatPKR, formatDate, formatDateTime } from "@/lib/format";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;

const COLORS = {
  ink: "#1a1a1a",
  sub: "#5a5a5a",
  muted: "#8a8a8a",
  line: "#e5e2dd",
  softLine: "#efece7",
  zebra: "#faf8f5",
  card: "#fbf9f5",
  accent: "#7a2e2a", // warm brand tone, safe in grayscale print
  ok: "#1f6b3a",
  warn: "#8a5a10",
};

const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontVariantNumeric: "tabular-nums",
};

const microLabel: React.CSSProperties = {
  fontSize: 9,
  textTransform: "uppercase",
  letterSpacing: "0.18em",
  color: COLORS.muted,
  fontWeight: 600,
};

function Pill({ children, tone }: { children: React.ReactNode; tone: "ok" | "warn" | "muted" }) {
  const bg = tone === "ok" ? "#e8f3ec" : tone === "warn" ? "#fdf3df" : "#efece7";
  const fg = tone === "ok" ? COLORS.ok : tone === "warn" ? COLORS.warn : COLORS.sub;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "3px 10px",
        borderRadius: 999,
        background: bg,
        color: fg,
        fontSize: 10,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.12em",
      }}
    >
      {children}
    </span>
  );
}

export function OrderInvoice({ order, items }: { order: Order; items: OrderItem[] }) {
  const payMethod = order.payment_method === "cod" ? "Cash on Delivery" : "EasyPaisa";
  const isPaid = order.payment_status === "paid";
  const payTone: "ok" | "warn" = isPaid ? "ok" : "warn";

  return (
    <div
      style={{
        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        maxWidth: 800,
        margin: "0 auto",
        padding: 28,
        background: "#ffffff",
        color: COLORS.ink,
        boxSizing: "border-box",
        minHeight: 1050,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 24,
          paddingBottom: 20,
          borderBottom: `2px solid ${COLORS.accent}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <img
            src={logoAsset}
            alt="Yarn Sisters"
            style={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              objectFit: "cover",
              border: `1px solid ${COLORS.line}`,
            }}
          />
          <div>
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "0.06em", lineHeight: 1 }}>
              YARN SISTERS
            </div>
            <div style={{ fontSize: 11, color: COLORS.sub, marginTop: 6, fontStyle: "italic" }}>
              Hand-crocheted from Pakistan
            </div>
            <div style={{ fontSize: 10.5, color: COLORS.sub, marginTop: 4 }}>
              EasyPaisa 0310-5049842 · WhatsApp 0310-5049842 · @yarnsisters
            </div>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: "0.22em",
              color: COLORS.accent,
              lineHeight: 1,
            }}
          >
            INVOICE
          </div>
          <div style={{ ...mono, fontSize: 12, marginTop: 8, color: COLORS.ink }}>
            {order.order_number}
          </div>
          <div style={{ fontSize: 10.5, color: COLORS.sub, marginTop: 2 }}>
            Issued {formatDate(order.created_at)}
          </div>
          <div style={{ marginTop: 8 }}>
            <Pill tone={payTone}>{isPaid ? "Paid" : "Payment pending"}</Pill>
          </div>
        </div>
      </div>

      {/* Meta strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 0,
          border: `1px solid ${COLORS.line}`,
          borderRadius: 8,
          marginTop: 18,
          overflow: "hidden",
          background: COLORS.card,
        }}
      >
        {[
          { label: "Invoice #", value: order.order_number, isMono: true },
          { label: "Order date", value: formatDate(order.created_at) },
          { label: "Payment", value: payMethod },
          {
            label: "Status",
            value: order.status.replace(/_/g, " "),
            capitalize: true,
          },
        ].map((cell, idx) => (
          <div
            key={cell.label}
            style={{
              padding: "10px 14px",
              borderLeft: idx === 0 ? "none" : `1px solid ${COLORS.softLine}`,
            }}
          >
            <div style={microLabel}>{cell.label}</div>
            <div
              style={{
                fontSize: 12.5,
                marginTop: 4,
                fontWeight: 600,
                textTransform: cell.capitalize ? "capitalize" : "none",
                ...(cell.isMono ? mono : {}),
              }}
            >
              {cell.value}
            </div>
          </div>
        ))}
      </div>

      {/* Bill / Ship */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 18 }}>
        <div
          style={{
            border: `1px solid ${COLORS.line}`,
            borderRadius: 8,
            padding: 14,
            background: "#ffffff",
          }}
        >
          <div style={microLabel}>Bill to / Ship to</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>{order.shipping_name}</div>
          <div style={{ fontSize: 12, color: COLORS.sub, marginTop: 2, ...mono }}>
            {order.shipping_phone}
          </div>
          <div style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.55 }}>
            {order.shipping_address}
            <br />
            {order.shipping_city}
          </div>
        </div>
        <div
          style={{
            border: `1px solid ${COLORS.line}`,
            borderRadius: 8,
            padding: 14,
            background: "#ffffff",
          }}
        >
          <div style={microLabel}>From</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>Yarn Sisters</div>
          <div style={{ fontSize: 12, color: COLORS.sub, marginTop: 2 }}>Karachi, Pakistan</div>
          <div style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.55 }}>
            EasyPaisa: <span style={mono}>0310-5049842</span>
            <br />
            WhatsApp: <span style={mono}>0310-5049842</span>
          </div>
        </div>
      </div>

      {/* Items */}
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12.5,
          marginTop: 20,
        }}
      >
        <thead>
          <tr>
            <th
              style={{
                textAlign: "left",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
                width: 64,
              }}
            ></th>
            <th
              style={{
                textAlign: "left",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
              }}
            >
              Item
            </th>
            <th
              style={{
                textAlign: "center",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
                width: 60,
              }}
            >
              Qty
            </th>
            <th
              style={{
                textAlign: "right",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
                width: 110,
              }}
            >
              Unit
            </th>
            <th
              style={{
                textAlign: "right",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
                width: 120,
              }}
            >
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr
              key={it.id}
              style={{
                background: i % 2 === 1 ? COLORS.zebra : "transparent",
                pageBreakInside: "avoid",
                breakInside: "avoid",
              }}
            >
              <td style={{ padding: 8, borderBottom: `1px solid ${COLORS.softLine}` }}>
                {it.image_snapshot ? (
                  <img
                    src={productImageUrl(it.image_snapshot)}
                    alt=""
                    style={{
                      width: 52,
                      height: 52,
                      objectFit: "cover",
                      borderRadius: 6,
                      border: `1px solid ${COLORS.line}`,
                      display: "block",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 6,
                      background: COLORS.card,
                      border: `1px solid ${COLORS.line}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      color: COLORS.muted,
                      fontSize: 18,
                    }}
                  >
                    {(it.name_snapshot || "?").charAt(0).toUpperCase()}
                  </div>
                )}
              </td>
              <td style={{ padding: 8, borderBottom: `1px solid ${COLORS.softLine}` }}>
                <div style={{ fontWeight: 600, lineHeight: 1.35 }}>{it.name_snapshot}</div>
                {it.variant_snapshot && (
                  <div style={{ fontSize: 11, color: COLORS.sub, marginTop: 2 }}>
                    {it.variant_snapshot}
                  </div>
                )}
              </td>
              <td
                style={{
                  padding: 8,
                  textAlign: "center",
                  borderBottom: `1px solid ${COLORS.softLine}`,
                  ...mono,
                }}
              >
                {it.quantity}
              </td>
              <td
                style={{
                  padding: 8,
                  textAlign: "right",
                  borderBottom: `1px solid ${COLORS.softLine}`,
                  ...mono,
                }}
              >
                {formatPKR(it.price_snapshot)}
              </td>
              <td
                style={{
                  padding: 8,
                  textAlign: "right",
                  borderBottom: `1px solid ${COLORS.softLine}`,
                  fontWeight: 700,
                  ...mono,
                }}
              >
                {formatPKR(Number(it.price_snapshot) * it.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
        <table style={{ fontSize: 12.5, minWidth: 300 }}>
          <tbody>
            <tr>
              <td style={{ color: COLORS.sub, padding: "4px 16px 4px 0" }}>Subtotal</td>
              <td style={{ textAlign: "right", ...mono }}>{formatPKR(order.subtotal)}</td>
            </tr>
            <tr>
              <td style={{ color: COLORS.sub, padding: "4px 16px 4px 0" }}>Shipping</td>
              <td style={{ textAlign: "right", ...mono }}>{formatPKR(order.shipping_fee)}</td>
            </tr>
            <tr>
              <td
                style={{
                  padding: "10px 16px 6px 0",
                  fontWeight: 800,
                  fontSize: 15,
                  borderTop: `2px solid ${COLORS.ink}`,
                }}
              >
                Total
              </td>
              <td
                style={{
                  textAlign: "right",
                  fontWeight: 800,
                  fontSize: 16,
                  padding: "10px 0 6px 0",
                  borderTop: `2px solid ${COLORS.ink}`,
                  color: COLORS.accent,
                  ...mono,
                }}
              >
                {formatPKR(order.total)}
              </td>
            </tr>
            <tr>
              <td style={{ color: COLORS.sub, padding: "6px 16px 0 0", fontSize: 11 }}>
                {isPaid ? "Amount paid" : "Amount due"}
              </td>
              <td
                style={{
                  textAlign: "right",
                  padding: "6px 0 0 0",
                  fontSize: 12,
                  fontWeight: 700,
                  color: isPaid ? COLORS.ok : COLORS.warn,
                  ...mono,
                }}
              >
                {formatPKR(order.total)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {order.notes && (
        <div
          style={{
            marginTop: 20,
            padding: "12px 14px",
            background: COLORS.card,
            borderLeft: `3px solid ${COLORS.accent}`,
            borderRadius: "0 6px 6px 0",
          }}
        >
          <div style={microLabel}>Customer notes</div>
          <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>{order.notes}</div>
        </div>
      )}

      {/* Footer pinned to bottom */}
      <div style={{ flex: 1 }} />
      <div
        style={{
          marginTop: 28,
          paddingTop: 14,
          borderTop: `1px solid ${COLORS.line}`,
          textAlign: "center",
          fontSize: 11,
          color: COLORS.sub,
        }}
      >
        <div style={{ fontWeight: 700, color: COLORS.ink, marginBottom: 4 }}>
          Thank you for supporting Yarn Sisters
        </div>
        <div>Every stitch is a small act of patience, for you, your home, or someone you love.</div>
        <div style={{ marginTop: 8 }}>
          Questions? WhatsApp <span style={mono}>0310-5049842</span> with order{" "}
          <span style={mono}>{order.order_number}</span>
        </div>
        <div style={{ marginTop: 10, fontSize: 10, color: COLORS.muted }}>
          Generated {formatDateTime(new Date().toISOString())} · yarnsisters
        </div>
      </div>
    </div>
  );
}
