export interface StateTaxRate {
  code: string;
  name: string;
  stateRate: number;
  avgLocalRate: number;
  combinedRate: number;
}

type TipBasis = "pre" | "post";

const DEFAULTS = { state: "CA", subtotal: 42.5, split: 4, tip: 18 };

function money(value: number): string {
  return "$" + value.toFixed(2);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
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

export function initTipTaxSplitter(rootId = "restaurant-tip-tax-splitter"): void {
  const root = document.getElementById(rootId);
  if (!root) return;

  const dataEl = root.querySelector<HTMLScriptElement>("[data-tt-data]");
  let states: StateTaxRate[] = [];
  try {
    states = dataEl ? (JSON.parse(dataEl.textContent || "[]") as StateTaxRate[]) : [];
  } catch {
    states = [];
  }
  if (!Array.isArray(states)) states = [];

  const stateSelect = root.querySelector<HTMLSelectElement>("[data-tt-state]");
  const subtotalInput = root.querySelector<HTMLInputElement>("[data-tt-subtotal]");
  const taxInput = root.querySelector<HTMLInputElement>("[data-tt-tax]");
  const splitSelect = root.querySelector<HTMLSelectElement>("[data-tt-split]");
  const tipSelect = root.querySelector<HTMLSelectElement>("[data-tt-tip]");
  const basisButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-tt-basis]"));
  const copyButton = root.querySelector<HTMLButtonElement>("[data-tt-copy]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-tt-reset]");
  const status = root.querySelector<HTMLElement>("[data-tt-status]");
  if (!stateSelect || !subtotalInput || !taxInput || !splitSelect || !tipSelect) return;

  let basis: TipBasis = "pre";
  let lastSummary = "";

  const setText = (selector: string, text: string): void => {
    root.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      el.textContent = text;
    });
  };

  const applyStateTax = (): void => {
    const state = states.find((item) => item.code === stateSelect.value);
    if (!state) return;
    taxInput.value = state.combinedRate.toFixed(2);
    setText(
      "[data-tt-state-note]",
      state.name + " averages about " + state.combinedRate.toFixed(2) + "% combined (" +
        state.stateRate.toFixed(2) + "% state plus " + state.avgLocalRate.toFixed(2) +
        "% average local). Your city rate may differ, so edit the tax box if you know it."
    );
  };

  const render = (updateUrl: boolean): void => {
    const subtotal = clamp(parseFloat(subtotalInput.value), 0, 100000);
    const taxRatePct = clamp(parseFloat(taxInput.value), 0, 30);
    const split = Math.round(clamp(parseFloat(splitSelect.value), 1, 12));
    const tipPct = clamp(parseFloat(tipSelect.value), 0, 100);
    const state = states.find((item) => item.code === stateSelect.value);

    const tax = subtotal * (taxRatePct / 100);
    const tipBase = basis === "pre" ? subtotal : subtotal + tax;
    const tip = tipBase * (tipPct / 100);
    const grandTotal = subtotal + tax + tip;
    const perPerson = grandTotal / split;

    basisButtons.forEach((button) => {
      const active = button.getAttribute("data-tt-basis") === basis;
      button.setAttribute("aria-pressed", active ? "true" : "false");
      button.classList.toggle("bg-harbor", active);
      button.classList.toggle("text-white", active);
      button.classList.toggle("bg-white", !active);
      button.classList.toggle("text-harbor", !active);
    });

    setText("[data-tt-subtotal-out]", money(subtotal));
    setText("[data-tt-tax-out]", money(tax));
    setText("[data-tt-tip-out]", money(tip));
    setText("[data-tt-grand-total]", money(grandTotal));
    setText("[data-tt-per-person]", money(perPerson));
    setText("[data-tt-per-subtotal]", money(subtotal / split));
    setText("[data-tt-per-tax]", money(tax / split));
    setText("[data-tt-per-tip]", money(tip / split));
    setText("[data-tt-tax-label]", "Tax at " + taxRatePct.toFixed(2) + "%");
    setText(
      "[data-tt-tip-label]",
      "Tip at " + tipPct.toFixed(0) + "% " + (basis === "pre" ? "on the pre-tax subtotal" : "on the post-tax total")
    );
    setText(
      "[data-tt-split-note]",
      split === 1
        ? "One person covers the whole check."
        : "Split evenly across " + split + " people. Rounded cents can leave the group a penny or two off, so one person may need to cover the difference."
    );

    lastSummary = [
      "Restaurant check split" + (state ? " in " + state.name : ""),
      "Subtotal: " + money(subtotal),
      "Tax at " + taxRatePct.toFixed(2) + "%: " + money(tax),
      "Tip at " + tipPct.toFixed(0) + "% " + (basis === "pre" ? "pre-tax" : "post-tax") + ": " + money(tip),
      "Grand total: " + money(grandTotal),
      "Per person (" + split + (split === 1 ? " person" : " people") + "): " + money(perPerson),
      "Estimate from MenuPriceInsights.com.",
    ].join("\n");

    if (updateUrl) {
      const params = new URLSearchParams(window.location.search);
      params.set("state", stateSelect.value);
      params.set("subtotal", subtotal.toFixed(2));
      params.set("split", String(split));
      params.set("tip", String(tipPct));
      params.set("basis", basis);
      window.history.replaceState(null, "", window.location.pathname + "?" + params.toString());
    }
  };

  const params = new URLSearchParams(window.location.search);
  const stateParam = (params.get("state") || "").toUpperCase();
  if (stateParam && states.some((item) => item.code === stateParam)) {
    stateSelect.value = stateParam;
    applyStateTax();
  }
  const subtotalParam = parseFloat(params.get("subtotal") || "");
  if (Number.isFinite(subtotalParam)) subtotalInput.value = String(clamp(subtotalParam, 0, 100000));
  const splitParam = params.get("split");
  if (splitParam && Array.from(splitSelect.options).some((option) => option.value === splitParam)) {
    splitSelect.value = splitParam;
  }
  const tipParam = params.get("tip");
  if (tipParam && Array.from(tipSelect.options).some((option) => option.value === tipParam)) {
    tipSelect.value = tipParam;
  }
  const basisParam = params.get("basis");
  if (basisParam === "post" || basisParam === "pre") basis = basisParam;

  stateSelect.addEventListener("change", () => {
    applyStateTax();
    render(true);
  });
  [subtotalInput, taxInput].forEach((input) => {
    input.addEventListener("input", () => render(true));
  });
  [splitSelect, tipSelect].forEach((select) => {
    select.addEventListener("change", () => render(true));
  });
  basisButtons.forEach((button) => {
    button.addEventListener("click", () => {
      basis = button.getAttribute("data-tt-basis") === "post" ? "post" : "pre";
      render(true);
    });
  });

  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await copyText(lastSummary);
      if (status) status.textContent = ok ? "Split copied. Send it to the group chat." : "Copy did not work in this browser. The breakdown above has every number.";
    });
  }
  if (resetButton) {
    resetButton.addEventListener("click", () => {
      stateSelect.value = DEFAULTS.state;
      subtotalInput.value = String(DEFAULTS.subtotal);
      splitSelect.value = String(DEFAULTS.split);
      tipSelect.value = String(DEFAULTS.tip);
      basis = "pre";
      applyStateTax();
      if (status) status.textContent = "";
      window.history.replaceState(null, "", window.location.pathname);
      render(false);
    });
  }

  render(false);
}
