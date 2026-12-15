export interface ChainMarkup {
  slug: string;
  name: string;
  doorDashMarkupPct: number;
  uberEatsMarkupPct: number;
}

interface ChannelResult {
  markedSubtotal: number;
  serviceFee: number;
  deliveryFee: number;
  tax: number;
  tip: number;
  total: number;
}

const DEFAULTS = { subtotal: 24.5, distance: 3, tip: 18, taxRate: 8.5 };

function money(value: number): string {
  return "$" + value.toFixed(2);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function deliveryFeeFor(distance: number): number {
  if (distance <= 0) return 0;
  if (distance <= 2) return 1.99;
  if (distance <= 5) return 2.99;
  if (distance <= 8) return 4.99;
  return Math.min(9.99, 6.99 + (distance - 8) * 0.5);
}

export function calculateDelivery(input: {
  subtotal: number;
  distance: number;
  tipPct: number;
  taxRatePct: number;
  doorDashMarkupPct: number;
  uberEatsMarkupPct: number;
}): { pickup: ChannelResult; doorDash: ChannelResult; uberEats: ChannelResult } {
  const taxRate = input.taxRatePct / 100;
  const tipRate = input.tipPct / 100;
  const fee = deliveryFeeFor(input.distance);

  const pickupTax = input.subtotal * taxRate;
  const pickup: ChannelResult = {
    markedSubtotal: input.subtotal,
    serviceFee: 0,
    deliveryFee: 0,
    tax: pickupTax,
    tip: 0,
    total: input.subtotal + pickupTax,
  };

  const build = (markupPct: number, servicePct: number, serviceCap: number): ChannelResult => {
    const markedSubtotal = input.subtotal * (1 + markupPct / 100);
    const serviceFee = Math.min(markedSubtotal * servicePct, serviceCap);
    const tax = markedSubtotal * taxRate;
    const tip = markedSubtotal * tipRate;
    return {
      markedSubtotal,
      serviceFee,
      deliveryFee: fee,
      tax,
      tip,
      total: markedSubtotal + serviceFee + fee + tax + tip,
    };
  };

  return {
    pickup,
    doorDash: build(input.doorDashMarkupPct, 0.11, 9.99),
    uberEats: build(input.uberEatsMarkupPct, 0.15, 12.99),
  };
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

export function initDeliveryMarkupCalculator(rootId = "delivery-markup-calculator"): void {
  const root = document.getElementById(rootId);
  if (!root) return;

  const dataEl = root.querySelector<HTMLScriptElement>("[data-dm-data]");
  let chains: ChainMarkup[] = [];
  try {
    chains = dataEl ? (JSON.parse(dataEl.textContent || "[]") as ChainMarkup[]) : [];
  } catch {
    chains = [];
  }

  const chainSelect = root.querySelector<HTMLSelectElement>("[data-dm-chain]");
  const subtotalInput = root.querySelector<HTMLInputElement>("[data-dm-subtotal]");
  const distanceInput = root.querySelector<HTMLInputElement>("[data-dm-distance]");
  const tipSelect = root.querySelector<HTMLSelectElement>("[data-dm-tip]");
  const taxInput = root.querySelector<HTMLInputElement>("[data-dm-tax]");
  const ddMarkupInput = root.querySelector<HTMLInputElement>("[data-dm-dd-markup]");
  const ueMarkupInput = root.querySelector<HTMLInputElement>("[data-dm-ue-markup]");
  const copyButton = root.querySelector<HTMLButtonElement>("[data-dm-copy]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-dm-reset]");
  const status = root.querySelector<HTMLElement>("[data-dm-status]");
  const verdict = root.querySelector<HTMLElement>("[data-dm-verdict]");
  if (!chainSelect || !subtotalInput || !distanceInput || !tipSelect || !taxInput) return;
  if (!ddMarkupInput || !ueMarkupInput) return;

  const defaultChainSlug = chainSelect.value;

  const applyChainMarkup = (): void => {
    const chain = chains.find((item) => item.slug === chainSelect.value);
    if (!chain) return;
    ddMarkupInput.value = String(chain.doorDashMarkupPct);
    ueMarkupInput.value = String(chain.uberEatsMarkupPct);
  };

  const setText = (selector: string, text: string): void => {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) el.textContent = text;
  };

  let lastSummary = "";

  const render = (updateUrl: boolean): void => {
    const subtotal = clamp(parseFloat(subtotalInput.value), 0, 10000);
    const distance = clamp(parseFloat(distanceInput.value), 0, 60);
    const tipPct = clamp(parseFloat(tipSelect.value), 0, 100);
    const taxRatePct = clamp(parseFloat(taxInput.value), 0, 30);
    const ddMarkup = clamp(parseFloat(ddMarkupInput.value), 0, 200);
    const ueMarkup = clamp(parseFloat(ueMarkupInput.value), 0, 200);
    const chain = chains.find((item) => item.slug === chainSelect.value);
    const chainName = chain ? chain.name : "Selected chain";

    const result = calculateDelivery({
      subtotal,
      distance,
      tipPct,
      taxRatePct,
      doorDashMarkupPct: ddMarkup,
      uberEatsMarkupPct: ueMarkup,
    });

    const rows: Array<[string, ChannelResult]> = [
      ["pickup", result.pickup],
      ["doordash", result.doorDash],
      ["ubereats", result.uberEats],
    ];
    const maxTotal = Math.max(result.pickup.total, result.doorDash.total, result.uberEats.total, 1);

    rows.forEach(([key, channel]) => {
      setText('[data-dm-total="' + key + '"]', money(channel.total));
      setText('[data-dm-marked="' + key + '"]', money(channel.markedSubtotal));
      setText('[data-dm-service="' + key + '"]', money(channel.serviceFee));
      setText('[data-dm-delivery="' + key + '"]', money(channel.deliveryFee));
      setText('[data-dm-taxamount="' + key + '"]', money(channel.tax));
      setText('[data-dm-tipamount="' + key + '"]', money(channel.tip));
      setText('[data-dm-bartotal="' + key + '"]', money(channel.total));
      const bar = root.querySelector<SVGRectElement>('[data-dm-bar="' + key + '"]');
      if (bar) bar.setAttribute("width", String(Math.max(4, (channel.total / maxTotal) * 430)));
    });

    const ddExtra = result.doorDash.total - result.pickup.total;
    const ueExtra = result.uberEats.total - result.pickup.total;
    const cheaperName = result.doorDash.total <= result.uberEats.total ? "DoorDash" : "Uber Eats";
    const cheaperExtra = Math.min(ddExtra, ueExtra);
    const pctExtra = result.pickup.total > 0 ? (cheaperExtra / result.pickup.total) * 100 : 0;

    if (verdict) {
      verdict.textContent =
        "Pickup comes to " + money(result.pickup.total) + ". The cheaper delivery option here is " +
        cheaperName + " at " + money(Math.min(result.doorDash.total, result.uberEats.total)) +
        ", which is " + money(cheaperExtra) + " more (" + pctExtra.toFixed(1) +
        "% extra) for the same food from " + chainName + ".";
    }
    setText("[data-dm-dd-extra]", "+" + money(ddExtra) + " vs pickup");
    setText("[data-dm-ue-extra]", "+" + money(ueExtra) + " vs pickup");
    setText("[data-dm-dd-markup-label]", ddMarkup.toFixed(1) + "% menu markup");
    setText("[data-dm-ue-markup-label]", ueMarkup.toFixed(1) + "% menu markup");

    lastSummary = [
      "Delivery markup check for " + chainName,
      "Menu subtotal: " + money(subtotal) + " | Distance: " + distance.toFixed(1) +
        " miles | Tip: " + tipPct.toFixed(0) + "% | Tax: " + taxRatePct.toFixed(2) + "%",
      "Pickup total: " + money(result.pickup.total),
      "DoorDash total: " + money(result.doorDash.total) + " (" + money(ddExtra) + " more than pickup)",
      "Uber Eats total: " + money(result.uberEats.total) + " (" + money(ueExtra) + " more than pickup)",
      "Estimates from MenuPriceInsights.com. Fees and markups vary by store and offer.",
    ].join("\n");

    if (updateUrl) {
      const params = new URLSearchParams(window.location.search);
      params.set("chain", chainSelect.value);
      params.set("subtotal", subtotal.toFixed(2));
      params.set("distance", String(distance));
      params.set("tip", String(tipPct));
      window.history.replaceState(null, "", window.location.pathname + "?" + params.toString());
    }
  };

  const params = new URLSearchParams(window.location.search);
  const chainParam = params.get("chain");
  if (chainParam && chains.some((item) => item.slug === chainParam)) {
    chainSelect.value = chainParam;
    applyChainMarkup();
  }
  const subtotalParam = parseFloat(params.get("subtotal") || "");
  if (Number.isFinite(subtotalParam)) subtotalInput.value = String(clamp(subtotalParam, 0, 10000));
  const distanceParam = parseFloat(params.get("distance") || "");
  if (Number.isFinite(distanceParam)) distanceInput.value = String(clamp(distanceParam, 0, 60));
  const tipParam = params.get("tip");
  if (tipParam && Array.from(tipSelect.options).some((option) => option.value === tipParam)) {
    tipSelect.value = tipParam;
  }

  chainSelect.addEventListener("change", () => {
    applyChainMarkup();
    render(true);
  });
  [subtotalInput, distanceInput, taxInput, ddMarkupInput, ueMarkupInput].forEach((input) => {
    input.addEventListener("input", () => render(true));
  });
  tipSelect.addEventListener("change", () => render(true));

  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await copyText(lastSummary);
      if (status) status.textContent = ok ? "Results copied. Paste them anywhere you like." : "Copy did not work in this browser. You can still read the totals above.";
    });
  }
  if (resetButton) {
    resetButton.addEventListener("click", () => {
      chainSelect.value = defaultChainSlug;
      subtotalInput.value = String(DEFAULTS.subtotal);
      distanceInput.value = String(DEFAULTS.distance);
      tipSelect.value = String(DEFAULTS.tip);
      taxInput.value = String(DEFAULTS.taxRate);
      applyChainMarkup();
      if (status) status.textContent = "";
      window.history.replaceState(null, "", window.location.pathname);
      render(false);
    });
  }

  render(false);
}
