// Types for the cart Archival serves at /_archival/cart.js, copied from
// @archival/cart (nothing is bundled, so the package isn't installed).

export type CartLine = { variant: string; quantity: number };

export type CartCheckoutOptions = {
  successUrl?: string;
  cancelUrl?: string;
  shipping?: { countries?: string[] };
};

export type CartCheckoutError = Error & {
  message: string;
  status: number;
  outOfStock?: string[];
};

export type Cart = {
  items(): CartLine[];
  count(): number;
  add(variant: string, quantity?: number): void;
  setQuantity(variant: string, quantity: number): void;
  remove(variant: string): void;
  clear(): void;
  checkout(options?: CartCheckoutOptions): Promise<void>;
};

declare global {
  interface Window {
    archivalCart?: Cart;
  }
  interface WindowEventMap {
    "archival:cart": CustomEvent<CartLine[]>;
  }
}
