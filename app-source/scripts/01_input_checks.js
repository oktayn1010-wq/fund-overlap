/* Input checks: every number a person types is checked before it is used. */

const AMOUNT_MIN = 1;
const AMOUNT_MAX = 100_000_000;
const AMOUNT_KEY = "fund-overlap-amount";

// Reads "10000", "10,000", "£10,000" or "10000.50". Anything else is refused with a reason.
function parseAmount(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return { error: "Enter an amount, for example 10000." };
  const clean = raw.replace(/^£/, "").replace(/,/g, "").replace(/\s/g, "");
  if (/^[-−]/.test(clean)) return { error: "The amount can't be negative." };
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return { error: "Use numbers only, for example 10000 or 2500.50." };
  const value = Number(clean);
  if (!Number.isFinite(value)) return { error: "That number is too large." };
  if (value < AMOUNT_MIN) return { error: `The amount must be at least £${AMOUNT_MIN}.` };
  if (value > AMOUNT_MAX) return { error: `The amount can be at most £${AMOUNT_MAX.toLocaleString("en-GB")}.` };
  return { value: Math.round(value * 100) / 100 };
}

let amountState = (() => {
  try {
    const saved = parseAmount(localStorage.getItem(AMOUNT_KEY));
    return saved.value ?? 10000;
  } catch { return 10000; }
})();

// The amount every £ figure on the page starts from.
function currentAmount() {
  return Number.isFinite(amountState) && amountState >= AMOUNT_MIN ? amountState : 10000;
}

const formatAmount = (value) => value.toLocaleString("en-GB", { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });

// One small message under a box, read out by screen readers, cleared when the value is fixed.
// Found by its box's id anywhere on the page, so there is only ever one message per box and a fixed value clears it.
// In the top bar the message sits inside the amount box and floats below it, so it never pushes the menu aside.
function fieldMessage(input, message) {
  let note = document.querySelector(`.field-error[data-for="${input.id}"]`);
  if (!note) {
    note = makeElement("span", { className: "field-error", "data-for": input.id, role: "status", "aria-live": "polite" });
    const amountBox = input.closest(".amount-box");
    if (amountBox) amountBox.append(note); else (input.closest("label") || input).after(note);
  }
  input.setAttribute("aria-invalid", String(Boolean(message)));
  note.textContent = message || "";
  note.hidden = !message;
}

const amountInputs = ["amount-input", "set-start"].map((id) => document.getElementById(id)).filter(Boolean);

function showAmount(except = null) {
  for (const input of amountInputs) if (input !== except) input.value = formatAmount(currentAmount());
}

function onAmountTyped(event) {
  const input = event.target;
  const result = parseAmount(input.value);
  if (result.error) {
    fieldMessage(input, result.error);
    event.stopImmediatePropagation();     // keep the last good amount; nothing recalculates
    return;
  }
  fieldMessage(input, "");
  amountInputs.forEach((other) => other !== input && fieldMessage(other, ""));
  if (result.value === amountState) return;
  amountState = result.value;
  try { localStorage.setItem(AMOUNT_KEY, String(amountState)); } catch { /* remembering is only a convenience */ }
  showAmount(input);
  refresh();
}

for (const input of amountInputs) {
  input.addEventListener("input", onAmountTyped, true);
  input.addEventListener("blur", () => {
    if (parseAmount(input.value).error) { showAmount(); fieldMessage(input, ""); }   // put back the last good amount
    else input.value = formatAmount(currentAmount());
  });
  input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); });
}
showAmount();

// Fee and expected return boxes in Settings: sensible ranges, and the last good value is kept if a typed one is not.
const NUMBER_RULES = [
  [/^ocf-/, { min: 0, max: 5, name: "The fee", unit: "%" }],
  [/^exp-/, { min: -20, max: 30, name: "The expected return", unit: "%" }],
];
function validNumber(input) {
  const rule = NUMBER_RULES.find(([pattern]) => pattern.test(input.id))?.[1] || { min: -Infinity, max: Infinity, name: "This value", unit: "" };
  const text = input.value.trim().replace(",", ".");
  const value = Number(text);
  let error = "";
  if (!text) error = `${rule.name} can't be empty.`;
  else if (!Number.isFinite(value)) error = `${rule.name} must be a number.`;
  else if (value < rule.min) error = rule.min === 0 ? `${rule.name} can't be negative.` : `${rule.name} must be at least ${rule.min}${rule.unit}.`;
  else if (value > rule.max) error = `${rule.name} must be at most ${rule.max}${rule.unit}.`;
  if (error) {
    fieldMessage(input, error);
    input.value = input.dataset.last ?? input.defaultValue;
    return null;
  }
  fieldMessage(input, "");
  input.dataset.last = String(value);
  return value;
}

// Random seed: a whole number, so the simulation can be repeated exactly.
document.getElementById("set-seed")?.addEventListener("change", (event) => {
  const input = event.target;
  const value = Number(input.value);
  if (!input.value.trim() || !Number.isInteger(value) || value < 0 || value > 2_147_483_647) {
    fieldMessage(input, "The seed must be a whole number from 0 to 2,147,483,647.");
    input.value = input.dataset.last ?? "42";
    event.stopImmediatePropagation();
    return;
  }
  fieldMessage(input, "");
  input.dataset.last = String(value);
}, true);

// Search: trimmed, at most 60 characters.
for (const id of ["security-search", "fund-search"]) { const box = document.getElementById(id); if (box) box.maxLength = 60; }
