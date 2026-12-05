import { z } from "zod";

export const CSV_V1_HEADERS = [
  "draft_id",
  "name",
  "slug",
  "description",
  "price_pkr",
  "stock",
  "primary_category_slug",
  "secondary_category_slugs",
  "image_paths",
  "variants_json",
  "seo_title",
  "seo_description",
  "tags",
  "image_alt_json",
  "status",
] as const;

export const CsvRowSchema = z.object({
  draft_id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  price_pkr: z.number().finite().positive().nullable(),
  stock: z.number().int().nonnegative().nullable(),
  primary_category_slug: z.string(),
  secondary_category_slugs: z.array(z.string()),
  image_paths: z.array(z.string()),
  variants_json: z.array(
    z.object({
      size: z.string().nullable(),
      color: z.string().nullable(),
      stock: z.number().int().nonnegative(),
      priceAdjustmentPkr: z.number().finite(),
    }),
  ),
  seo_title: z.string(),
  seo_description: z.string(),
  tags: z.array(z.string()),
  image_alt_json: z.record(z.string(), z.string()),
  status: z.string(),
});

export type CsvProductRow = z.infer<typeof CsvRowSchema>;

const FORMULA_MARKER_RE = /^[\s\u0000-\u001F]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection by prefixing a single quote
 * when the value starts with =, +, -, @, tab, or CR (even after whitespace).
 */
export function neutralizeCsvCell(value: string): string {
  if (FORMULA_MARKER_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Reverses spreadsheet neutralization on import if it was prefixed for a formula marker.
 */
export function unneutralizeCsvCell(value: string): string {
  if (value.startsWith("'") && FORMULA_MARKER_RE.test(value.slice(1))) {
    return value.slice(1);
  }
  return value;
}

function escapeRfc4180Field(raw: string): string {
  const safe = neutralizeCsvCell(raw);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Exports rows to UTF-8 BOM RFC4180 CSV v1 format with formula neutralization.
 */
export function exportProductsCsv(rows: CsvProductRow[]): string {
  const lines: string[] = [CSV_V1_HEADERS.join(",")];

  for (const row of rows) {
    const cells = [
      row.draft_id,
      row.name,
      row.slug,
      row.description,
      row.price_pkr !== null ? String(row.price_pkr) : "",
      row.stock !== null ? String(row.stock) : "",
      row.primary_category_slug,
      JSON.stringify(row.secondary_category_slugs),
      JSON.stringify(row.image_paths),
      JSON.stringify(row.variants_json),
      row.seo_title,
      row.seo_description,
      JSON.stringify(row.tags),
      JSON.stringify(row.image_alt_json),
      row.status,
    ];
    lines.push(cells.map(escapeRfc4180Field).join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}

function parseRfc4180Records(input: string): string[][] {
  const clean = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  return records.filter((r) => !(r.length === 1 && r[0] === ""));
}

/**
 * Parses UTF-8 RFC4180 CSV v1 into validated draft rows.
 * Import always creates drafts and never publishes automatically.
 */
export function importProductsCsv(csvText: string): CsvProductRow[] {
  const records = parseRfc4180Records(csvText);
  if (records.length === 0) return [];

  const header = records[0].map((h) => h.trim());
  for (let i = 0; i < CSV_V1_HEADERS.length; i++) {
    if (header[i] !== CSV_V1_HEADERS[i]) {
      throw new Error(`Invalid CSV v1 header at column ${i}: expected ${CSV_V1_HEADERS[i]}, got ${header[i] ?? "missing"}`);
    }
  }

  const parsed: CsvProductRow[] = [];
  for (let r = 1; r < records.length; r++) {
    const cols = records[r];
    if (cols.length !== CSV_V1_HEADERS.length) {
      throw new Error(`Row ${r + 1} has ${cols.length} columns; expected ${CSV_V1_HEADERS.length}`);
    }
    const get = (idx: number) => unneutralizeCsvCell(cols[idx] ?? "");
    const rawPrice = get(4).trim();
    const rawStock = get(5).trim();

    const candidate: CsvProductRow = {
      draft_id: get(0),
      name: get(1),
      slug: get(2),
      description: get(3),
      price_pkr: rawPrice === "" ? null : Number(rawPrice),
      stock: rawStock === "" ? null : Number(rawStock),
      primary_category_slug: get(6),
      secondary_category_slugs: JSON.parse(get(7) || "[]"),
      image_paths: JSON.parse(get(8) || "[]"),
      variants_json: JSON.parse(get(9) || "[]"),
      seo_title: get(10),
      seo_description: get(11),
      tags: JSON.parse(get(12) || "[]"),
      image_alt_json: JSON.parse(get(13) || "{}"),
      status: "ready_for_review",
    };

    parsed.push(CsvRowSchema.parse(candidate));
  }

  return parsed;
}
