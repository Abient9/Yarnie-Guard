import logoAsset from "@/assets/logo-round.jpeg";
import { formatPKR, formatDate, formatDateTime } from "@/lib/format";

type CustomOrderRow = {
  id: string;
  request_number: string;
  contact_name: string;
  contact_phone: string;
  description: string;
  size: string | null;
  color: string | null;
  budget: number | null;
  status: string;
  quoted_price: number | null;
  quote_notes: string | null;
  admin_notes: string | null;
  created_at: string;
};

const COLORS = {
  ink: "#1a1a1a",
  sub: "#5a5a5a",
  muted: "#8a8a8a",
  line: "#e5e2dd",
  softLine: "#efece7",
  card: "#fbf9f5",
  accent: "#7a2e2a",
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

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  quoted: "Quoted",
  approved: "Approved",
  rejected: "Rejected",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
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

export function CustomOrderInvoice({ row }: { row: CustomOrderRow }) {
  const hasQuote = row.quoted_price != null;
  const isCompleted = row.status === "completed";
  const statusTone: "ok" | "warn" | "muted" =
    isCompleted || row.status === "approved" || row.status === "in_progress"
      ? "ok"
      : hasQuote
        ? "warn"
        : "muted";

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
          <div style={{ fontSize: 10, color: COLORS.muted, marginTop: 4, letterSpacing: "0.16em" }}>
            CUSTOM ORDER
          </div>
          <div style={{ ...mono, fontSize: 12, marginTop: 8, color: COLORS.ink }}>
            {row.request_number}
          </div>
          <div style={{ fontSize: 10.5, color: COLORS.sub, marginTop: 2 }}>
            Issued {formatDate(row.created_at)}
          </div>
          <div style={{ marginTop: 8 }}>
            <Pill tone={statusTone}>{STATUS_LABEL[row.status] || row.status}</Pill>
          </div>
        </div>
      </div>

      {/* Meta strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          border: `1px solid ${COLORS.line}`,
          borderRadius: 8,
          marginTop: 18,
          overflow: "hidden",
          background: COLORS.card,
        }}
      >
        {[
          { label: "Request #", value: row.request_number, isMono: true },
          { label: "Request date", value: formatDate(row.created_at) },
          { label: "Quote", value: hasQuote ? "Sent" : "Pending" },
          { label: "Status", value: STATUS_LABEL[row.status] || row.status },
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
                ...(cell.isMono ? mono : {}),
              }}
            >
              {cell.value}
            </div>
          </div>
        ))}
      </div>

      {/* Bill to / From */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 18 }}>
        <div
          style={{
            border: `1px solid ${COLORS.line}`,
            borderRadius: 8,
            padding: 14,
            background: "#ffffff",
          }}
        >
          <div style={microLabel}>Bill to</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>{row.contact_name}</div>
          <div style={{ fontSize: 12, color: COLORS.sub, marginTop: 2, ...mono }}>
            {row.contact_phone}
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

      {/* Brief */}
      <div
        style={{
          border: `1px solid ${COLORS.line}`,
          borderRadius: 8,
          padding: 14,
          background: "#ffffff",
          marginTop: 16,
        }}
      >
        <div style={microLabel}>Custom piece brief</div>
        <div style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
          {row.description}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
            marginTop: 12,
            paddingTop: 12,
            borderTop: `1px dashed ${COLORS.softLine}`,
          }}
        >
          <div>
            <div style={microLabel}>Size</div>
            <div style={{ fontSize: 12, marginTop: 3 }}>{row.size || "N/A"}</div>
          </div>
          <div>
            <div style={microLabel}>Color</div>
            <div style={{ fontSize: 12, marginTop: 3 }}>{row.color || "N/A"}</div>
          </div>
          <div>
            <div style={microLabel}>Customer budget</div>
            <div style={{ fontSize: 12, marginTop: 3, ...mono }}>
              {row.budget ? formatPKR(row.budget) : "N/A"}
            </div>
          </div>
        </div>
      </div>

      {/* Items table */}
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
              }}
            >
              Item
            </th>
            <th
              style={{
                textAlign: "right",
                padding: "10px 8px",
                borderBottom: `2px solid ${COLORS.ink}`,
                ...microLabel,
                width: 160,
              }}
            >
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: 10, borderBottom: `1px solid ${COLORS.softLine}` }}>
              <div style={{ fontWeight: 600 }}>Custom crochet piece per brief</div>
              <div style={{ fontSize: 11, color: COLORS.sub, marginTop: 2 }}>
                Request {row.request_number}
              </div>
            </td>
            <td
              style={{
                padding: 10,
                textAlign: "right",
                borderBottom: `1px solid ${COLORS.softLine}`,
                fontWeight: 700,
                ...mono,
              }}
            >
              {hasQuote ? formatPKR(row.quoted_price!) : "Quote pending"}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
        <table style={{ fontSize: 12.5, minWidth: 300 }}>
          <tbody>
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
                {hasQuote ? formatPKR(row.quoted_price!) : "N/A"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {row.quote_notes && (
        <div
          style={{
            marginTop: 20,
            padding: "12px 14px",
            background: COLORS.card,
            borderLeft: `3px solid ${COLORS.accent}`,
            borderRadius: "0 6px 6px 0",
          }}
        >
          <div style={microLabel}>Quote notes</div>
          <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
            {row.quote_notes}
          </div>
        </div>
      )}

      {/* Footer */}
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
        <div>Every stitch is a small act of patience, made just for you.</div>
        <div style={{ marginTop: 8 }}>
          Questions? WhatsApp <span style={mono}>0310-5049842</span> with request{" "}
          <span style={mono}>{row.request_number}</span>
        </div>
        <div style={{ marginTop: 10, fontSize: 10, color: COLORS.muted }}>
          Generated {formatDateTime(new Date().toISOString())} · yarnsisters
        </div>
      </div>
    </div>
  );
}
