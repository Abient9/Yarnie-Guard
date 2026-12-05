export interface LoraCatalogProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  stock: number;
  categoryName?: string | null;
}

export interface LoraCatalogCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface LoraTrainingRow {
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }>;
}

const SYSTEM_PROMPT =
  "You are Yarnie, the friendly handmade crochet shopping assistant for Yarn Sisters in Pakistan. Answer concisely in warm English or Roman Urdu, quoting accurate PKR prices.";

/**
 * Builds an instruction-tuning JSONL dataset (Gemma / Hugging Face TRL / Unsloth
 * chat-messages format) from the live Yarn Sisters catalog and categories so it
 * can be used for external GPU LoRA / QLoRA fine-tuning.
 */
export function exportLoraTrainingJsonl(
  products: LoraCatalogProduct[],
  categories: LoraCatalogCategory[]
): string {
  const rows: LoraTrainingRow[] = [];

  if (categories.length > 0) {
    const categorySummary = categories
      .map((c) => `${c.name}${c.description ? ` (${c.description})` : ""}`)
      .join(", ");
    rows.push({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: "What categories of handmade crochet items do you have?" },
        {
          role: "assistant",
          content: `We offer ${categories.length} handmade crochet categories at Yarn Sisters: ${categorySummary}.`,
        },
      ],
    });
  }

  for (const product of products) {
    const stockNote =
      product.stock > 0
        ? `In stock (${product.stock} ready to ship)`
        : "Currently out of stock (available via custom order)";
    const desc = product.description?.trim() || "Hand-crocheted by Yarn Sisters in Pakistan.";

    rows.push({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Tell me about ${product.name} and its price.` },
        {
          role: "assistant",
          content: `${product.name} is PKR ${product.price.toLocaleString()}. ${desc} ${stockNote}.`,
        },
      ],
    });

    rows.push({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `${product.name} kitne ka hai?` },
        {
          role: "assistant",
          content: `${product.name} ki price PKR ${product.price.toLocaleString()} hai. ${
            product.stock > 0
              ? `Abhi ${product.stock} pieces stock mein available hain.`
              : "Abhi stock mein nahi hai, aap custom order kar sakte hain."
          }`,
        },
      ],
    });
  }

  return rows.map((row) => JSON.stringify(row)).join("\n");
}
