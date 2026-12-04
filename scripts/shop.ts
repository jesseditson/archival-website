// Swatch's one script: options, quantity, photos, the bag and checkout.
// The page works without it; the bag needs it.
import type { Cart, CartCheckoutError, CartLine } from "./cart.js";

export type VariantInfo = {
  product?: string;
  option?: string;
  single?: boolean;
  path?: string;
  thumb?: string;
  amount: number;
  currency: string;
  color?: string;
};

type ShopData = {
  currency: string;
  shipping: { countries: string[] } | null;
  variants: Record<string, VariantInfo>;
};

export function formatPrice(amount: number, currency: string): string {
  const format = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits);
}

export function subtotal(
  lines: CartLine[],
  variants: Record<string, VariantInfo>,
): { amount: number; currency: string } {
  let amount = 0;
  let currency = "";
  for (const line of lines) {
    const info = variants[line.variant];
    if (!info) continue;
    amount += info.amount * line.quantity;
    currency ||= info.currency;
  }
  return { amount, currency };
}

export function splitLines(
  lines: CartLine[],
  variants: Record<string, VariantInfo>,
): { known: CartLine[]; unknown: string[] } {
  const known: CartLine[] = [];
  const unknown: string[] = [];
  for (const line of lines) {
    if (variants[line.variant]) known.push(line);
    else unknown.push(line.variant);
  }
  return { known, unknown };
}

export function clampQty(n: number): number {
  return Math.min(99, Math.max(1, Math.round(n) || 1));
}

const ICON_MINUS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_PLUS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M12 5v14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setAddButton(button: HTMLButtonElement, variant: string): void {
  button.dataset.variant = variant;
  button.disabled = variant === "";
  button.textContent = variant === "" ? "Coming soon" : "Add to bag";
}

function syncOption(input: HTMLInputElement): void {
  const price = document.querySelector<HTMLElement>(".pdp-price");
  const add = document.querySelector<HTMLButtonElement>(".pdp-add");
  if (price) price.textContent = input.dataset.priceText ?? "";
  if (add && document.body.dataset.cartReady === "true") {
    setAddButton(add, input.dataset.variant ?? "");
  }
}

function initOptions(): void {
  for (const input of document.querySelectorAll<HTMLInputElement>('.pdp-options input[name="option"]')) {
    input.addEventListener("change", () => {
      if (input.checked) syncOption(input);
    });
  }
}

// A browser that restored a different choice than the page was built with
// gets the price and button that match what is checked.
function resyncOption(): void {
  const checked = document.querySelector<HTMLInputElement>('.pdp-options input[name="option"]:checked');
  if (checked) syncOption(checked);
}

function initQuantity(): void {
  const group = document.querySelector<HTMLElement>(".pdp-qty");
  const output = group?.querySelector("output");
  if (!group || !output) return;
  for (const button of group.querySelectorAll<HTMLButtonElement>("button[data-step]")) {
    button.addEventListener("click", () => {
      output.value = String(clampQty(Number(output.value) + Number(button.dataset.step)));
    });
  }
}

function initThumbs(): void {
  const main = document.querySelector<HTMLImageElement>(".pdp-main");
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".pdp-thumbs button")];
  if (!main || buttons.length === 0) return;
  for (const button of buttons) {
    button.addEventListener("click", async () => {
      const src = button.dataset.src;
      if (!src || main.getAttribute("src") === src) return;
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      if (!reducedMotion()) {
        await main.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" })
          .finished;
      }
      main.src = src;
      await main.decode().catch(() => undefined);
      main.getAnimations().forEach((animation) => animation.cancel());
      if (!reducedMotion()) main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    });
  }
}

// The giant word is sized from its letter count; a word of unusually wide
// letters can still overrun, so shrink it until the widest word fits.
function fitWord(): void {
  const word = document.querySelector<HTMLElement>(".pdp-word");
  const wrap = word?.parentElement;
  if (!word || !wrap) return;
  const pdp = word.closest<HTMLElement>(".pdp");
  const fit = () => {
    word.style.removeProperty("font-size");
    const style = getComputedStyle(wrap);
    const room = wrap.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const widest = Math.max(
      ...[...word.querySelectorAll<HTMLElement>(".pdp-word-part")].map((part) => part.offsetWidth),
    );
    if (widest > room && room > 0) {
      word.style.fontSize = `${(parseFloat(getComputedStyle(word).fontSize) * room) / widest * 0.98}px`;
    }
    pdp?.style.setProperty("--word-size", getComputedStyle(word).fontSize);
  };
  let lastWidth = -1;
  const refit = () => {
    if (wrap.clientWidth === lastWidth) return;
    lastWidth = wrap.clientWidth;
    fit();
  };
  void document.fonts.ready.then(fit);
  new ResizeObserver(refit).observe(wrap);
}

function initRow(): void {
  const row = document.querySelector<HTMLElement>(".row");
  const nav = document.querySelector<HTMLElement>(".row-nav");
  if (!row || !nav) return;
  const sync = () => {
    nav.hidden = row.scrollWidth <= row.clientWidth + 1;
  };
  new ResizeObserver(sync).observe(row);
  const step = (direction: number) => {
    const col = row.querySelector<HTMLElement>(".col");
    const width = col?.getBoundingClientRect().width ?? 320;
    row.scrollBy({ left: direction * width, behavior: reducedMotion() ? "auto" : "smooth" });
  };
  document.querySelector(".row-prev")?.addEventListener("click", () => step(-1));
  document.querySelector(".row-next")?.addEventListener("click", () => step(1));
}

function showToast(message: string): void {
  const toast = document.querySelector<HTMLElement>(".toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  window.setTimeout(() => {
    toast.hidden = true;
  }, 5000);
}

function flyToBag(source: HTMLElement, target: HTMLElement): void {
  if (reducedMotion()) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (from.width === 0 || to.width === 0) return;
  const ghost = source.cloneNode(true) as HTMLElement;
  ghost.removeAttribute("style");
  ghost.setAttribute("aria-hidden", "true");
  ghost.classList.add("fly-ghost");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: "0",
    zIndex: "80",
    pointerEvents: "none",
    transformOrigin: "center",
  });
  document.body.append(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const lift = Math.min(160, Math.abs(dx) * 0.25 + 60);
  ghost
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        {
          transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(0.5)`,
          opacity: 1,
          offset: 0.5,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.4 },
      ],
      { duration: 560, easing: "cubic-bezier(.5,0,.3,1)" },
    )
    .finished.finally(() => ghost.remove());
}

function initBag(cart: Cart, data: ShopData): void {
  const bagButton = document.querySelector<HTMLButtonElement>(".bag-button");
  const dialog = document.querySelector<HTMLDialogElement>("#bag");
  const list = dialog?.querySelector<HTMLOListElement>(".bag-lines");
  const total = dialog?.querySelector<HTMLOutputElement>(".bag-subtotal output");
  const error = dialog?.querySelector<HTMLElement>(".bag-error");
  const checkout = dialog?.querySelector<HTMLButtonElement>(".bag-checkout");
  if (!bagButton || !dialog || !list || !total || !error || !checkout) return;
  const badge = bagButton.querySelector<HTMLElement>(".bag-count");
  let lastCount = -1;
  // While a photo flies to the bag, the badge waits for it to land.
  let landsAt = 0;

  const lineView = (line: CartLine, info: VariantInfo): HTMLLIElement => {
    const item = el("li", "bag-line");
    item.dataset.variant = line.variant;
    item.style.setProperty("--c", info.color || "#141414");
    const thumb = el("span", "bag-thumb");
    if (info.thumb) {
      const img = el("img");
      img.src = info.thumb;
      img.alt = "";
      thumb.append(img);
    }
    const name = el("a", "bag-line-name", info.product ?? "");
    name.href = info.path ?? "/";
    if (!info.single && info.option) name.append(el("span", "bag-line-option", info.option));
    const lineTotal = el(
      "span",
      "bag-line-total",
      formatPrice(info.amount * line.quantity, info.currency),
    );
    const controls = el("div", "bag-line-controls");
    const stepper = el("div", "stepper");
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", `Quantity of ${info.product ?? ""}`);
    const minus = el("button");
    minus.type = "button";
    minus.innerHTML = ICON_MINUS;
    minus.setAttribute("aria-label", "Fewer");
    minus.addEventListener("click", () => cart.setQuantity(line.variant, line.quantity - 1));
    const count = el("output", undefined, String(line.quantity));
    const plus = el("button");
    plus.type = "button";
    plus.innerHTML = ICON_PLUS;
    plus.setAttribute("aria-label", "More");
    plus.addEventListener("click", () =>
      cart.setQuantity(line.variant, clampQty(line.quantity + 1)),
    );
    stepper.append(minus, count, plus);
    const remove = el("button", "bag-remove", "Remove");
    remove.type = "button";
    remove.addEventListener("click", () => cart.remove(line.variant));
    controls.append(stepper, remove);
    item.append(thumb, name, lineTotal, controls);
    return item;
  };

  const render = (lines: CartLine[]) => {
    // A line the shop no longer sells would still go to checkout, so it leaves the cart.
    const { known, unknown } = splitLines(lines, data.variants);
    if (unknown.length) {
      for (const variant of unknown) cart.remove(variant);
      return;
    }
    const count = known.reduce((n, line) => n + line.quantity, 0);
    if (badge) badge.textContent = String(count);
    bagButton.toggleAttribute("data-count", count > 0);
    bagButton.setAttribute("aria-label", count === 1 ? "Bag, 1 item" : `Bag, ${count} items`);
    if (lastCount >= 0 && count > lastCount && !reducedMotion()) {
      window.setTimeout(() => {
        bagButton.classList.remove("is-popping");
        void bagButton.offsetWidth;
        bagButton.classList.add("is-popping");
      }, Math.max(0, landsAt - performance.now()));
    }
    lastCount = count;
    dialog.toggleAttribute("data-empty", known.length === 0);
    list.replaceChildren(...known.map((line) => lineView(line, data.variants[line.variant]!)));
    const sum = subtotal(known, data.variants);
    total.value = known.length ? formatPrice(sum.amount, sum.currency || data.currency) : "";
  };

  bagButton.addEventListener("click", () => {
    error.textContent = "";
    dialog.showModal();
    bagButton.setAttribute("aria-expanded", "true");
  });
  dialog.addEventListener("close", () => bagButton.setAttribute("aria-expanded", "false"));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector(".bag-close")?.addEventListener("click", () => dialog.close());

  checkout.addEventListener("click", async () => {
    error.textContent = "";
    for (const line of list.querySelectorAll(".is-short")) line.classList.remove("is-short");
    checkout.setAttribute("aria-busy", "true");
    checkout.disabled = true;
    try {
      const shipping = data.shipping
        ? { shipping: data.shipping.countries.length ? data.shipping : {} }
        : {};
      await cart.checkout({ successUrl: "/", cancelUrl: location.pathname, ...shipping });
    } catch (caught) {
      const refusal = caught as CartCheckoutError;
      error.textContent = refusal.message || "Checkout didn't start. Try again in a moment.";
      for (const variant of refusal.outOfStock ?? []) {
        list.querySelector(`[data-variant="${CSS.escape(variant)}"]`)?.classList.add("is-short");
      }
    } finally {
      checkout.removeAttribute("aria-busy");
      checkout.disabled = false;
    }
  });

  const add = document.querySelector<HTMLButtonElement>(".pdp-add");
  add?.addEventListener("click", () => {
    const variant = add.dataset.variant;
    if (!variant) return;
    const output = document.querySelector<HTMLOutputElement>(".pdp-qty output");
    const qty = clampQty(Number(output?.value ?? 1));
    const photo = document.querySelector<HTMLElement>(".pdp-main, .pdp-initial");
    if (photo && !reducedMotion()) {
      landsAt = performance.now() + 480;
      flyToBag(photo, bagButton);
    }
    cart.add(variant, qty);
    add.textContent = "Added";
    window.setTimeout(() => {
      if (add.dataset.variant === variant) add.textContent = "Add to bag";
    }, 1400);
  });

  window.addEventListener("archival:cart", (event) => render(event.detail));
  render(cart.items());
}

function init(): void {
  initOptions();
  resyncOption();
  initQuantity();
  initThumbs();
  fitWord();
  initRow();
  if (new URLSearchParams(location.search).has("checkout")) {
    showToast("Thank you, your order is in.");
  }
  if (document.body.dataset.selling !== "true") return;
  const cart = window.archivalCart;
  const dataNode = document.getElementById("shop-data");
  if (!cart || !dataNode) {
    document.querySelector<HTMLElement>(".bag-button")?.setAttribute("hidden", "");
    const add = document.querySelector<HTMLButtonElement>(".pdp-add");
    if (add) setAddButton(add, "");
    document.querySelector<HTMLElement>(".pdp-qty")?.setAttribute("hidden", "");
    return;
  }
  document.body.dataset.cartReady = "true";
  resyncOption();
  initBag(cart, JSON.parse(dataNode.textContent ?? "{}") as ShopData);
}

if (typeof document !== "undefined") init();
