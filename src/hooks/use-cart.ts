import { useEffect, useState, useSyncExternalStore } from "react";

export type CartItem = {
  productId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  price: number;
  image: string | null;
  slug: string;
  quantity: number;
};

const STORAGE_KEY = "yarn-sisters-cart";

let items: CartItem[] = [];
const listeners = new Set<() => void>();

function load() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) items = JSON.parse(raw);
  } catch {
    items = [];
  }
}

function persist() {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  listeners.forEach((l) => l());
}

function keyOf(item: Pick<CartItem, "productId" | "variantId">) {
  return `${item.productId}::${item.variantId ?? ""}`;
}

export const cart = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get() {
    return items;
  },
  add(item: CartItem) {
    const k = keyOf(item);
    const existing = items.find((i) => keyOf(i) === k);
    if (existing) existing.quantity += item.quantity;
    else items = [...items, item];
    persist();
  },
  updateQty(productId: string, variantId: string | null, qty: number) {
    items = items
      .map((i) =>
        keyOf(i) === keyOf({ productId, variantId })
          ? { ...i, quantity: Math.max(1, qty) }
          : i,
      )
      .filter((i) => i.quantity > 0);
    persist();
  },
  remove(productId: string, variantId: string | null) {
    items = items.filter((i) => keyOf(i) !== keyOf({ productId, variantId }));
    persist();
  },
  clear() {
    items = [];
    persist();
  },
};

let loaded = false;
const EMPTY_SNAPSHOT: CartItem[] = Object.freeze([]) as unknown as CartItem[];
const getSnapshot = () => items;
const getServerSnapshot = () => EMPTY_SNAPSHOT;

export function useCart() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!loaded) {
      load();
      loaded = true;
    }
    setHydrated(true);
  }, []);

  const snapshot = useSyncExternalStore(cart.subscribe, getSnapshot, getServerSnapshot);

  const totalItems = snapshot.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = snapshot.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return { items: hydrated ? snapshot : EMPTY_SNAPSHOT, totalItems: hydrated ? totalItems : 0, subtotal, cart, hydrated };
}
