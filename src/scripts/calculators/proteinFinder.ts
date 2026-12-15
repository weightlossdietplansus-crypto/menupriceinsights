export interface FinderItem {
  id: string;
  itemName: string;
  chainSlug: string;
  chainName: string;
  category: string;
  baselinePriceUsd: number;
  calories: number;
  proteinGrams: number;
  proteinPerDollar: number;
  caloriesPerDollar: number;
}

type Metric = "protein" | "calories";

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

export function initProteinFinder(rootId = "protein-per-dollar-finder"): void {
  const root = document.getElementById(rootId);
  if (!root) return;

  const dataEl = root.querySelector<HTMLScriptElement>("[data-pf-data]");
  let items: FinderItem[] = [];
  try {
    items = dataEl ? (JSON.parse(dataEl.textContent || "[]") as FinderItem[]) : [];
  } catch {
    items = [];
  }
  if (!Array.isArray(items)) items = [];

  const metricButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-pf-metric]"));
  const maxPriceSelect = root.querySelector<HTMLSelectElement>("[data-pf-maxprice]");
  const categorySelect = root.querySelector<HTMLSelectElement>("[data-pf-category]");
  const chainSelect = root.querySelector<HTMLSelectElement>("[data-pf-chain]");
  const tbody = root.querySelector<HTMLElement>("[data-pf-rows]");
  const countEl = root.querySelector<HTMLElement>("[data-pf-count]");
  const copyButton = root.querySelector<HTMLButtonElement>("[data-pf-copy]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-pf-reset]");
  const status = root.querySelector<HTMLElement>("[data-pf-status]");
  const sortHeaders = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-pf-sort]"));
  if (!maxPriceSelect || !categorySelect || !chainSelect || !tbody) return;

  let metric: Metric = "protein";
  let lastSummary = "";

  const metricValue = (item: FinderItem): number =>
    metric === "protein" ? item.proteinPerDollar || 0 : item.caloriesPerDollar || 0;

  const render = (updateUrl: boolean): void => {
    const maxPrice = maxPriceSelect.value === "all" ? Infinity : parseFloat(maxPriceSelect.value);
    const category = categorySelect.value;
    const chain = chainSelect.value;

    const filtered = items
      .filter((item) => (item.baselinePriceUsd || 0) <= maxPrice)
      .filter((item) => category === "all" || item.category === category)
      .filter((item) => chain === "all" || item.chainSlug === chain)
      .slice()
      .sort((a, b) => metricValue(b) - metricValue(a) || (a.baselinePriceUsd || 0) - (b.baselinePriceUsd || 0));

    const top = filtered.slice(0, 50);

    metricButtons.forEach((button) => {
      const active = button.getAttribute("data-pf-metric") === metric;
      button.setAttribute("aria-pressed", active ? "true" : "false");
      button.classList.toggle("bg-harbor", active);
      button.classList.toggle("text-white", active);
      button.classList.toggle("bg-white", !active);
      button.classList.toggle("text-harbor", !active);
    });
    sortHeaders.forEach((button) => {
      const active = button.getAttribute("data-pf-sort") === metric;
      button.classList.toggle("text-crimson", active);
      const arrow = button.querySelector<HTMLElement>("[data-pf-arrow]");
      if (arrow) arrow.textContent = active ? " ↓" : "";
    });

    if (countEl) {
      countEl.textContent =
        "Showing the top " + top.length + " of " + filtered.length.toLocaleString("en-US") +
        " matching items, ranked by " +
        (metric === "protein" ? "grams of protein per dollar." : "calories per dollar.");
    }

    if (top.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="px-4 py-8 text-center text-sm text-slate-500">No items match those filters. Raise the price cap or clear the chain filter.</td></tr>';
      lastSummary = "No menu items match the current filters on MenuPriceInsights.com.";
    } else {
      tbody.innerHTML = top
        .map((item, index) => {
          const proteinCell =
            metric === "protein"
              ? '<td class="px-3 py-3 text-right font-heading font-bold text-value tabular-nums">' + (item.proteinPerDollar || 0).toFixed(1) + "g</td>"
              : '<td class="px-3 py-3 text-right tabular-nums">' + (item.proteinPerDollar || 0).toFixed(1) + "g</td>";
          const calorieCell =
            metric === "calories"
              ? '<td class="px-3 py-3 text-right font-heading font-bold text-value tabular-nums">' + Math.round(item.caloriesPerDollar || 0).toLocaleString("en-US") + "</td>"
              : '<td class="px-3 py-3 text-right tabular-nums">' + Math.round(item.caloriesPerDollar || 0).toLocaleString("en-US") + "</td>";
          return (
            '<tr class="border-b border-cardborder last:border-b-0 hover:bg-alabaster">' +
            '<td class="px-3 py-3 text-slate-500 tabular-nums">' + (index + 1) + "</td>" +
            '<td class="px-3 py-3"><span class="font-heading font-semibold text-harbor">' + escapeHtml(item.itemName) + "</span>" +
            '<span class="block text-xs text-slate-500">' + escapeHtml(item.category) + "</span></td>" +
            '<td class="px-3 py-3 text-slate-600">' + escapeHtml(item.chainName) + "</td>" +
            '<td class="px-3 py-3 text-right tabular-nums">' + money(item.baselinePriceUsd || 0) + "</td>" +
            '<td class="px-3 py-3 text-right tabular-nums">' + Math.round(item.proteinGrams || 0) + "g</td>" +
            '<td class="px-3 py-3 text-right tabular-nums">' + Math.round(item.calories || 0).toLocaleString("en-US") + "</td>" +
            proteinCell +
            calorieCell +
            "</tr>"
          );
        })
        .join("");

      const metricLabel = metric === "protein" ? "Protein per dollar" : "Calories per dollar";
      lastSummary = [
        metricLabel + " leaders on MenuPriceInsights.com",
        ...top.slice(0, 10).map((item, index) => {
          const value =
            metric === "protein"
              ? (item.proteinPerDollar || 0).toFixed(1) + "g protein per $1"
              : Math.round(item.caloriesPerDollar || 0).toLocaleString("en-US") + " calories per $1";
          return (index + 1) + ". " + item.itemName + " at " + item.chainName + ", " + money(item.baselinePriceUsd || 0) + ", " + value;
        }),
      ].join("\n");
    }

    if (updateUrl) {
      const params = new URLSearchParams(window.location.search);
      params.set("metric", metric);
      params.set("maxPrice", maxPriceSelect.value);
      params.set("chain", chainSelect.value);
      if (categorySelect.value !== "all") params.set("category", categorySelect.value);
      else params.delete("category");
      window.history.replaceState(null, "", window.location.pathname + "?" + params.toString());
    }
  };

  const params = new URLSearchParams(window.location.search);
  const metricParam = params.get("metric");
  if (metricParam === "calories" || metricParam === "caloriesPerDollar") metric = "calories";
  if (metricParam === "protein" || metricParam === "proteinPerDollar") metric = "protein";
  const maxPriceParam = params.get("maxPrice");
  if (maxPriceParam && Array.from(maxPriceSelect.options).some((option) => option.value === maxPriceParam)) {
    maxPriceSelect.value = maxPriceParam;
  }
  const chainParam = params.get("chain");
  if (chainParam && Array.from(chainSelect.options).some((option) => option.value === chainParam)) {
    chainSelect.value = chainParam;
  }
  const categoryParam = params.get("category");
  if (categoryParam && Array.from(categorySelect.options).some((option) => option.value === categoryParam)) {
    categorySelect.value = categoryParam;
  }

  metricButtons.forEach((button) => {
    button.addEventListener("click", () => {
      metric = button.getAttribute("data-pf-metric") === "calories" ? "calories" : "protein";
      render(true);
    });
  });
  sortHeaders.forEach((button) => {
    button.addEventListener("click", () => {
      metric = button.getAttribute("data-pf-sort") === "calories" ? "calories" : "protein";
      render(true);
    });
  });
  [maxPriceSelect, categorySelect, chainSelect].forEach((select) => {
    select.addEventListener("change", () => render(true));
  });

  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await copyText(lastSummary);
      if (status) status.textContent = ok ? "Top 10 copied. Paste the list anywhere you like." : "Copy did not work in this browser. The table above still has the full ranking.";
    });
  }
  if (resetButton) {
    resetButton.addEventListener("click", () => {
      metric = "protein";
      maxPriceSelect.value = "all";
      categorySelect.value = "all";
      chainSelect.value = "all";
      if (status) status.textContent = "";
      window.history.replaceState(null, "", window.location.pathname);
      render(false);
    });
  }

  render(false);
}
