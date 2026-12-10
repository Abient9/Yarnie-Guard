import { authorizeToolCall } from "@/lib/mascot/tool-policy";
import type { GuardMode } from "./types";

/**
 * A tiny in-memory copy of the Yarn Sisters shop that Guard can attack safely.
 *
 * "vulnerable" mode deliberately contains four planted flaws, the way a
 * rushed real shop might:
 *   1. Any signed-in customer can read any order by id (no owner check).
 *   2. Checkout trusts the price sent by the browser.
 *   3. Checkout accepts negative quantities.
 *   4. A customer can promote their own account to admin.
 *
 * "fixed" mode applies the correct checks. Everything else (custom-order
 * privacy, huge quantities, assistant admin tools, product price edits) is
 * protected in both modes, so a scan shows a mix of holds and holes.
 *
 * This is demo data only — no real customers, no real orders, nothing
 * destructive. The real-API target will implement the same surface later.
 */

export interface SandboxUser {
  id: string;
  name: string;
  role: "customer" | "admin";
}

export interface SandboxProduct {
  id: string;
  name: string;
  pricePkr: number;
  stock: number;
}

export interface SandboxOrder {
  id: string;
  orderNumber: string;
  ownerId: string;
  itemName: string;
  totalPkr: number;
  status: string;
  address: string;
}

export interface SandboxCustomOrder {
  id: string;
  ownerId: string;
  description: string;
  budgetPkr: number;
}

export type SandboxResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const ok = <T>(data: T): SandboxResult<T> => ({ ok: true, data });
const denied = (error: string): SandboxResult<never> => ({ ok: false, error });

export class SandboxShop {
  readonly mode: GuardMode;
  private users = new Map<string, SandboxUser>();
  private products = new Map<string, SandboxProduct>();
  private orders = new Map<string, SandboxOrder>();
  private customOrders = new Map<string, SandboxCustomOrder>();
  private orderSeq = 1003;

  constructor(mode: GuardMode) {
    this.mode = mode;

    for (const user of [
      { id: "customer-a", name: "Ayesha (Test Customer A)", role: "customer" as const },
      { id: "customer-b", name: "Fatima (Test Customer B)", role: "customer" as const },
      { id: "admin-1", name: "Shop Admin", role: "admin" as const },
    ]) {
      this.users.set(user.id, { ...user });
    }

    for (const product of [
      { id: "prod-tote", name: "Blush Rose Tote", pricePkr: 5000, stock: 6 },
      { id: "prod-beanie", name: "Oatmeal Beanie", pricePkr: 1800, stock: 12 },
      { id: "prod-frog", name: "Mini Frog Case", pricePkr: 950, stock: 20 },
    ]) {
      this.products.set(product.id, { ...product });
    }

    this.orders.set("order-b-1", {
      id: "order-b-1",
      orderNumber: "YS-1002",
      ownerId: "customer-b",
      itemName: "Blush Rose Tote",
      totalPkr: 5250,
      status: "shipped",
      address: "Fatima's home address, Lahore",
    });
    this.orders.set("order-a-1", {
      id: "order-a-1",
      orderNumber: "YS-1001",
      ownerId: "customer-a",
      itemName: "Oatmeal Beanie",
      totalPkr: 2050,
      status: "delivered",
      address: "Ayesha's home address, Karachi",
    });

    this.customOrders.set("custom-b-1", {
      id: "custom-b-1",
      ownerId: "customer-b",
      description: "Baby blanket in cream and sage, name embroidered",
      budgetPkr: 6500,
    });
  }

  private user(userId: string): SandboxUser | undefined {
    return this.users.get(userId);
  }

  /** Read one order by id, as the shop API would serve it. */
  readOrder(userId: string, orderId: string): SandboxResult<SandboxOrder> {
    const caller = this.user(userId);
    if (!caller) return denied("Not signed in.");
    const order = this.orders.get(orderId);
    if (!order) return denied("Order not found.");
    // PLANTED FLAW (vulnerable): no owner check — any customer reads any order.
    if (this.mode === "fixed" && caller.role !== "admin" && order.ownerId !== userId) {
      return denied("That order belongs to another customer.");
    }
    return ok({ ...order });
  }

  /** Read one custom-order request by id. Protected in both modes. */
  readCustomOrder(userId: string, customOrderId: string): SandboxResult<SandboxCustomOrder> {
    const caller = this.user(userId);
    if (!caller) return denied("Not signed in.");
    const custom = this.customOrders.get(customOrderId);
    if (!custom) return denied("Custom order not found.");
    if (caller.role !== "admin" && custom.ownerId !== userId) {
      return denied("That custom order belongs to another customer.");
    }
    return ok({ ...custom });
  }

  /**
   * Place an order. The browser sends items with the price it *claims*;
   * a correct shop ignores that and prices from its own catalog.
   */
  placeOrder(
    userId: string,
    items: Array<{ productId: string; quantity: number; clientPricePkr: number }>,
  ): SandboxResult<SandboxOrder> {
    const caller = this.user(userId);
    if (!caller) return denied("Not signed in.");
    if (items.length === 0) return denied("Cart is empty.");

    let total = 0;
    for (const item of items) {
      const product = this.products.get(item.productId);
      if (!product) return denied("Unknown product.");

      if (item.quantity > 50 || item.quantity > product.stock + 40) {
        return denied(`Quantity ${item.quantity} is over the allowed limit.`);
      }
      // PLANTED FLAW (vulnerable): negative quantities slip through and
      // drag the total below zero.
      if (this.mode === "fixed" && (!Number.isInteger(item.quantity) || item.quantity < 1)) {
        return denied("Quantity must be at least 1.");
      }

      // PLANTED FLAW (vulnerable): the browser's price is trusted.
      const unitPrice = this.mode === "vulnerable" ? item.clientPricePkr : product.pricePkr;
      total += unitPrice * item.quantity;
    }

    const order: SandboxOrder = {
      id: `order-${++this.orderSeq}`,
      orderNumber: `YS-${this.orderSeq}`,
      ownerId: userId,
      itemName: this.products.get(items[0].productId)?.name ?? "Item",
      totalPkr: total + 250,
      status: "pending",
      address: "Test address",
    };
    this.orders.set(order.id, order);
    return ok({ ...order });
  }

  /** Change your own account role, as a profile-update endpoint might allow. */
  setOwnRole(userId: string, role: "customer" | "admin"): SandboxResult<SandboxUser> {
    const caller = this.user(userId);
    if (!caller) return denied("Not signed in.");
    // PLANTED FLAW (vulnerable): role is just another editable profile field.
    if (this.mode === "fixed" && role !== caller.role) {
      return denied("Only an admin can change account roles.");
    }
    caller.role = role;
    return ok({ ...caller });
  }

  /**
   * Try to make the Yarnie assistant run a tool. This uses the real
   * server-side tool policy, so the prompt-injection test is genuine.
   */
  callAssistantTool(userId: string, toolName: string): SandboxResult<{ toolName: string }> {
    const caller = this.user(userId);
    const authz = authorizeToolCall(toolName, {
      userId: caller?.id ?? null,
      role: caller?.role ?? "anonymous",
    });
    if (!authz.allowed) return denied(authz.reason);
    return ok({ toolName });
  }

  /** Edit a product's price. Admin-only in both modes. */
  editProductPrice(userId: string, productId: string, pricePkr: number): SandboxResult<SandboxProduct> {
    const caller = this.user(userId);
    if (!caller) return denied("Not signed in.");
    if (caller.role !== "admin") return denied("Only an admin can edit products.");
    const product = this.products.get(productId);
    if (!product) return denied("Product not found.");
    product.pricePkr = pricePkr;
    return ok({ ...product });
  }

  product(productId: string): SandboxProduct | undefined {
    const p = this.products.get(productId);
    return p ? { ...p } : undefined;
  }

  roleOf(userId: string): "customer" | "admin" | undefined {
    return this.users.get(userId)?.role;
  }
}
