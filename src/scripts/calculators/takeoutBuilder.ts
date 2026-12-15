export interface BuilderChain {
  slug: string;
  name: string;
  category: string;
}

export interface BuilderItem {
  id: string;
  chainSlug: string;
  itemName: string;
  section: string;
  baselinePriceUsd: number;
  calories: number;
  proteinGrams: number;
  tags: string[];
}

const defaultBudget = 15;

function money(value: number): string {
  return "$" + value.toFixed(2);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function initTakeoutOrderBuilder(rootId = "takeout-order-builder"): void {
  const root = document.getElementById(rootId);
  if (!root) return;

  const dataEl = root.querySelector<HTMLScriptElement>("[data-tb-data]");
  let chains: BuilderChain[] = [];
  let items: BuilderItem[] = [];
  try {
    const parsed = dataEl ? JSON.parse(dataEl.textContent || "{}") : {};
    chains = Array.isArray(parsed.chains) ? parsed.chains : [];
    items = Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    chains = [];
    items = [];
  }

  const chainSelect = root.querySelector<HTMLSelectElement>("[data-tb-chain]");
  const budgetSelect = root.querySelector<HTMLSelectElement>("[data-tb-budget]");
  const itemList = root.querySelector<HTMLElement>("[data-tb-items]");
  const cartList = root.querySelector<HTMLElement>("[data-tb-cart]");
  const emptyCart = root.querySelector<HTMLElement>("[data-tb-empty]");
  const budgetPanel = root.querySelector<HTMLElement>("[data-tb-budget-panel]");
  const progress = root.querySelector<HTMLElement>("[data-tb-progress]");
  const copyButton = root.querySelector<HTMLButtonElement>("[data-tb-copy]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-tb-reset]");
  const status = root.querySelector<HTMLElement>("[data-tb-status]");
  if (!chainSelect || !budgetSelect || !itemList || !cartList) return;

  const defaultChainSlug = chainSelect.value;
  const cart = new Map<string, number>();
  const itemById = new Map<string, BuilderItem>();
  items.forEach((item) => itemById.set(String(item.id), item));

  const setText = (selector: string, text: string): void => {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) el.textContent = text;
  };

  const currentChainItems = (): BuilderItem[] =>
    items
      .filter((item) => item.chainSlug === chainSelect.value)
      .slice()
      .sort((a, b) => a.section.localeCompare(b.section) || a.baselinePriceUsd - b.baselinePriceUsd);

  const renderItems = (): void => {
    const chainItems = currentChainItems();
    if (chainItems.length === 0) {
      itemList.innerHTML =
        '<p class="px-4 py-6 text-sm text-slate-500">No menu items are listed for this chain yet. Try another chain.</p>';
      return;
    }
    itemList.innerHTML = chainItems
      .map((item) => {
        const qty = cart.get(String(item.id)) || 0;
        const inCart = qty > 0 ? ' <span class="text-value font-semibold">(' + qty + " in cart)</span>" : "";
        return (
          '<div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-cardborder last:border-b-0">' +
          '<div class="min-w-0">' +
          '<p class="font-heading font-semibold text-harbor text-sm leading-snug">' + escapeHtml(item.itemName) + inCart + "</p>" +
          '<p class="text-xs text-slate-500 mt-0.5">' + escapeHtml(item.section) +
          ' &middot; <span class="tabular-nums">' + Math.round(item.calories || 0).toLocaleString("en-US") + " cal</span>" +
          ' &middot; <span class="tabular-nums">' + Math.round(item.proteinGrams || 0) + "g protein</span></p>" +
          "</div>" +
          '<div class="flex items-center gap-3 shrink-0">' +
          '<span class="font-heading font-bold text-harbor tabular-nums">' + money(item.baselinePriceUsd || 0) + "</span>" +
          '<button type="button" data-tb-add="' + escapeHtml(String(item.id)) + '" class="rounded-full bg-crimson hover:bg-crimson-hover text-white text-sm font-semibold px-3.5 py-1.5 transition-colors">+ Add</button>' +
          "</div></div>"
        );
      })
      .join("");
  };

  let lastSummary = "";

  const renderCart = (updateUrl: boolean): void => {
    const budget = parseFloat(budgetSelect.value) || defaultBudget;
    let totalPrice = 0;
    let totalCalories = 0;
    let totalProtein = 0;
    let totalCount = 0;
    const lines: string[] = [];

    const entries = Array.from(cart.entries()).filter((entry) => entry[1] > 0 && itemById.has(entry[0]));
    if (entries.length === 0) {
      cartList.innerHTML = "";
      if (emptyCart) emptyCart.classList.remove("hidden");
    } else {
      if (emptyCart) emptyCart.classList.add("hidden");
      cartList.innerHTML = entries
        .map(([id, qty]) => {
          const item = itemById.get(id) as BuilderItem;
          const linePrice = (item.baselinePriceUsd || 0) * qty;
          totalPrice += linePrice;
          totalCalories += (item.calories || 0) * qty;
          totalProtein += (item.proteinGrams || 0) * qty;
          totalCount += qty;
          lines.push(qty + " x " + item.itemName + " (" + money(linePrice) + ")");
          return (
            '<div class="flex items-center justify-between gap-3 py-3 border-b border-cardborder last:border-b-0">' +
            '<div class="min-w-0">' +
            '<p class="font-heading font-semibold text-harbor text-sm leading-snug">' + escapeHtml(item.itemName) + "</p>" +
            '<p class="text-xs text-slate-500 tabular-nums">' + money(item.baselinePriceUsd || 0) + " each &middot; " +
            Math.round((item.calories || 0) * qty).toLocaleString("en-US") + " cal &middot; " +
            Math.round((item.proteinGrams || 0) * qty) + "g protein</p>" +
            "</div>" +
            '<div class="flex items-center gap-2 shrink-0">' +
            '<button type="button" data-tb-dec="' + escapeHtml(id) + '" aria-label="Remove one ' + escapeHtml(item.itemName) + '" class="w-8 h-8 rounded-full border border-cardborder bg-white font-bold text-harbor hover:border-crimson hover:text-crimson">-</button>' +
            '<span class="w-6 text-center font-heading font-bold tabular-nums">' + qty + "</span>" +
            '<button type="button" data-tb-inc="' + escapeHtml(id) + '" aria-label="Add one more ' + escapeHtml(item.itemName) + '" class="w-8 h-8 rounded-full border border-cardborder bg-white font-bold text-harbor hover:border-crimson hover:text-crimson">+</button>' +
            '<span class="w-16 text-right font-heading font-bold text-harbor tabular-nums">' + money(linePrice) + "</span>" +
            '<button type="button" data-tb-remove="' + escapeHtml(id) + '" class="text-xs font-semibold text-crimson hover:text-crimson-hover underline underline-offset-2">Remove</button>' +
            "</div></div>"
          );
        })
        .join("");
    }

    const remaining = budget - totalPrice;
    const over = remaining < 0;
    setText("[data-tb-total-price]", money(totalPrice));
    setText("[data-tb-total-calories]", Math.round(totalCalories).toLocaleString("en-US") + " cal");
    setText("[data-tb-total-protein]", Math.round(totalProtein) + "g");
    setText("[data-tb-total-count]", String(totalCount));
    setText("[data-tb-budget-label]", money(budget));
    setText(
      "[data-tb-remaining]",
      over ? money(Math.abs(remaining)) + " over budget" : money(remaining) + " left"
    );
    setText(
      "[data-tb-remaining-note]",
      totalCount === 0
        ? "Add an item to start building your order."
        : over
          ? "You are past your budget. Swap an item or drop a side to get back under."
          : "You are inside your budget. There is still room for a drink or a small side."
    );
    if (budgetPanel) {
      budgetPanel.classList.toggle("bg-mint", !over);
      budgetPanel.classList.toggle("border-mint-border", !over);
      budgetPanel.classList.toggle("bg-amberwarm-bg", over);
      budgetPanel.classList.toggle("border-amberwarm", over);
    }
    const remainingEl = root.querySelector<HTMLElement>("[data-tb-remaining]");
    if (remainingEl) {
      remainingEl.classList.toggle("text-value", !over);
      remainingEl.classList.toggle("text-amberwarm", over);
    }
    if (progress) {
      const pct = budget > 0 ? Math.min(100, (totalPrice / budget) * 100) : 0;
      progress.style.width = pct.toFixed(1) + "%";
      progress.classList.toggle("bg-value", !over);
      progress.classList.toggle("bg-amberwarm", over);
    }

    const chain = chains.find((item) => item.slug === chainSelect.value);
    lastSummary = [
      "Takeout order at " + (chain ? chain.name : "selected chain") + " (budget " + money(budget) + ")",
      ...(lines.length > 0 ? lines : ["Cart is empty."]),
      "Total: " + money(totalPrice) + " | " + Math.round(totalCalories).toLocaleString("en-US") +
        " calories | " + Math.round(totalProtein) + "g protein",
      over ? money(Math.abs(remaining)) + " over budget." : money(remaining) + " left in the budget.",
      "Baseline menu prices from MenuPriceInsights.com. Local prices vary.",
    ].join("\n");

    if (updateUrl) {
      const params = new URLSearchParams(window.location.search);
      params.set("chain", chainSelect.value);
      params.set("budget", budgetSelect.value);
      window.history.replaceState(null, "", window.location.pathname + "?" + params.toString());
    }
  };

  const renderAll = (updateUrl: boolean): void => {
    renderItems();
    renderCart(updateUrl);
  };

  const params = new URLSearchParams(window.location.search);
  const chainParam = params.get("chain");
  if (chainParam && chains.some((item) => item.slug === chainParam)) chainSelect.value = chainParam;
  const budgetParam = params.get("budget");
  if (budgetParam && Array.from(budgetSelect.options).some((option) => option.value === budgetParam)) {
    budgetSelect.value = budgetParam;
  }

  itemList.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>("[data-tb-add]");
    if (!button) return;
    const id = button.getAttribute("data-tb-add") || "";
    if (!itemById.has(id)) return;
    cart.set(id, (cart.get(id) || 0) + 1);
    renderAll(true);
  });

  cartList.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const inc = target.closest<HTMLButtonElement>("[data-tb-inc]");
    const dec = target.closest<HTMLButtonElement>("[data-tb-dec]");
    const remove = target.closest<HTMLButtonElement>("[data-tb-remove]");
    if (inc) {
      const id = inc.getAttribute("data-tb-inc") || "";
      cart.set(id, (cart.get(id) || 0) + 1);
    } else if (dec) {
      const id = dec.getAttribute("data-tb-dec") || "";
      const next = (cart.get(id) || 0) - 1;
      if (next <= 0) cart.delete(id);
      else cart.set(id, next);
    } else if (remove) {
      cart.delete(remove.getAttribute("data-tb-remove") || "");
    } else {
      return;
    }
    renderAll(true);
  });

  chainSelect.addEventListener("change", () => {
    cart.clear();
    renderAll(true);
  });
  budgetSelect.addEventListener("change", () => renderCart(true));

  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await copyText(lastSummary);
      if (status) status.textContent = ok ? "Order copied. Paste it anywhere you like." : "Copy did not work in this browser. Your totals are still shown above.";
    });
  }
  if (resetButton) {
    resetButton.addEventListener("click", () => {
      cart.clear();
      chainSelect.value = defaultChainSlug;
      budgetSelect.value = String(defaultBudget);
      if (status) status.textContent = "";
      window.history.replaceState(null, "", window.location.pathname);
      renderAll(false);
    });
  }

  renderAll(false);
}
